// Server-side only. Destination, app secret, OpenID and approved template
// never come from a web or extension request.
const base = "https://api.weixin.qq.com/cgi-bin/";
const labels = {
  due: "返修期限待核对",
  changed: "投稿进度有更新",
  paused: "投稿查询已暂停",
  test: "提醒功能测试",
};
function timestamp() {
  const now = new Date(),
    two = (n) => String(n).padStart(2, "0");
  return (
    [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())].join("-") +
    " " +
    two(now.getHours()) +
    ":" +
    two(now.getMinutes())
  );
}
const id = (s) => typeof s === "string" && /^[a-zA-Z0-9_-]{6,180}$/.test(s);
export function wechat(config, request = globalThis.fetch) {
  if (config?.enabled !== true) return null;
  const { appId, appSecret, openId, templateId, fields } = config;
  if (
    ![appId, appSecret, openId, templateId].every(id) ||
    !fields ||
    !Object.values(fields).includes("event") ||
    !Object.entries(fields).every(
      ([k, v]) =>
        /^[a-zA-Z][a-zA-Z0-9_]{0,35}$/.test(k) &&
        ["event", "time", "app"].includes(v),
    )
  )
    throw new Error("invalidConfig");
  let token,
    until = 0,
    refresh;
  async function post(path, body) {
    const r = await request(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(4800),
    });
    if (!r.ok) throw new Error("rejected");
    return r.json();
  }
  async function access() {
    if (token && Date.now() < until) return token;
    if (!refresh)
      refresh = (async () => {
        const data = await post("stable_token", {
          appid: appId,
          secret: appSecret,
          grant_type: "client_credential",
          force_refresh: false,
        });
        if (
          typeof data.access_token !== "string" ||
          !data.access_token ||
          !Number.isFinite(data.expires_in) ||
          data.expires_in <= 0
        )
          throw new Error("rejected");
        token = data.access_token;
        until =
          Date.now() +
          Math.max(0, Math.min(data.expires_in, 7200) - 120) * 1000;
        return token;
      })().finally(() => {
        refresh = null;
      });
    return refresh;
  }
  return async (events) => {
    const values = {
      event: events.length > 1 ? "有多项投稿提醒" : labels[events[0]],
      time: timestamp(),
      app: "PaperWatch",
    };
    if (!values.event) return false;
    const data = Object.fromEntries(
      Object.entries(fields).map(([k, field]) => [k, { value: values[field] }]),
    );
    try {
      const result = await post(
        "message/template/send?access_token=" +
          encodeURIComponent(await access()),
        { touser: openId, template_id: templateId, data },
      );
      if ([40001, 40014, 42001].includes(result.errcode)) until = 0;
      return (
        result.errcode === 0 && /^(?:[1-9][0-9]*)$/.test(String(result.msgid))
      );
    } catch {
      return false;
    }
  };
}
