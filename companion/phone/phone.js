const $ = (id) => document.getElementById(id);
let en = localStorage.getItem("lang") === "en",
  token = localStorage.getItem("pair") || "",
  items = [],
  seen = "",
  loading = false,
  online = false,
  last = 0;
const t = (zh, english) => (en ? english : zh);
const stamp = (at) =>
  new Date(at).toLocaleString(en ? "en-GB" : "zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
const names = {
  changed: ["投稿进度更新", "Submission update"],
  due: ["返修期限提醒", "Revision deadline"],
  paused: ["查询已暂停", "Check paused"],
  test: ["设备测试", "Device test"],
};
function badge() {
  $("state").className = token ? (online ? "ready" : "offline") : "";
  $("state").textContent = !token
    ? t("未配对", "Unpaired")
    : online
      ? t("已连接", "Connected")
      : last
        ? t("连接中断", "Offline")
        : t("正在连接", "Connecting");
  $("sync").textContent = last ? t("上次更新 ", "Updated ") + stamp(last) : "";
}
function render() {
  document.documentElement.lang = en ? "en" : "zh-Hans";
  document.title = "PaperWatch · " + t("手机提醒", "Mobile alerts");
  $("language").textContent = t("English", "中文");
  $("heading").textContent = t("我的提醒", "My alerts");
  $("pairing").hidden = !!token;
  $("feed").hidden = !token;
  $("pairTitle").textContent = t("连接自己的电脑", "Pair with your computer");
  $("instructions").textContent = t(
    "请在电脑的 PaperWatch 配套程序中查看一次性配对码。10 分钟内有效。",
    "Use the one-time code shown by your PaperWatch companion. It expires in 10 minutes.",
  );
  $("label").textContent = t("手机配对码 · 10 位数字", "10-digit phone code");
  $("pair").textContent = t("配对并查看提醒", "Pair and view alerts");
  $("refresh").textContent = t("刷新", "Refresh");
  $("unpair").textContent = t("解除配对", "Unpair");
  $("about").textContent = t(
    "页面打开时约每 4 秒更新。关闭或锁屏后可回来查看，电脑端重启后须重新配对。",
    "Checks every 4 seconds while open. Return to catch up after locking the screen. Pair again after a companion restart.",
  );
  $("privacy").textContent =
    t(
      "只显示提醒类型和时间。稿件详情请在电脑上核对。",
      "Only alert types and times are shown. Check details on your computer.",
    ) +
    (location.protocol === "http:"
      ? t(
          " 当前为未加密的局域网连接，仅在可信网络使用。",
          " Use this unencrypted connection on a trusted private network only.",
        )
      : "");
  badge();
  const list = $("history");
  list.replaceChildren();
  if (!items.length) {
    const p = document.createElement("section");
    p.textContent = t(
      "暂无提醒。可在电脑的提醒中心发送测试。",
      "No alerts. Send a test from Alert center on your computer.",
    );
    list.append(p);
  }
  for (const { events, at } of items) {
    const card = document.createElement("article"),
      top = document.createElement("div"),
      title = document.createElement("strong"),
      time = document.createElement("time");
    card.className = events.includes("due") ? "due" : events[0];
    top.className = "top";
    time.textContent = stamp(at);
    time.dateTime = new Date(at).toISOString();
    title.textContent = events.map((k) => t(...names[k])).join(" · ");
    top.append(title, time);
    card.append(top);
    list.append(card);
  }
}
async function api(path, data) {
  const res = await fetch(path, {
    method: data ? "POST" : "GET",
    headers: {
      ...(data ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}
function reset() {
  token = seen = "";
  last = 0;
  online = false;
  items = [];
  localStorage.removeItem("pair");
  render();
}
async function refresh() {
  if (!token || loading || document.hidden) return;
  const before = token;
  loading = true;
  try {
    const data = await api("/alerts");
    if (before !== token) return;
    last = Date.now();
    online = true;
    const latest = data.items[0]?.id || "empty";
    if (latest !== seen) {
      if (seen && data.items.length && navigator.vibrate)
        navigator.vibrate(120);
      items = data.items;
      seen = latest;
      render();
    } else badge();
  } catch (e) {
    if (before !== token) return;
    online = false;
    if (e.message === "401") {
      reset();
      $("error").textContent = t(
        "配对已失效，请重新连接。",
        "Pairing expired. Pair again.",
      );
    } else badge();
  } finally {
    loading = false;
  }
}
$("pairForm").onsubmit = async (e) => {
  e.preventDefault();
  $("pair").disabled = true;
  $("error").textContent = "";
  try {
    const { token: value } = await api("/pair", {
      code: $("code").value.trim(),
    });
    token = value;
    localStorage.setItem("pair", value);
    render();
    await refresh();
  } catch {
    $("error").textContent = t(
      "连接失败。请核对配对码、网络和有效期，必要时重启电脑端程序。",
      "Check the code, network and expiry. Restart the companion if needed.",
    );
  } finally {
    $("pair").disabled = false;
    $("code").value = "";
  }
};
$("language").onclick = () => {
  en = !en;
  localStorage.setItem("lang", en ? "en" : "zh");
  render();
};
$("refresh").onclick = refresh;
$("unpair").onclick = async () => {
  if (
    !confirm(
      t(
        "解除后会清空本次手机提醒，继续吗？",
        "Unpair and clear this session's phone alerts?",
      ),
    )
  )
    return;
  try {
    await api("/unpair", {});
    reset();
  } catch (e) {
    reset();
    if (e.message !== "401")
      $("error").textContent = t(
        "已清除手机上的配对信息。未能联系电脑，请停止或重启配套程序以结束这次连接。",
        "Cleared this phone. Stop or restart the companion to end the session on your computer.",
      );
  }
};
document.addEventListener("visibilitychange", refresh);
render();
refresh();
setInterval(refresh, 4000);
