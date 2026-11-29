import "server-only";
import { createPrivateKey, sign } from "node:crypto";
import { connect, type ClientHttp2Session } from "node:http2";

// Push notifications to the TopTrack iPhone app, straight through Apple
// (APNs). Needs, in Vercel:
//   APNS_KEY        the .p8 key from developer.apple.com → Keys (Apple Push
//                   Notifications service), pasted whole, BEGIN/END lines too
//   APNS_KEY_ID     that key's 10-character Key ID
//   APNS_TEAM_ID    the 10-character Team ID (top right of the developer site)
//   APNS_BUNDLE_ID  io.mytoptrack.app (the default)
//   APNS_SANDBOX    "1" only for builds run straight from Xcode; TestFlight
//                   and App Store builds use Apple's production servers.

export type ApnsMessage = { title: string; body: string; tag: string; url: string };

export const apnsReady = () => !!(process.env.APNS_KEY && process.env.APNS_KEY_ID && process.env.APNS_TEAM_ID);

// Apple wants a fresh signed token at most once every 20 minutes and at
// least once an hour.
let token: { jwt: string; at: number } | null = null;
function bearer() {
  if (token && Date.now() - token.at < 40 * 60 * 1000) return token.jwt;
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const head = b64({ alg: "ES256", kid: process.env.APNS_KEY_ID });
  const iat = Math.floor(Date.now() / 1000);
  const claims = b64({ iss: process.env.APNS_TEAM_ID, iat });
  const key = createPrivateKey((process.env.APNS_KEY ?? "").replace(/\\n/g, "\n"));
  const sig = sign("sha256", Buffer.from(`${head}.${claims}`), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
  token = { jwt: `${head}.${claims}.${sig}`, at: Date.now() };
  return token.jwt;
}

export type ApnsFailure = { token: string; status: number; reason: string };

// Sends to every device token. Returns the ones Apple says are gone (app
// deleted from that phone), and every other send Apple turned down, with its reason, so a broken setup shows up instead of
// failing quietly.
export async function sendApns(
  items: { token: string; msg: ApnsMessage }[],
): Promise<{ gone: string[]; failed: ApnsFailure[] }> {
  const failed: ApnsFailure[] = [];
  if (!items.length) return { gone: [], failed };
  if (!apnsReady())
    return { gone: [], failed: items.map(({ token }) => ({ token, status: 0, reason: "APNS_KEY, APNS_KEY_ID or APNS_TEAM_ID missing" })) };
  const host = process.env.APNS_SANDBOX === "1" ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com";
  const topic = process.env.APNS_BUNDLE_ID || "io.mytoptrack.app";
  const gone: string[] = [];
  let session: ClientHttp2Session;
  let auth: string;
  try {
    auth = `bearer ${bearer()}`;
    session = connect(host);
  } catch (e) {
    const reason = `setup: ${e instanceof Error ? e.message : String(e)}`;
    return { gone: [], failed: items.map(({ token }) => ({ token, status: 0, reason })) };
  }
  session.on("error", () => {});
  await Promise.all(
    items.map(
      ({ token: device, msg }) =>
        new Promise<void>((done) => {
          const req = session.request({
            ":method": "POST",
            ":path": `/3/device/${device}`,
            authorization: auth,
            "apns-topic": topic,
            "apns-push-type": "alert",
            "apns-priority": "10",
            "apns-expiration": String(Math.floor(Date.now() / 1000) + 3 * 60 * 60),
            "apns-collapse-id": msg.tag.slice(0, 64),
            "content-type": "application/json",
          });
          let over = false;
          const finish = () => {
            over = true;
            done();
          };
          const fail = (status: number, why: string) => {
            if (!over) failed.push({ token: device, status, reason: why });
          };
          let status = 0;
          let reply = "";
          req.setEncoding("utf8");
          req.on("response", (h) => void (status = Number(h[":status"])));
          req.on("data", (c) => void (reply += c));
          req.on("end", () => {
            // Only Apple's "this app is gone from that phone" removes a token.
            // BadDeviceToken usually means the wrong Apple server (sandbox vs
            // production) and DeviceTokenNotForTopic the wrong bundle id: a
            // setup mistake, so the token stays and the reason is reported.
            if (status === 410) gone.push(device);
            else if (status !== 200) fail(status, reason(reply));
            finish();
          });
          req.on("error", (e) => {
            fail(0, e.message);
            finish();
          });
          req.setTimeout(10_000, () => {
            fail(0, "timed out");
            finish();
            req.close();
          });
          req.end(
            JSON.stringify({
              aps: { alert: { title: msg.title, body: msg.body }, sound: "default", "thread-id": msg.tag },
              url: msg.url,
            }),
          );
        }),
    ),
  );
  session.close();
  return { gone, failed };
}

function reason(reply: string) {
  try {
    return String((JSON.parse(reply) as { reason?: string }).reason ?? reply);
  } catch {
    return reply.slice(0, 120);
  }
}
