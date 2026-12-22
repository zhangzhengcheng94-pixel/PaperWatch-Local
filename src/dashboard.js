import {
  labels,
  stage,
  finished,
  revision,
  days,
  dateKey,
  pattern,
  siteName,
  formatID,
  matching,
  sameRound,
  columnPair,
  safeURL,
} from "./model.js";
import { messages } from "./words.js";
import { noticeFields } from "./notice.js";
let noticeValue = null,
  roundRecord = null;
const $ = (id) => document.getElementById(id);
const node = (tag, text, cls) => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
const button = (title, fn, cls) => {
  const b = node("button", title, cls);
  b.onclick = fn;
  return b;
};
let en = true,
  papers = [],
  filter = "all",
  search = "",
  hidden = false,
  demo = false,
  capture = null,
  editing = null,
  editVersion,
  fromPage,
  timeout;
const expanded = new Set();
$("editor").addEventListener("close", () => {
  $("edit").reset();
  $("site").textContent = "";
  $("interpret").textContent = "";
  $("warn").textContent = "";
  fromPage = null;
  noticeValue = null;
});
$("roundDialog").addEventListener("close", () => {
  $("roundForm").reset();
  roundRecord = null;
});
const t = (k) => messages[k]?.[en ? 1 : 0] || messages.error[en ? 1 : 0];
const tx = (zh, eng) => (en ? eng : zh);
const pretty = (s, url) => labels[stage(s, url)][en ? 1 : 0];
const stamp = (ms) =>
  new Intl.DateTimeFormat(en ? "en-GB" : "zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    year: "numeric",
    hour12: false,
  }).format(ms);
const send = async (op, extra = {}) => {
  try {
    return await chrome.runtime.sendMessage({ op, ...extra });
  } catch {
    return "error";
  }
};
function tell(msg) {
  clearTimeout(timeout);
  $("message").hidden = false;
  $("message").textContent = msg;
  timeout = setTimeout(() => {
    $("message").hidden = true;
  }, 5500);
}
function badge(p) {
  return stage(p.history.at(-1).text, p.url);
}
function needs(p) {
  return p.unread || p.problem || p.deadlineAlert;
}
function examples() {
  return [
    [
      "Journal of Example Research",
      "EX-101",
      "A · Field experiment",
      "Minor Revision",
      3,
    ],
    [
      "Methods Bulletin",
      "EX-102",
      "B · Reproducibility study",
      "Under Review",
      0,
    ],
    ["Sample Letters", "EX-103", "C · Open methods", "With Editor", 0],
    ["Research Examples", "EX-104", "D · Protocol validation", "Accepted", 0],
  ].map(([journal, id, title, text, due], i) => {
    const now = Date.now(),
      d = (n) => now - 86400000 * n;
    return {
      key: "demo" + i,
      journal,
      id,
      title,
      due: due ? dateKey(new Date(d(-due))) : "",
      unread: i === 0,
      submitted: dateKey(new Date(d(45 - i * 5))),
      checked: now,
      history: [
        { at: d(30 - i * 5), text: "Submitted", by: "manual" },
        {
          at: d(16 - i * 4),
          text: i === 0 ? "Under Review" : "Technical Check",
          by: "page",
        },
        { at: d(1), text, by: "page" },
      ],
    };
  });
}
const fields = [
  "journal",
  "id",
  "title",
  "submitted",
  "due",
  "status",
  "url",
  "interval",
  "idHeader",
  "statusHeader",
];
async function sync() {
  const data = (await chrome.storage.local.get("paperwatch")).paperwatch;
  papers = data?.papers || [];
  hidden = !!data?.mask;
  if (hidden) {
    for (const el of document.querySelectorAll("dialog[open]")) el.close();
    search = $("search").value = "";
  }
  en = (data?.lang || chrome.i18n.getUILanguage().slice(0, 2)) !== "zh";
  render();
}
function render() {
  const list = demo ? examples() : papers;
  document.documentElement.lang = en ? "en" : "zh-Hans";
  document.title = tx("投稿追踪 · PaperWatch", "PaperWatch Local");
  document
    .querySelectorAll("[data-msg]")
    .forEach((el) => (el.textContent = t(el.dataset.msg)));
  $("lang").textContent = tx("English", "简体中文");
  $("mask").textContent = hidden ? t("reveal") : t("mask");
  $("search").placeholder = t("search");
  $("search").setAttribute("aria-label", t("search"));
  $("search").disabled = hidden;
  $("guide").title = t("help");
  document
    .querySelectorAll("button.close:not([data-msg])")
    .forEach((el) => el.setAttribute("aria-label", t("dismiss")));
  $("interval").setAttribute("aria-label", t("auto"));
  $("helpbody").replaceChildren(
    ...["how", "how2", "how3", "resilience", "how4", "how5"].map((k) =>
      node("p", t(k)),
    ),
  );
  $("test").hidden = demo;
  $("notice").hidden = demo || hidden;
  $("add").hidden = hidden && !demo;
  $("excerpt").placeholder = tx(
    "稿号：EX-101\n编辑决定：小修\n返修截止日：2028年5月1日",
    "Manuscript ID: EX-101\nDecision: Minor Revision\nRevision due: 01 May 2028",
  );
  $("add").textContent = demo ? t("leave") : t("add");
  const count = list.filter((p) => p.auto).length;
  $("overview").textContent = demo
    ? t("fake")
    : tx(
        list.length +
          " 篇稿件 · " +
          count +
          " 篇定时查询 · " +
          list.filter(needs).length +
          " 篇需关注",
        list.length +
          " papers · " +
          count +
          " scheduled · " +
          list.filter(needs).length +
          " need attention",
      );
  const filters = {
    all: () => true,
    active: (p) => !finished(badge(p)),
    edit: (p) => revision(badge(p)),
    attention: needs,
    end: (p) => finished(badge(p)),
  };
  $("filters").replaceChildren();
  for (const [k, filterFn] of Object.entries(filters)) {
    const b = button(
      t(k),
      () => {
        filter = k;
        render();
      },
      k === filter ? "active" : "",
    );
    b.append(node("b", list.filter(filterFn).length));
    b.setAttribute("aria-pressed", String(k === filter));
    $("filters").append(b);
  }
  $("empty").hidden = list.length > 0;
  $("papers").replaceChildren();
  const sorted = list
    .filter(filters[filter])
    .filter(
      (p) =>
        hidden ||
        [
          p.journal,
          p.title,
          p.id,
          p.history.at(-1).text,
          pretty(p.history.at(-1).text, p.url),
        ].some((s) => s.toLowerCase().includes(search.toLowerCase())),
    );
  sorted.sort(
    (a, b) =>
      Number(!!needs(b)) - Number(!!needs(a)) ||
      (a.due || "9999").localeCompare(b.due || "9999") ||
      b.checked - a.checked,
  );
  sorted.forEach((p, i) => renderPaper(p, i + 1));
  if (!sorted.length && list.length)
    $("papers").append(node("p", t("noresults"), "box"));
  renderCapture();
}
function renderCapture() {
  const box = $("capture");
  box.replaceChildren();
  box.hidden =
    hidden || demo || !capture || (!capture.rows?.length && !capture.problem);
  if (box.hidden) return;
  const heading = node("div", "", "between");
  heading.append(
    node("b", t("found")),
    button(t("dismiss"), () => {
      capture = null;
      renderCapture();
    }),
  );
  box.append(heading);
  if (capture.problem) box.append(node("p", t(capture.problem)));
  if (capture.unsafe) box.append(node("p", t("unsafe")));
  const seen = new Set();
  for (const r of capture.rows) {
    const k = formatID(r.id);
    if (seen.has(k)) continue;
    seen.add(k);
    if (!matching(capture.rows, r.id)) {
      box.append(node("p", t("missing")));
      continue;
    }
    const old = papers.find(
      (p) => capture.url && p.url === capture.url && formatID(p.id) === k,
    );
    const row = node("div", "", "between");
    row.append(
      node("span", r.id + " · " + r.status),
      button(old ? t("modify") : t("pick"), () => openForm(old, r)),
    );
    box.append(row);
    if (!old) {
      for (const p of papers.filter((p) => !p.url && formatID(p.id) === k)) {
        const ask = tx("核对后更新本机记录 · ", "Review for local record · ");
        box.append(
          button(ask + p.journal + " / " + p.id, () => openForm(p, r)),
        );
      }
    }
  }
}
function renderPaper(p, index) {
  const a = $("card").content.firstElementChild.cloneNode(true);
  const el = (name) => a.querySelector("." + name);
  const k = badge(p),
    current = p.history.at(-1),
    done = finished(k);
  const name = siteName(p.url);
  el("source").textContent = hidden
    ? t("hide") + " " + index
    : p.journal + (name ? "  /  " + name : "");
  el("unread").textContent = p.problem
    ? p.auto && p.retries
      ? t("retrying")
      : t("paused")
    : p.unread
      ? t("changed")
      : p.deadlineAlert
        ? t("fresh")
        : "";
  el("chip").textContent = pretty(current.text, p.url);
  el("chip").classList.add(
    k === "rejected" || k === "other"
      ? "warn"
      : revision(k)
        ? "edit"
        : done
          ? "end"
          : "normal",
  );
  a.querySelector("h2").textContent = hidden ? "••••••" : p.title || p.id;
  const elapsed = Math.max(
    0,
    days(done ? dateKey(new Date(current.at)) : dateKey(), p.submitted),
  );
  el("state").textContent =
    (hidden ? "" : (p.title ? p.id + "  ·  " : "") + current.text + "  ·  ") +
    tx(
      (done ? "历时 " : "已投 ") + elapsed + " 天",
      elapsed + (done ? " days to last status" : " days since submission"),
    );
  const dates = el("dates");
  dates.append(node("span", t("last") + "  " + stamp(p.checked)));
  if (!done) {
    const daysHere = Math.max(
      0,
      days(dateKey(), dateKey(new Date(current.at))),
    );
    dates.append(
      node(
        "span",
        tx(
          "本状态已记录 " + daysHere + " 天",
          "Observed for " + daysHere + (daysHere === 1 ? " day" : " days"),
        ),
      ),
    );
  }
  if (p.auto)
    dates.append(
      node(
        "span",
        p.next < Date.now() - 15 * 60000
          ? t("overdueCheck")
          : t("next") + "  " + stamp(p.next),
      ),
    );
  if (p.due && !done) {
    const n = days(p.due, dateKey());
    dates.append(
      node(
        "b",
        p.due +
          " · " +
          (n === 0
            ? t("today")
            : n < 0
              ? tx("已超期 " + -n + " 天", -n + " days overdue")
              : tx("还剩 " + n + " 天", n + " days left")),
        "deadline",
      ),
    );
  }
  if (p.problem)
    el("problem").textContent =
      t(p.problem) +
      (p.attempt ? " · " + t("attempt") + " " + stamp(p.attempt) : "");
  const isOpen = expanded.has(p.key);
  el("expand").setAttribute("aria-expanded", String(isOpen));
  el("expand").textContent = isOpen
    ? t("collapse") + "  −"
    : t("history") + "  ＋";
  el("expand").onclick = () => {
    if (isOpen) expanded.delete(p.key);
    else expanded.add(p.key);
    render();
  };
  el("more").hidden = !isOpen;
  if (isOpen) {
    el("histitle").textContent = t("history");
    el("copy").hidden = hidden || demo;
    el("copy").textContent = t("copy");
    el("copy").onclick = async () => {
      try {
        await navigator.clipboard.writeText(p.id);
        tell(t("copied"));
      } catch {
        tell(t("error"));
      }
    };
    const history = p.history.slice().reverse();
    const ol = a.querySelector("ol");
    for (const e of history) {
      const li = node("li", "");
      li.append(
        node("time", stamp(e.at)),
        node(
          "span",
          (hidden ? pretty(e.text, p.url) : e.text) +
            " · " +
            (e.by === "notice"
              ? t("imported")
              : e.by === "manual"
                ? t("manual")
                : t("online")),
        ),
      );
      if (!hidden && e.previousID)
        li.append(node("div", e.previousID + " → " + e.newID, "idChange"));
      ol.append(li);
    }
    const li = node("li", "");
    li.append(node("time", p.submitted), node("span", t("submitted")));
    ol.append(li);
    if (!demo && !hidden && !done)
      el("links").append(
        button(t("round"), () => {
          roundRecord = { key: p.key, version: p.version };
          $("roundForm").reset();
          $("roundWarn").textContent = "";
          $("oldID").value = p.id;
          $("roundDialog").showModal();
          $("newID").focus();
        }),
      );
    if (!demo && !hidden)
      el("links").append(
        button(
          t("remove"),
          async () => {
            if (confirm(t("confirm")))
              tell(t(await send("remove", { key: p.key })));
          },
          "danger",
        ),
      );
  }
  const tools = el("toolbar");
  if (demo || hidden) {
    tools.hidden = true;
  } else {
    if (p.url && safeURL(p.url)) {
      tools.append(
        button(t("check"), async (e) => {
          const b = e.currentTarget;
          if (!(await grant(p.url))) {
            tell(t("permission"));
            return;
          }
          b.disabled = true;
          tell(t("checking"));
          tell(t(await send("check", { key: p.key })));
          b.disabled = false;
        }),
      );
      tools.append(
        button(t("visit"), () => chrome.tabs.create({ url: p.url })),
      );
    }
    tools.append(button(t("modify"), () => openForm(p)));
    if (p.auto)
      tools.append(button(t("pause"), () => send("pause", { key: p.key })));
    if (p.unread || p.deadlineAlert)
      tools.append(button(t("read"), () => send("read", { key: p.key })));
  }
  $("papers").append(a);
}
function info() {
  $("interpret").textContent = $("status").value
    ? pretty($("status").value, $("url").value)
    : "";
  const raw = $("url").value.trim();
  if (!raw || !safeURL(raw))
    $("site").textContent = raw ? t("unsafe") : t("noURL");
  else {
    const host = new URL(raw).hostname;
    $("site").textContent =
      host === siteName(raw) ? host : siteName(raw) + " · " + host;
  }
}
function openForm(p, r, notice = null) {
  noticeValue = notice;
  $("fromNotice").hidden = !notice;
  editing = p?.key || "";
  editVersion = p?.version;
  fromPage = r?.status;
  $("formtitle").textContent = p ? t("modify") : t("add");
  $("interval").replaceChildren(
    ...[2, 6, 12, 24].map(
      (n) =>
        new Option(tx("每 " + n + " 小时", "Every " + n + " h"), String(n)),
    ),
  );
  $("options").replaceChildren(
    ...[
      "Submitted",
      "Technical Check",
      "With Editor",
      "Awaiting AE Assignment",
      "Reviewers Invited",
      "Under Review",
      "Required Reviews Completed",
      "Decision in Process",
      "Major Revision",
      "Minor Revision",
      "Revision Submitted",
      "Accepted",
      "Rejected",
      "In Production",
      "Published",
    ].map((s) => new Option(s, s)),
  );
  $("headers").open = !!p?.columns?.length;
  const values = {
    idHeader: p?.columns?.[0],
    statusHeader: p?.columns?.[1],
    journal: p?.journal,
    id: p?.id || notice?.id || r?.id,
    title: p?.title,
    submitted: p?.submitted || notice?.submitted || "",
    due:
      notice?.due ||
      (p &&
      (r || notice) &&
      !sameRound(p.history.at(-1).text, (notice || r).status)
        ? ""
        : p?.due),
    status: notice?.status || r?.status || p?.history.at(-1).text,
    url: p ? p.url : r ? capture.url : "",
    interval: p?.interval || 6,
  };
  for (const k of fields) $(k).value = values[k] || "";
  $("submitted").max = dateKey();
  $("id").readOnly = $("journal").readOnly = !!p;
  $("auto").checked = !!p?.auto;
  $("warn").textContent = "";
  info();
  $("editor").showModal();
}
async function grant(url) {
  try {
    return await chrome.permissions.request({ origins: [pattern(url)] });
  } catch {
    return false;
  }
}
$("edit").onsubmit = async (e) => {
  e.preventDefault();
  const data = {
    key: editing,
    version: editVersion,
    noticeDue: !!noticeValue?.due && noticeValue.due === $("due").value,
    fromNotice:
      !!noticeValue &&
      noticeValue.status === $("status").value.trim() &&
      formatID(noticeValue.id) === formatID($("id").value),
    fromPage: !!fromPage && fromPage === $("status").value.trim(),
    auto: $("auto").checked,
  };
  for (const k of fields) data[k] = $(k).value.trim();
  data.interval = Number(data.interval);
  if (!columnPair(data.idHeader, data.statusHeader)) {
    $("warn").textContent = t("headersError");
    return;
  }
  if ((data.auto || data.url) && !safeURL(data.url)) {
    $("warn").textContent = t("unsafe");
    return;
  }
  if (data.auto && !(await grant(data.url))) {
    $("warn").textContent = t("permission");
    return;
  }
  $("save").disabled = true;
  const result = await send("save", { data });
  $("save").disabled = false;
  if (result === "saved") {
    if (fromPage) capture = null;
    $("editor").close();
    filter = "all";
    search = $("search").value = "";
    await sync();
    tell(t(result));
  } else $("warn").textContent = t(result);
};
$("url").oninput = $("status").oninput = info;
$("add").onclick = () => {
  if (demo) {
    demo = false;
    filter = "all";
    render();
  } else openForm();
};
$("lang").onclick = () => send("lang", { lang: en ? "zh" : "en" });
$("guide").onclick = () => $("instructions").showModal();
$("mask").onclick = () => {
  search = $("search").value = "";
  send("mask", { mask: !hidden });
};
$("test").onclick = async () => tell(t(await send("test")));
$("demo").onclick = () => {
  demo = true;
  filter = "all";
  expanded.add("demo0");
  render();
};
$("search").oninput = (e) => {
  search = e.target.value.trim();
  render();
};
document
  .querySelectorAll(".close")
  .forEach((b) => (b.onclick = () => b.closest("dialog").close()));
chrome.storage.onChanged.addListener((d, area) => {
  if (area === "local" && d.paperwatch) sync();
});
$("roundForm").onsubmit = async (e) => {
  e.preventDefault();
  $("saveRound").disabled = true;
  const result = await send("round", { ...roundRecord, id: $("newID").value });
  $("saveRound").disabled = false;
  if (result !== "roundSaved") {
    $("roundWarn").textContent = t(result);
    return;
  }
  $("roundDialog").close();
  filter = "all";
  search = $("search").value = "";
  await sync();
  tell(t(result));
};
$("notice").onclick = () => {
  $("excerpt").value = "";
  $("result").replaceChildren();
  $("pasteDialog").showModal();
  $("excerpt").focus();
};
$("pasteDialog").addEventListener("close", () => {
  $("excerpt").value = "";
  $("result").replaceChildren();
});
$("noticeDemo").onclick = () => {
  const d = new Date();
  d.setDate(d.getDate() + 10);
  $("excerpt").value =
    tx(
      "稿号：EX-101\n编辑决定：小修\n返修截止日：",
      "Manuscript ID: EX-101\nDecision: Minor Revision\nRevision due: ",
    ) + dateKey(d);
  $("result").replaceChildren();
};
$("excerpt").oninput = () => $("result").replaceChildren();
$("recognize").onclick = () => {
  const fields = noticeFields($("excerpt").value);
  const result = $("result");
  result.replaceChildren();
  if (fields.error) {
    result.textContent = t(fields.error);
    return;
  }
  $("excerpt").value = "";
  result.append(
    node(
      "b",
      [fields.id, fields.status, fields.submitted, fields.due]
        .filter(Boolean)
        .join(" · "),
    ),
  );
  const exact = papers.filter((p) => formatID(p.id) === formatID(fields.id));
  const choose = (p) => {
    $("pasteDialog").close();
    openForm(p, null, fields);
  };
  for (const p of exact)
    result.append(
      button(t("reviewExisting") + " · " + p.journal + " / " + p.id, () =>
        choose(p),
      ),
    );
  result.append(button(t("reviewNew"), () => choose(null)));
};
let renderedDay = dateKey();
function refreshDay() {
  const today = dateKey();
  if (today !== renderedDay) {
    renderedDay = today;
    render();
  }
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshDay();
});
setInterval(refreshDay, 60000);
async function start() {
  const key = location.hash.slice(1);
  if (/^[a-f0-9-]{36}$/.test(key)) {
    const data = (await chrome.storage.session.get(key))[key];
    if (data && Date.now() - data.at < 600000) capture = data;
    await chrome.storage.session.remove(key);
    history.replaceState(null, "", location.pathname);
  }
  await sync();
}
start();
