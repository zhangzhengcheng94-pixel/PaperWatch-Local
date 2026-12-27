// The only outbound transport is the user's own local PaperWatch companion.
// Chrome site permissions operate at host level. CSP pins the single port.
export const scope = "http://127.0.0.1";
export const endpoint = scope + ":17683";
export const channels = [
  { id: "desktop", name: ["这台电脑", "This computer"] },
  { id: "phone", name: ["PaperWatch 手机端", "PaperWatch Mobile"] },
  {
    id: "wechat",
    name: ["微信 · 自有服务号", "WeChat · Your service account"],
  },
];
export const provider = (id) => channels.find((c) => c.id === id);
export const kinds = ["changed", "due", "paused"];
export const validKey = (value) =>
  typeof value === "string" && /^pw1_[A-Za-z0-9_-]{43}$/.test(value);
export const defaults = () => ({
  events: [...kinds],
  active: true,
  hours: null,
  nonce: "local",
  pending: [],
});
export function quietNow(hours, date = new Date()) {
  if (!hours) return false;
  const [from, to] = hours;
  const n = date.getHours() * 60 + date.getMinutes();
  return from < to ? n >= from && n < to : n >= from || n < to;
}
export const labels = {
  changed: [
    "投稿状态或审稿进度有变化，打开看板查看。",
    "Submission or review activity changed. Open your dashboard.",
  ],
  due: [
    "返修期限将至或已过期，请核对。",
    "Check a revision deadline on your dashboard.",
  ],
  paused: [
    "有查询已暂停，请核对登录状态和投稿页面。",
    "A check paused. Review sign-in and the tracking page.",
  ],
  test: ["本机通知测试成功。", "Local notification test succeeded."],
};
export const textFor = (events, lang) =>
  events
    .map((k) => labels[k]?.[lang === "zh" ? 0 : 1])
    .filter(Boolean)
    .join(" ");
