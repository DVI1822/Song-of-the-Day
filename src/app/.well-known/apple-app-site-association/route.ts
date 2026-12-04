// Universal Links: tells iPhones that invite and profile links on this site
// may open straight in the TopTrack app when it's installed. Only takes
// effect once the app is built with the Associated Domains entitlement
// (ios/App/App/App.entitlements); until then iPhones read it and do nothing.

export const dynamic = "force-static";

export function GET() {
  return Response.json({
    applinks: {
      details: [
        {
          appIDs: ["5W92P7D4H9.io.mytoptrack.app"],
          components: [
            { "/": "/join/*", comment: "invite links" },
            { "/": "/u/*", comment: "profiles" },
          ],
        },
      ],
    },
  });
}
