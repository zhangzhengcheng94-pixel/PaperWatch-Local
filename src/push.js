import { provider, validKeys, kinds } from "./channels.js";
const copy = {
  changed: [
    "有投稿状态或审稿进度更新。",
    "Submission or review activity changed.",
  ],
  paused: ["有查询暂停，需要核对。", "A check paused. Please review."],
  due: ["有返修期限需要核对。", "Check your revision deadlines."],
  test: ["测试通知，已连接此设备。", "Test notification for this device."],
};
export function payload(id, keys, events, lang) {
  if (!validKeys(id, keys)) throw new Error("key");
  const title = "PaperWatch Local";
  const [a, b] = keys;
  // Only allow fixed strings, never the record, URL, site, username or ID.
  const allowed =
    events.length === 1 && events[0] === "test"
      ? ["test"]
      : kinds.filter((e) => events.includes(e));
  if (!allowed.length) throw new Error("event");
  const message = allowed.map((e) => copy[e][lang === "zh" ? 0 : 1]).join(" ");
  const url = provider(id).origin;
  const form = (path, values) => ({
    url: url + path,
    body: new URLSearchParams(values),
    headers: {},
  });
  const json = (path, values, extra = {}) => ({
    url: url + path,
    body: JSON.stringify(values),
    headers: { "Content-Type": "application/json", ...extra },
  });
  switch (id) {
    case "server":
      return form("/" + a + ".send", { title, desp: message });
    case "plus":
      return json("/send", {
        token: a,
        title,
        content: message,
        template: "txt",
        channel: "wechat",
      });
    case "bark":
      return json("/push", {
        device_key: a,
        title,
        body: message,
        group: "PaperWatch",
      });
    case "ntfy":
      return json(
        "/",
        { topic: a, title, message },
        b ? { Authorization: "Bearer " + b } : {},
      );
    case "pushover":
      return form("/1/messages.json", { token: a, user: b, title, message });
  }
}
export function accepted(id, reply) {
  if (!reply || typeof reply !== "object") return false;
  switch (id) {
    case "server":
      return (
        reply.code === 0 &&
        (reply.data?.errno === undefined || reply.data.errno === 0)
      );
    case "bark":
    case "plus":
      return reply.code === 200;
    case "ntfy":
      return (
        reply.event === "message" && typeof reply.id === "string" && !!reply.id
      );
    case "pushover":
      return reply.status === 1;
    default:
      return false;
  }
}
export async function deliver(id, keys, events, lang) {
  try {
    const { url, body, headers } = payload(id, keys, events, lang);
    const response = await fetch(url, {
      method: "POST",
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      headers,
      body,
      signal: AbortSignal.timeout(9000),
    });
    if (response.status === 429) return "limit";
    if (!response.ok || Number(response.headers.get("content-length")) > 65536)
      return "rejected";
    const reply = await response.json().catch(() => null);
    return accepted(id, reply) ? "sent" : "rejected";
  } catch {
    return "network";
  }
}
