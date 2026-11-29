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
//   APNS_SANDBOX    optional: "1" tries Apple's sandbox server first. Either
//                   way a token the first server doesn't know is retried on
//                   the other, so App Store and Xcode builds both work.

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
type Item = { token: string; msg: ApnsMessage };
type Result = { token: string; status: number; reply: string };

const PROD = "https://api.push.apple.com";
const SANDBOX = "https://api.sandbox.push.apple.com";

// Sends to every device token. Returns the ones Apple says are gone (app
// deleted from that phone), and every other send Apple turned down, with its
// reason, so a broken setup shows up instead of failing quietly.
//
// App Store and TestFlight phones live on Apple's production server, phones
// running a build straight from Xcode on the sandbox one, and a token sent to
// the wrong one comes back BadDeviceToken. So those get one more try on the
// other server, and both kinds of build just work whatever APNS_SANDBOX says.
export async function sendApns(items: Item[]): Promise<{ gone: string[]; failed: ApnsFailure[] }> {
  if (!items.length) return { gone: [], failed: [] };
  if (!apnsReady())
    return { gone: [], failed: items.map(({ token }) => ({ token, status: 0, reason: "APNS_KEY, APNS_KEY_ID or APNS_TEAM_ID missing in Vercel" })) };
  const first = process.env.APNS_SANDBOX === "1" ? SANDBOX : PROD;
  const second = first === PROD ? SANDBOX : PROD;

  const results = new Map<string, Result>();
  for (const r of await sendVia(first, items)) results.set(r.token, r);
  const retry = items.filter((it) => isBadToken(results.get(it.token)));
  if (retry.length) for (const r of await sendVia(second, retry)) if (r.status === 200 || !isBadToken(r)) results.set(r.token, r);

  const gone: string[] = [];
  const failed: ApnsFailure[] = [];
  for (const r of results.values()) {
    // Only Apple's "this app is gone from that phone" removes a token. A
    // wrong bundle id or key is a setup mistake: the token stays, and the
    // reason is reported.
    if (r.status === 410) gone.push(r.token);
    else if (r.status !== 200) failed.push({ token: r.token, status: r.status, reason: reason(r.reply) });
  }
  return { gone, failed };
}

const isBadToken = (r?: Result) => !!r && r.status === 400 && /BadDeviceToken/.test(r.reply);

async function sendVia(host: string, items: Item[]): Promise<Result[]> {
  const topic = process.env.APNS_BUNDLE_ID || "io.mytoptrack.app";
  let session: ClientHttp2Session;
  let auth: string;
  try {
    auth = `bearer ${bearer()}`;
    session = connect(host);
  } catch (e) {
    const reply = `setup: ${e instanceof Error ? e.message : String(e)}`;
    return items.map(({ token }) => ({ token, status: 0, reply }));
  }
  session.on("error", () => {});
  const out = await Promise.all(
    items.map(
      ({ token: device, msg }) =>
        new Promise<Result>((done) => {
          let status = 0;
          let reply = "";
          let over = false;
          const finish = (r: Result) => {
            if (over) return;
            over = true;
            done(r);
          };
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
          req.setEncoding("utf8");
          req.on("response", (h) => void (status = Number(h[":status"])));
          req.on("data", (c) => void (reply += c));
          req.on("end", () => finish({ token: device, status, reply }));
          req.on("error", (e) => finish({ token: device, status: 0, reply: e.message }));
          req.setTimeout(10_000, () => {
            finish({ token: device, status: 0, reply: "timed out" });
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
  return out;
}

function reason(reply: string) {
  try {
    return String((JSON.parse(reply) as { reason?: string }).reason ?? reply);
  } catch {
    return reply.slice(0, 120);
  }
}
