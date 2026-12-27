import { channels } from "./channels.js";
import { connections } from "./connection-ui.js";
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
  validReviewDates,
  decisionConflict,
} from "./model.js";
import { signals, ordered } from "./agenda.js";
import { counts, reviewStages, readCounts } from "./reviews.js";
import { dataDialog } from "./data-dialog.js";
import { intakeDialog } from "./intake-dialog.js";
import { messages } from "./words.js";
import {
  summary,
  calendar,
  eligible,
  reference,
  measures,
  reviewBenchmarks,
} from "./insights.js";
import { portalFor, portals, contextURL } from "./portals.js";
import { noticeFields } from "./notice.js";
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
const themes = ["system", "light", "dark"];
let theme = "system",
  layout = "priority",
  threshold = 30,
  visiblePapers = [];
let capturedCounts = null,
  countStatus = "";
const countNames = ["invitations", "agreements", "reports"];
let statsOpen = false,
  selectedJournal = "",
  checking = false,
  exportVersion = "";
let liveCandidate = null,
  previouslyLive = false;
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
  $("conflictValues").textContent = "";
  fromPage = null;
  capturedCounts = null;
  liveCandidate = null;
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
  return stage(p.history.at(-1).text, contextURL(p));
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
      externalStart: i === 0 ? dateKey(new Date(d(18))) : "",
      externalEnd: i === 0 ? dateKey(new Date(d(2))) : "",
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
        {
          at: d(1),
          text,
          by: "page",
          ...(i === 1
            ? {
                reviews: [
                  { values: ["4", "2", "0"], by: "page", at: d(1) },
                  { values: ["4", "2", "1"], by: "page", at: now },
                ],
              }
            : {}),
        },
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
  "externalStart",
  "externalEnd",
  "idHeader",
  "statusHeader",
];
async function sync() {
  const { paperwatch: data, links } = await chrome.storage.local.get([
    "paperwatch",
    "links",
  ]);
  const localPapers = data?.papers || [];
  theme = data?.theme || "system";
  layout = data?.layout || "priority";
  threshold = data?.threshold || 30;
  const sessions = await chrome.storage.session.get(
    localPapers.map((p) => "live:" + p.key),
  );
  papers = localPapers.map((p) => ({
    ...p,
    live: !!sessions["live:" + p.key],
  }));
  hidden = !!data?.mask;
  if (hidden) {
    for (const el of document.querySelectorAll("dialog[open]")) el.close();
    search = $("search").value = "";
    selectedJournal = "";
    statsOpen = false;
    $("events").replaceChildren();
  }
  en = (data?.lang || chrome.i18n.getUILanguage().slice(0, 2)) !== "zh";
  linkHealth(links);
  render();
}
function linkHealth(links) {
  const failed = channels.filter((c) => {
    const slot = links?.push?.[c.id];
    return slot?.active && slot.last && slot.last.status !== "sent";
  });
  const locked = Object.values(links?.login || {}).some((s) => s.locked);
  const button = $("connections");
  button.dataset.target = locked ? "login" : failed[0]?.id || "";
  button.classList.toggle("linkWarning", !!button.dataset.target);
  button.title = locked
    ? tx("自动登录已锁定，请核对。", "Sign-in locked. Review settings.")
    : failed.length
      ? tx("推送异常 · ", "Delivery failed · ") +
        failed.map((c) => tx(...c.name)).join(", ")
      : "";
}
function render() {
  const list = demo ? examples() : papers;
  document.documentElement.lang = en ? "en" : "zh-Hans";
  document.title = tx("投稿追踪 · PaperWatch", "PaperWatch Local");
  document
    .querySelectorAll("[data-msg]")
    .forEach((el) => (el.textContent = t(el.dataset.msg)));
  applyTheme();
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
    ...[
      "how",
      "scheduleGuide",
      "quietExplain",
      "compareHelp",
      "how2",
      "how3",
      "resilience",
      "how4",
      "how5",
    ].map((k) => node("p", t(k))),
  );
  $("threshold").replaceChildren(
    ...[14, 30, 60, 90].map(
      (n) => new Option(tx(n + " 天", n + " days"), String(n)),
    ),
  );
  $("threshold").value = String(threshold);
  $("threshold").disabled = demo;
  $("test").hidden = demo;
  $("connections").hidden = $("dataTools").hidden = demo || hidden;
  $("notice").hidden = $("bulk").hidden = demo || hidden;
  $("add").hidden = hidden && !demo;
  $("excerpt").placeholder = tx(
    "稿号：EX-101\n编辑决定：小修\n返修截止日：2028年5月1日",
    "Manuscript ID: EX-101\nDecision: Minor Revision\nRevision due: 01 May 2028",
  );
  $("add").textContent = demo ? t("leave") : t("add");
  const count = list.filter((p) => p.auto).length;
  const current = list.filter((p) => !p.archived);
  const alerts = current.filter(needs).length;
  const archived = list.length - current.length;
  $("overview").textContent = demo
    ? t("fake")
    : tx(
        "看板 " +
          current.length +
          " 篇 · 定时查询 " +
          count +
          " 篇 · 有提醒 " +
          alerts +
          " 篇" +
          (archived ? " · 已归档 " + archived + " 篇" : ""),
        current.length +
          " on dashboard · " +
          count +
          " scheduled · " +
          alerts +
          " with alerts" +
          (archived ? " · " + archived + " archived" : ""),
      );
  renderTools(list, count);
  const flags = new Map(list.map((p) => [p, signals(p, threshold)]));
  const predicates = {
    all: () => true,
    active: (p) => !finished(badge(p)),
    edit: (p) => revision(badge(p)),
    attention: needs,
    end: (p) => finished(badge(p)),
    archived: (p) => p.archived,
  };
  if (!list.some((p) => p.archived)) {
    delete predicates.archived;
    if (filter === "archived") filter = "all";
  }
  const agenda = $("agenda");
  agenda.replaceChildren();
  agenda.hidden = !current.length || hidden;
  const overdue = current.filter((p) => flags.get(p).left < 0).length;
  const cards = [
    [
      "due",
      t("windowDue"),
      overdue
        ? tx("含 " + overdue + " 篇逾期", overdue + " overdue")
        : tx("含今天", "Including today"),
    ],
    ["missing", t("addDate"), tx("核对决定信", "Check decision letter")],
    [
      "verify",
      t("verifyNow"),
      tx("查询异常或状态不明", "Check or status unclear"),
    ],
    [
      "quiet",
      tx("久未变化", "No recent activity"),
      tx("至少 " + threshold + " 天", threshold + "+ days"),
    ],
  ];
  if (!agenda.hidden)
    for (const [key, label, sub] of cards) {
      const n = current.filter((p) => flags.get(p)[key]).length;
      const b = button(
        "",
        () => {
          filter = filter === key ? "all" : key;
          search = $("search").value = "";
          render();
          $("agenda")
            .querySelector("." + key)
            ?.focus({ preventScroll: true });
        },
        key + (n ? " hasItems" : ""),
      );
      b.setAttribute("aria-pressed", String(filter === key));
      b.title = key === "quiet" ? t("quietExplain") : label;
      b.append(node("strong", n), node("span", label), node("small", sub));
      agenda.append(b);
    }
  $("filters").replaceChildren();
  for (const [k, filterFn] of Object.entries(predicates)) {
    const b = button(
      k === "all" && archived ? tx("看板", "Dashboard") : t(k),
      () => {
        filter = k;
        render();
      },
      k === filter ? "active" : "",
    );
    b.append(
      node("b", (k === "archived" ? list : current).filter(filterFn).length),
    );
    b.setAttribute("aria-pressed", String(k === filter));
    $("filters").append(b);
  }
  $("empty").hidden = list.length > 0;
  $("papers").replaceChildren();
  const filtered = (filter === "archived" ? list : current)
    .filter(predicates[filter] || ((p) => flags.get(p)[filter]))
    .filter(
      (p) =>
        hidden ||
        [
          p.journal,
          p.title,
          p.id,
          reference(p),
          p.history.at(-1).text,
          pretty(p.history.at(-1).text, contextURL(p)),
          ...p.history.map((row) => row.previousID),
        ].some((s) => s && s.toLowerCase().includes(search.toLowerCase())),
    );
  const selected = cards.find(([key]) => key === filter);
  $("scope").replaceChildren();
  $("scope").hidden = !selected && !search;
  if (!$("scope").hidden)
    $("scope").append(
      node("b", (selected?.[1] || t("search")) + " · " + filtered.length),
      button(t("allClear") + " ×", () => {
        filter = "all";
        search = $("search").value = "";
        render();
      }),
    );
  $("layout").value = layout;
  $("layout").setAttribute("aria-label", t("order"));
  $("layout").hidden = hidden || !list.length;
  const groups = ordered(filtered, hidden ? "priority" : layout, flags);
  const benchmarks = hidden ? new Map() : reviewBenchmarks(list);
  visiblePapers = [];
  for (const group of groups) {
    if (group.name) {
      const title = node("div", "", "journalHeading");
      title.append(node("b", group.name), node("span", group.papers.length));
      $("papers").append(title);
    }
    for (const p of group.papers) {
      visiblePapers.push(p);
      renderPaper(p, visiblePapers.length, flags.get(p), benchmarks.get(p.key));
    }
  }
  if (!filtered.length && list.length)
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
  if (capture.rows.length > 1)
    box.append(button(t("bulk"), () => openIntake(capture), "primary"));
  if (capture.problem) box.append(node("p", t(capture.problem)));
  if (capture.problem === "login")
    box.append(button(t("autoLogin"), () => openLinks("login")));
  else if (capture.unsafe) box.append(node("p", t("unsafe")));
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
    const read = readCounts(capture.rows, formatID, r.id);
    const selected = { ...r, counts: read };
    row.append(
      node("span", r.id + " · " + r.status),
      button(old ? t("modify") : t("pick"), () => openForm(old, selected)),
    );
    box.append(row);
    if (!old) {
      for (const p of papers.filter((p) => !p.url && formatID(p.id) === k)) {
        const ask = tx("核对后更新本机记录 · ", "Review for local record · ");
        box.append(
          button(ask + p.journal + " / " + p.id, () => openForm(p, selected)),
        );
      }
    }
  }
}
function renderPaper(p, index, flags, baseline) {
  const a = $("card").content.firstElementChild.cloneNode(true);
  const el = (name) => a.querySelector("." + name);
  const k = badge(p),
    current = p.history.at(-1),
    done = finished(k);
  const name = siteName(contextURL(p));
  const recent = current.reviews?.at(-1);
  if (!hidden && recent) {
    const progress = el("progress");
    const prior = current.reviews.at(-2);
    recent.values.forEach((value, i) => {
      const field = node("span", t(countNames[i]) + " ");
      field.append(node("b", value));
      if (prior && prior.values[i] !== value)
        field.append(node("small", tx("上次 ", "prev. ") + prior.values[i]));
      progress.append(field);
    });
    progress.append(node("time", stamp(recent.at)));
  }
  if (baseline) {
    const line = node(
      "div",
      tx(
        "本篇首段审稿已观察 " +
          baseline.age +
          " 天 · 个人同刊中位数 " +
          baseline.median +
          " 天（" +
          baseline.n +
          " 篇已完成）",
        "First review observed for " +
          baseline.age +
          " d · Your median here " +
          baseline.median +
          " d (" +
          baseline.n +
          " completed)",
      ),
      "benchmark",
    );
    line.title = t("compareHelp");
    el("progress").after(line);
  }
  if (!hidden && !p.archived) {
    if (flags.missing) el("cue").append(node("span", t("fixDate")));
    if (flags.quiet)
      el("cue").append(
        node(
          "span",
          tx(
            "已 " + flags.age + " 天无新进展，建议核对原页",
            flags.age + " days without a change. Check the portal.",
          ),
        ),
      );
    if (k === "other" && !p.problem)
      el("cue").append(node("span", t("unknown")));
    if (flags.due) a.classList.add("urgent");
  }
  el("source").textContent = hidden
    ? t("hide") + " " + index
    : p.journal + (name ? "  /  " + name : "");
  el("unread").textContent = p.problem
    ? p.auto && p.retries
      ? t("retrying")
      : t("paused")
    : p.unread
      ? t("changedProgress")
      : p.deadlineAlert
        ? t("fresh")
        : "";
  el("chip").textContent = pretty(current.text, contextURL(p));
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
  if (p.live) dates.append(node("b", t("liveActive"), "calendar-ref"));
  if (!hidden && p.due && !done && reference(p))
    dates.append(node("span", reference(p), "calendar-ref"));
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
    const calc = measures(p);
    el("histitle").textContent =
      t("history") +
      (calc.rounds
        ? tx(
            " · 返修 " + calc.rounds + " 轮",
            " · Revision rounds " + calc.rounds,
          )
        : "");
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
          (hidden ? pretty(e.text, contextURL(p)) : e.text) +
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
      if (!hidden)
        for (const r of (e.reviews || []).slice().reverse())
          li.append(
            node(
              "div",
              stamp(r.at) +
                " · " +
                (r.by === "manual" ? t("manual") : t("online")) +
                " · " +
                r.values.map((v, i) => t(countNames[i]) + " " + v).join(" / "),
              "reviewLine",
            ),
          );
      ol.append(li);
    }
    const li = node("li", "");
    li.append(node("time", p.submitted), node("span", t("submitted")));
    ol.append(li);
    if (!demo && !hidden && done)
      el("links").append(
        button(t(p.archived ? "unarchive" : "archive"), async () => {
          const result = await send("archive", {
            key: p.key,
            version: p.version,
            value: !p.archived,
          });
          tell(t(result));
        }),
      );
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
  if (demo || hidden || p.archived) {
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
    if (p.auto || p.live)
      tools.append(button(t("pause"), () => send("pause", { key: p.key })));
    if (p.unread || p.deadlineAlert)
      tools.append(button(t("read"), () => send("read", { key: p.key })));
  }
  $("papers").append(a);
}
function statusContext() {
  return (
    $("url").value ||
    (fromPage && capture && (contextURL(capture) || capture.origin)) ||
    contextURL(papers.find((p) => p.key === editing) || {})
  );
}
function info() {
  if ($("status").value.trim() !== countStatus) {
    countStatus = $("status").value.trim();
    for (const name of countNames) $(name).value = "";
    capturedCounts = null;
    $("reviewFields").open = false;
  }
  $("reviewFields").hidden = !reviewStages.has(
    stage(countStatus, statusContext()),
  );
  const previous = papers.find((p) => p.key === editing);
  const conflict =
    !!previous &&
    !!countStatus &&
    decisionConflict(previous, countStatus, statusContext());
  $("conflict").hidden = !conflict;
  $("confirmDecision").checked = false;
  $("conflictValues").textContent = conflict
    ? [previous.history.at(-1).text, previous.due].filter(Boolean).join(" · ") +
      " → " +
      countStatus
    : "";
  $("interpret").textContent = $("status").value
    ? pretty($("status").value, statusContext())
    : "";
  const raw = $("url").value.trim();
  $("tip").textContent = portalFor(raw)?.tips?.[en ? 1 : 0] || "";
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
  $("verifiedDates").open = !!p?.externalStart;
  $("externalStart").max = $("externalEnd").max = dateKey();
  $("headers").open = !!p?.columns?.length;
  const values = {
    externalStart: p?.externalStart,
    externalEnd: p?.externalEnd,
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
      !sameRound(p.history.at(-1).text, (notice || r).status, contextURL(p))
        ? ""
        : p?.due),
    status: notice?.status || r?.status || p?.history.at(-1).text,
    url: p ? p.url : r ? capture.url : "",
    interval: p?.interval || 6,
  };
  for (const k of fields) $(k).value = values[k] || "";
  countStatus = $("status").value.trim();
  capturedCounts = r && counts(r.counts);
  const previous = p?.history.at(-1);
  const sample =
    capturedCounts ||
    (previous?.text === countStatus && previous?.reviews?.at(-1)?.values);
  countNames.forEach((name, i) => ($(name).value = sample?.[i] || ""));
  $("reviewFields").open = !!sample;
  $("submitted").max = dateKey();
  $("id").readOnly = $("journal").readOnly = !!p;
  $("auto").checked = !!p?.auto;
  previouslyLive = !!p?.live;
  liveCandidate =
    r?.entry && r.documentId && capture?.origin
      ? {
          id: r.id,
          entry: r.entry,
          documentId: r.documentId,
          tabId: capture.tabId,
          origin: capture.origin,
          portalKey: capture.portalKey,
          at: capture.at,
        }
      : null;
  $("liveOptions").hidden =
    (!liveCandidate && !previouslyLive) || !!p?.columns?.length;
  $("live").checked = previouslyLive;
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
    live: $("live").checked ? liveCandidate : null,
    stopLive: previouslyLive && !$("live").checked,
  };
  for (const k of fields) data[k] = $(k).value.trim();
  data.interval = Number(data.interval);
  data.confirmDecision = !$("conflict").hidden && $("confirmDecision").checked;
  if (!$("conflict").hidden && !data.confirmDecision) {
    $("confirmDecision").focus();
    return;
  }
  data.sourceOrigin =
    data.fromPage && capture ? contextURL(capture) || capture.origin : "";
  const values = countNames.map((name) => $(name).value.trim());
  if (!$("reviewFields").hidden && values.some(Boolean)) {
    const sample = counts(values);
    if (!sample) {
      $("reviewFields").open = true;
      $("warn").textContent = t("countsError");
      return;
    }
    const current = papers.find((p) => p.key === editing)?.history.at(-1);
    if (
      current?.text !== data.status ||
      current?.reviews?.at(-1)?.values.join() !== sample.join()
    ) {
      data.counts = sample;
      data.pageCounts = capturedCounts?.join() === sample.join();
    }
  }
  if (!validReviewDates(data.submitted, data.externalStart, data.externalEnd)) {
    $("warn").textContent = t("invalidReviewDates");
    return;
  }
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
$("auto").onchange = () => {
  if ($("auto").checked) $("live").checked = false;
};
$("live").onchange = () => {
  if ($("live").checked) $("auto").checked = false;
};
$("url").oninput = $("status").oninput = info;
$("add").onclick = () => {
  if (demo) {
    demo = false;
    filter = "all";
    statsOpen = false;
    sync();
  } else openForm();
};
$("lang").onclick = () => send("lang", { lang: en ? "zh" : "en" });
function listPortals() {
  const box = $("publisherList"),
    query = $("findPortal").value.trim().toLowerCase();
  box.replaceChildren();
  box.scrollTop = 0;
  const matches = portals.filter((p) =>
    [p.name, p.publisher, p.key, ...p.hosts, ...p.tips]
      .join(" ")
      .toLowerCase()
      .includes(query),
  );
  $("portalTotal").textContent =
    matches.length + " / " + portals.length + tx(" 项规则", " profiles");
  for (const p of matches) {
    const row = node("section", "");
    row.append(
      p.entry
        ? button((p.publisher || p.name) + " ↗", () => {
            if (!demo) chrome.tabs.create({ url: p.entry });
          })
        : node("b", p.name),
      node("p", p.tips[en ? 1 : 0]),
      node("small", p.hosts[0] || tx("按站点路径识别", "Path-based")),
    );
    box.append(row);
  }
  if (!matches.length)
    box.append(
      node(
        "p",
        tx(
          "未找到。其他网站可用标准表格或自定义列名。",
          "No match. Try standard tables or custom headings.",
        ),
      ),
    );
}
$("findPortal").oninput = listPortals;
$("portals").onclick = () => {
  const input = $("findPortal");
  input.value = "";
  input.placeholder = tx(
    "搜平台、域名或关键词",
    "Search portals, domains or keywords",
  );
  input.setAttribute("aria-label", input.placeholder);
  listPortals();
  $("portalDialog").showModal();
  input.focus();
};
$("batch").onclick = async () => {
  if (checking || hidden || demo || !papers.some((p) => p.auto)) return;
  checking = true;
  renderTools(papers, 1);
  try {
    const answer = await send("batch");
    tell(t(["error", "busy"].includes(answer) ? answer : "batchDone"));
  } finally {
    checking = false;
    render();
  }
};
$("stats").onclick = () => {
  statsOpen = !statsOpen;
  render();
};
$("byJournal").onchange = () => {
  selectedJournal = $("byJournal").value;
  render();
};
function renderTools(list, count) {
  $("desktools").hidden = hidden;
  $("stats").disabled = !list.length;
  $("stats").setAttribute("aria-expanded", String(statsOpen && !hidden));
  $("portals").hidden = demo;
  $("batch").hidden = demo;
  $("batch").disabled = !count || checking;
  $("batch").textContent = t(checking ? "batchBusy" : "batch");
  $("batch").title = t(count ? "scheduledTip" : "noScheduled");
  $("export").hidden = demo;
  $("export").disabled = !list.length;
  $("metrics").hidden = hidden || !statsOpen || !list.length;
  if ($("metrics").hidden) {
    $("kpis").replaceChildren();
    $("byJournal").replaceChildren();
    $("verifiedDays").replaceChildren();
    return;
  }
  const names = [...new Set(list.map((p) => p.journal))].sort((a, b) =>
    a.localeCompare(b),
  );
  if (!names.includes(selectedJournal)) selectedJournal = "";
  const select = $("byJournal");
  select.setAttribute("aria-label", t("byJournal"));
  select.replaceChildren(
    new Option(t("allJournals"), ""),
    ...names.map((s) => new Option(s, s)),
  );
  select.value = selectedJournal;
  const m = summary(
    list.filter((p) => !selectedJournal || p.journal === selectedJournal),
  );
  const dd = (n) =>
    n === null ? "—" : tx(n + " 天", n + (n === 1 ? " day" : " days"));
  const facts = [
    [
      "initialMetric",
      dd(m.first),
      tx(
        m.initialN + " 篇有效记录",
        m.initialN +
          (m.initialN === 1 ? " eligible paper" : " eligible papers"),
      ),
    ],
    [
      "reviewMetric",
      dd(m.review),
      tx(
        m.reviewN + " 段已结束",
        m.reviewN + (m.reviewN === 1 ? " completed span" : " completed spans"),
      ),
    ],
    [
      "revisionMetric",
      String(m.rounds),
      tx(
        m.reviseN + " 篇收到修改要求",
        m.reviseN +
          (m.reviseN === 1 ? " paper with requests" : " papers with requests"),
      ),
    ],
    [
      "successMetric",
      m.rate === null ? "—" : m.rate + "%",
      tx(
        m.yes + " 接收 · " + m.no + " 拒稿",
        m.yes + " accepted · " + m.no + " rejected",
      ),
    ],
  ];
  $("kpis").replaceChildren(
    ...facts.map(([k, v, d]) => {
      const cell = node("div", "");
      cell.append(node("span", t(k)), node("strong", v), node("small", d));
      return cell;
    }),
  );
  $("verifiedDays").textContent = m.sentN
    ? tx(
        "送外审前中位数 " +
          dd(m.confirmedInitial) +
          "（" +
          m.sentN +
          " 篇） · 首轮外审中位数 " +
          dd(m.external) +
          "（" +
          m.externalN +
          " 篇）",
        "Median to external review " +
          dd(m.confirmedInitial) +
          " (n = " +
          m.sentN +
          ") · Median first external review " +
          dd(m.external) +
          " (n = " +
          m.externalN +
          ")",
      )
    : t("verifiedNote");
  $("definitions").replaceChildren(
    ...[1, 2, 3, 4].map((i) => node("p", t("explain" + i))),
  );
  $("truncated").hidden = !m.partial;
}
function dateSignature(list) {
  return JSON.stringify(eligible(list).map((p) => [p.key, p.version, p.due]));
}
function calendarList() {
  const events = eligible(papers);
  exportVersion = dateSignature(papers);
  const box = $("events");
  box.replaceChildren();
  for (const p of events) {
    const row = node("label", "", "eventline");
    const c = document.createElement("input");
    c.type = "checkbox";
    c.checked = true;
    c.value = p.key;
    row.append(
      c,
      node("b", p.due),
      node("span", p.journal + " · " + p.id),
      node("code", reference(p)),
    );
    box.append(row);
  }
  if (!events.length) box.append(node("p", t("noDates")));
  $("download").disabled = !events.length;
}
$("events").onchange = () =>
  ($("download").disabled = !$("events").querySelector("input:checked"));
$("export").onclick = () => {
  if (demo || hidden) return;
  calendarList();
  $("calendarDialog").showModal();
};
$("calendarDialog").addEventListener("close", () => {
  $("events").replaceChildren();
  exportVersion = "";
});
$("download").onclick = async () => {
  const { paperwatch: data, links } = await chrome.storage.local.get([
    "paperwatch",
    "links",
  ]);
  if (demo || hidden || data?.mask || !$("calendarDialog").open) return;
  if (!data || dateSignature(data.papers) !== exportVersion) {
    await sync();
    if (!hidden) {
      calendarList();
      $("events").prepend(node("p", t("changedDates")));
    }
    return;
  }
  const ids = new Set(
    Array.from($("events").querySelectorAll("input:checked"), (c) => c.value),
  );
  const content = calendar(
    data.papers.filter((p) => ids.has(p.key)),
    en,
  );
  if (!content) return;
  const href = URL.createObjectURL(
    new Blob([content], { type: "text/calendar;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = href;
  a.download = "PaperWatch-" + dateKey() + ".ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
  $("calendarDialog").close();
};
function applyTheme() {
  const dark = theme === "dark" || (theme === "system" && systemTheme.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $("theme").textContent = t(
    { light: "themeLight", dark: "themeDark", system: "themeSystem" }[theme],
  );
  $("theme").title = t("themeHint");
  $("theme").setAttribute(
    "aria-label",
    t("themeHint") + " · " + $("theme").textContent,
  );
}
systemTheme.addEventListener("change", applyTheme);
$("theme").onclick = () =>
  send("display", {
    theme: themes[(themes.indexOf(theme) + 1) % themes.length],
  });
$("layout").onchange = () => {
  if (demo) {
    layout = $("layout").value;
    render();
  } else send("display", { layout: $("layout").value });
};
$("threshold").onchange = () =>
  send("display", { threshold: Number($("threshold").value) });
const openLinks = connections({
  $,
  node,
  button,
  send,
  tx,
  t,
  stamp,
  getCapture: () => capture,
  records: () => papers,
  enabled: () => !hidden && !demo,
});
const openIntake = intakeDialog({
  $,
  t,
  tx,
  node,
  send,
  tell,
  records: () => papers,
  complete: (usedCapture) => {
    if (usedCapture) capture = null;
    filter = "all";
    search = $("search").value = "";
    sync();
  },
});
dataDialog({
  $,
  t,
  tx,
  send,
  tell,
  enabled: () => !demo && !hidden,
  selection: () => ({
    total: papers.length,
    en,
    keys: visiblePapers.map((p) => p.key),
    versions: visiblePapers.map((p) => p.version),
  }),
});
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
  else if (area === "local" && d.links) linkHealth(d.links.newValue);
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
