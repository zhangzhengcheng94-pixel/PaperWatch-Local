// Revocation only. v1.4.0 saved per-provider grants and encrypted keys.
// No URL in this migration is ever opened or fetched.
import { erase } from "./vault.js";
const retired = {
  server: "sctapi.ftqq.com",
  plus: "www.pushplus.plus",
  bark: "api.day.app",
  ntfy: "ntfy.sh",
  pushover: "api.pushover.net",
};
export async function retire(links, papers) {
  for (const [id, host] of Object.entries(retired)) {
    await erase("push:" + id);
    delete links.push[id];
    // Keep independent access to a site still used as an authorized list.
    const origin = "https://" + host;
    if (
      !papers.some((p) => {
        try {
          return p.url && new URL(p.url).origin === origin;
        } catch {
          return false;
        }
      })
    ) {
      const permission = { origins: [origin + "/*"] };
      if (await chrome.permissions.contains(permission).catch(() => false))
        await chrome.permissions.remove(permission).catch(() => {});
    }
  }
  links.version = 2;
}
