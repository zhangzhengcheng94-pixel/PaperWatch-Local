// Public configuration only. URLs cannot be supplied by pages, backups or users.
export const channels = [
  {
    id: "server",
    guide: "https://sct.ftqq.com/",
    name: "Server酱 Turbo",
    origin: "https://sctapi.ftqq.com",
    fields: ["SendKey"],
    devices: ["微信", "WeChat"],
  },
  {
    id: "plus",
    guide: "https://www.pushplus.plus/",
    name: "PushPlus",
    origin: "https://www.pushplus.plus",
    fields: ["Token"],
    devices: ["微信", "WeChat"],
  },
  {
    id: "bark",
    guide: "https://github.com/Finb/Bark",
    name: "Bark",
    origin: "https://api.day.app",
    fields: ["Device Key"],
    devices: ["iPhone", "iPhone"],
  },
  {
    id: "ntfy",
    guide: "https://ntfy.sh/",
    name: "ntfy",
    origin: "https://ntfy.sh",
    fields: ["Topic", "Access Token"],
    devices: ["iOS / Android", "iOS / Android"],
  },
  {
    id: "pushover",
    guide: "https://pushover.net/",
    name: "Pushover",
    origin: "https://api.pushover.net",
    fields: ["API Token", "User Key"],
    devices: ["iOS / Android", "iOS / Android"],
  },
];
export const kinds = ["changed", "due", "paused"];
export const provider = (id) => channels.find((c) => c.id === id);
export function validKeys(id, keys) {
  if (
    !Array.isArray(keys) ||
    keys.length !== provider(id)?.fields.length ||
    !keys.every((k) => typeof k === "string")
  )
    return false;
  const [a, b] = keys;
  const simple = /^[A-Za-z0-9_-]{8,160}$/;
  switch (id) {
    case "server":
      return /^SCT[A-Za-z0-9_-]{12,157}$/.test(a);
    case "plus":
      return /^[a-zA-Z0-9]{32}$/.test(a);
    case "bark":
      return simple.test(a);
    case "ntfy":
      return /^[a-zA-Z0-9_-]{20,64}$/.test(a) && (!b || simple.test(b));
    case "pushover":
      return keys.every((k) => /^[a-zA-Z0-9]{30}$/.test(k));
    default:
      return false;
  }
}
export function quietNow(hours, date = new Date()) {
  if (!hours) return false;
  const [from, to] = hours;
  const n = date.getHours() * 60 + date.getMinutes();
  return from < to ? n >= from && n < to : n >= from || n < to;
}
