import { inspect } from "./login.js";
import {
  configure,
  notify,
  attemptLogin,
  confirmLogin,
  pruneLogins,
  revoke,
} from "./connections.js";
import { newPapers } from "./intake.js";
import { planRestore } from "./transfer.js";
import { portalFor, contextURL } from "./portals.js";
import { reviewStages, counts, addCounts } from "./reviews.js";
import { readPage } from "./extract.js";
import {
  safeURL,
  pattern,
  pageProblem,
  normalize,
  formatID,
  cleanID,
  matching,
  readingSignature,
  decisionConflict,
  sameRound,
  columnPair,
  validDate,
  validReviewDates,
  dateKey,
  stage,
  finished,
  dueNotice,
  pairUpdate,
  applyCheck,
  newRound,
  candidate,
} from "./model.js";

const api = chrome;
const defaultLang = api.i18n.getUILanguage().startsWith("zh") ? "zh" : "en";
const view = api.runtime.getURL("dashboard.html");
const running = new Set();
let writes = Promise.resolve();
async function state() {
  const { paperwatch } = await api.storage.local.get("paperwatch");
  return paperwatch || { papers: [], lang: defaultLang };
}
function mutate(fn) {
  const action = writes.then(async () => {
    const s = await state();
    const result = await fn(s);
    await api.storage.local.set({ paperwatch: s });
    await badge(s);
    return result;
  });
  writes = action.catch(() => {});
  return action;
}
async function badge(s) {
  const count = s.papers.filter(
    (p) => p.unread || p.problem || p.deadlineAlert,
  ).length;
  await api.action.setBadgeText({ text: count ? String(count) : "" });
  await api.action.setBadgeBackgroundColor({ color: "#ad4237" });
}
async function alertUser(kind) {
  const { lang } = await state();
  const delivery =
    kind === "test" ? Promise.resolve() : notify(kind, lang).catch(() => {});
  const msg = {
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
  try {
    await api.notifications.create(kind, {
      type: "basic",
      iconUrl: api.runtime.getURL("icons/128.png"),
      title: "PaperWatch Local",
      message: msg[kind][lang === "zh" ? 0 : 1],
    });
    return true;
  } catch {
    return false;
  } finally {
    await delivery;
  }
}
async function initialize() {
  await api.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
  if (!(await api.alarms.get("tracker")))
    await api.alarms.create("tracker", {
      delayInMinutes: 1,
      periodInMinutes: 15,
    });
  await badge(await state());
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function readTab(tabId, columns = [], url = "") {
  const rules = { ...portalFor(url)?.rules, capture: !columns.length };
  try {
    let frames;
    try {
      frames = await api.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: readPage,
        args: [columns, rules],
      });
    } catch {
      frames = await api.scripting.executeScript({
        target: { tabId },
        func: readPage,
        args: [columns, rules],
      });
    }
    const rows = frames
      .flatMap((f) =>
        (f.result?.rows || []).map((r) =>
          f.frameId === 0 && f.documentId && f.result?.entry
            ? { ...r, documentId: f.documentId, entry: f.result.entry }
            : r,
        ),
      )
      .filter((r) => cleanID(r.id) && candidate(r.status))
      .slice(0, 200);
    for (const reason of ["login", "overflow", "loading"])
      if (frames.some((f) => f.result?.problem === reason))
        return { rows: [], problem: reason };
    if (frames.reduce((n, f) => n + (f.result?.rows?.length || 0), 0) > 200)
      return { rows: [], problem: "overflow" };
    return { rows, problem: rows.length ? "" : "layout" };
  } catch {
    return { rows: [], problem: "permission" };
  }
}
// The user clicks the toolbar button on an author page. No title, manuscript text or login is collected.
api.action.onClicked.addListener(async (tab) => {
  const allowed = tab.url?.startsWith("https://");
  let result = allowed
    ? await readTab(tab.id, [], tab.url)
    : { rows: [], problem: "" };
  const url = safeURL(tab.url);
  if (allowed && result.problem === "login") {
    result.rows = [];
    result.login = await inspect(tab.id, new URL(tab.url).origin);
  }
  if (allowed) {
    const current = await api.tabs.get(tab.id).catch(() => null);
    if (!current || current.url !== tab.url)
      result = { problem: "redirect", rows: [] };
  }
  const key = crypto.randomUUID();
  const captures = await api.storage.session.get(null);
  await api.storage.session.remove(
    Object.keys(captures).filter(
      (k) => !k.startsWith("live:") && Date.now() - captures[k].at > 600000,
    ),
  );
  await api.storage.session.set({
    [key]: {
      ...result,
      url,
      tabId: tab.id,
      origin: allowed ? new URL(tab.url).origin : "",
      portalKey: allowed ? portalFor(tab.url)?.key || "" : "",
      unsafe: allowed && !url,
      at: Date.now(),
    },
  });
  await api.tabs.create({ url: view + "#" + key });
});
api.notifications.onClicked.addListener(() => api.tabs.create({ url: view }));
api.permissions.onRemoved.addListener(() => revoke().catch(() => {}));
api.runtime.onInstalled.addListener(initialize);
api.runtime.onStartup.addListener(initialize);
api.alarms.onAlarm.addListener((a) => {
  if (a.name === "tracker") tick();
});

async function authorized(url) {
  return (
    !!safeURL(url) && api.permissions.contains({ origins: [pattern(url)] })
  );
}
// Distinct table layouts share one visit. Each manuscript uses only its chosen columns.
async function readGroups(tabId, groups, url) {
  const results = await Promise.all(
    [...groups].map(async ([schema, ids]) => {
      const read = await readTab(tabId, JSON.parse(schema), url);
      return {
        ...read,
        rows: read.rows.filter((r) => ids.has(formatID(r.id))),
      };
    }),
  );
  for (const reason of ["login", "permission", "loading", "overflow"])
    if (results.some((r) => r.problem === reason))
      return { problem: reason, rows: [] };
  const rows = results.flatMap((r) => r.rows);
  return {
    rows,
    problem: results.every((r) => r.problem === "layout") ? "layout" : "",
  };
}
async function backgroundPage(url, records) {
  const ids = records.map((p) => p.id);
  const groups = new Map();
  for (const p of records) {
    const schema = JSON.stringify(p.columns || []);
    if (!groups.has(schema)) groups.set(schema, new Set());
    groups.get(schema).add(formatID(p.id));
  }
  if (!(await authorized(url))) return { problem: "permission" };
  if (globalThis.navigator?.onLine === false) return { problem: "offline" };
  let tab,
    focus = false;
  const onActive = (a) => {
    if (a.tabId === tab?.id) focus = true;
  };
  try {
    tab = await api.tabs.create({ url, active: false });
    api.tabs.onActivated.addListener(onActive);
    let last = [],
      ticket = null,
      returned = false;
    for (let attempt = 0; attempt < 13; attempt++) {
      await sleep(1100);
      const current = await api.tabs.get(tab.id);
      if (current.active || focus) {
        focus = true;
        return { problem: "openTab" };
      }
      if (current.status !== "complete") {
        last = [];
        continue;
      }
      const reason = pageProblem(current.url, url);
      const data = reason
        ? { problem: reason, rows: [] }
        : await readGroups(tab.id, groups, url);
      if (data.problem === "login" || data.problem === "redirect") {
        if (!ticket) {
          ticket = await attemptLogin(
            tab.id,
            current.url,
            url,
            () => focus,
          ).catch(() => null);
          if (ticket) {
            last = [];
            continue;
          }
        } else if (
          !returned &&
          reason === "redirect" &&
          safeURL(current.url) &&
          new URL(current.url).origin === ticket.origin
        ) {
          // A successful sign-in can land at the portal home. Return to the
          // exact approved read-only list once; never follow an action link.
          const landing = await readTab(tab.id, [], current.url);
          const check = await api.tabs.get(tab.id);
          if (
            !focus &&
            !check.active &&
            check.url === current.url &&
            ["layout", ""].includes(landing.problem)
          ) {
            returned = true;
            await api.tabs.update(tab.id, { url });
            last = [];
            continue;
          }
        }
        return data;
      }
      if (data.problem === "overflow") return data;
      if (data.problem === "permission" && !(await authorized(url)))
        return data;
      if (data.problem === "permission") data.problem = "loading";
      const after = await api.tabs.get(tab.id);
      if (after.active || focus) {
        focus = true;
        return { problem: "openTab" };
      }
      if (after.status !== "complete" || pageProblem(after.url, url)) {
        last = [];
        continue;
      }
      const answers = ids.map((id) => readingSignature(data.rows, id));
      const stable = ids.filter((_, i) => answers[i] && last[i] === answers[i]);
      if (!data.problem && stable.length === ids.length) {
        if (
          ticket &&
          ids.every((id) => stage(matching(data.rows, id), url) !== "other")
        )
          await confirmLogin(ticket);
        return data;
      }
      if (attempt === 12)
        return data.problem
          ? data
          : {
              rows: data.rows.filter((row) =>
                stable.some((id) => formatID(id) === formatID(row.id)),
              ),
            };
      last = answers;
    }
    return { problem: "timeout" };
  } catch {
    return { problem: "timeout" };
  } finally {
    if (tab) {
      try {
        const fresh = await api.tabs.get(tab.id);
        if (!focus && !fresh.active) await api.tabs.remove(tab.id);
      } catch {}
    }
    api.tabs.onActivated.removeListener(onActive);
  }
}
async function poll(url, key = null, force = false) {
  if (!url || running.has(url)) return "busy";
  running.add(url);
  try {
    const snapshot = (await state()).papers.filter(
      (p) =>
        p.url === url &&
        (key ? p.key === key : p.auto && (force || p.next <= Date.now())),
    );
    if (!snapshot.length) return "none";
    const start = Date.now();
    const data = await backgroundPage(url, snapshot);
    const events = await mutate((s) => {
      const events = [];
      for (const prior of snapshot) {
        const p = s.papers.find((t) => t.key === prior.key);
        if (
          !p ||
          p.url !== url ||
          p.version !== prior.version ||
          p.checked > start ||
          (!key && !p.auto)
        )
          continue;
        const now = Date.now();
        events.push(applyCheck(p, data, now));
      }
      return events;
    });
    if (events.includes("changed")) await alertUser("changed");
    if (events.includes("paused")) await alertUser("paused");
    return events.includes("paused")
      ? "paused"
      : events.includes("changed")
        ? "changed"
        : events.includes("retry")
          ? "retry"
          : events.length
            ? "same"
            : "none";
  } finally {
    running.delete(url);
  }
}
// Avoid simultaneous requests for several journals sharing the same platform.
let checking = false;
async function batch(due, force = false) {
  if (checking) return "busy";
  if (!due.length) return "none";
  checking = true;
  try {
    const origins = new Map();
    for (const url of due) {
      const host = pattern(url);
      if (!origins.has(host)) origins.set(host, []);
      origins.get(host).push(url);
    }
    const queue = [...origins.values()];
    const results = [];
    async function run() {
      while (queue.length) {
        const urls = queue.shift();
        for (const url of urls) {
          try {
            results.push(await poll(url, null, force));
          } catch {
            results.push("error");
          }
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(2, queue.length) }, run));
    return (
      ["error", "paused", "retry", "busy", "changed", "same"].find((x) =>
        results.includes(x),
      ) || "none"
    );
  } finally {
    checking = false;
  }
}
// Session-only, document-bound observation. It never navigates or reloads a tab.
const liveKey = (key) => "live:" + key;
async function readBound(binding) {
  try {
    const { tabId, documentId, entry, origin } = binding;
    const rules = {
      ...portalFor(contextURL(binding) || origin)?.rules,
      bound: entry,
      origin,
    };
    const frames = await api.scripting.executeScript({
      target: { tabId, documentIds: [documentId] },
      func: readPage,
      args: [[], rules],
    });
    const f = frames.find(
      (r) => r.frameId === 0 && r.documentId === documentId,
    );
    return f?.result || { problem: "liveEnded", rows: [] };
  } catch {
    return { problem: "liveEnded", rows: [] };
  }
}
let watching = false;
async function observe() {
  if (watching) return;
  watching = true;
  try {
    const papers = (await state()).papers;
    const bindings = await api.storage.session.get(
      papers.map((p) => liveKey(p.key)),
    );
    const groups = new Map();
    for (const p of papers) {
      const b = bindings[liveKey(p.key)];
      if (!b || p.auto || p.id !== b.id) continue;
      const k = b.documentId + "~" + b.entry;
      if (!groups.has(k)) groups.set(k, { b, papers: [] });
      groups.get(k).papers.push(p);
    }
    if (!groups.size) return;
    const checks = await Promise.all(
      [...groups.values()].map(async (group) => {
        const { b, papers } = group;
        const first = await readBound(b);
        if (first.problem) return { papers, read: first };
        await sleep(1100);
        const read = await readBound(b);
        if (!read.problem)
          read.rows = read.rows.filter(
            (row) =>
              readingSignature(first.rows, row.id) ===
              readingSignature(read.rows, row.id),
          );
        return { papers, read };
      }),
    );
    const events = await mutate(async (s) => {
      const actions = [];
      for (const group of checks)
        for (const previous of group.papers) {
          const p = s.papers.find((t) => t.key === previous.key);
          if (!p || p.version !== previous.version || p.auto) continue;
          const check = group.read;
          if (check.problem === "loading") continue;
          const action = applyCheck(p, check, Date.now());
          actions.push(action);
          if (
            action === "paused" ||
            finished(stage(p.history.at(-1).text, contextURL(p)))
          )
            await api.storage.session.remove(liveKey(p.key));
        }
      return actions;
    });
    for (const event of ["changed", "paused"])
      if (events.includes(event)) await alertUser(event);
  } finally {
    watching = false;
  }
}
async function tick() {
  let deadline = false;
  const due = await mutate((s) => {
    for (const p of s.papers) {
      const key = dueNotice(p);
      if (key) {
        p.reminded = key;
        p.deadlineAlert = true;
        deadline = true;
      }
    }
    return [
      ...new Set(
        s.papers
          .filter((p) => p.auto && p.next <= Date.now())
          .sort((a, b) => a.next - b.next)
          .map((p) => p.url),
      ),
    ];
  });
  await notify(null, (await state()).lang).catch(() => {});
  if (deadline) await alertUser("due");
  // Limit simultaneous background visits and coalesce papers on the same page.
  await Promise.allSettled([observe(), batch(due.slice(0, 6))]);
}
async function save(input) {
  const url = safeURL(input.url);
  if (input.counts && !counts(input.counts)) return "countsError";
  const columns = columnPair(input.idHeader, input.statusHeader);
  if (!columns) return "headersError";
  if (input.url && !url) return "unsafe";
  if (input.auto && (!url || !(await authorized(url)))) return "permission";
  const id = cleanID(input.id),
    journal = normalize(input.journal).slice(0, 110),
    title = normalize(input.title).slice(0, 160);
  if (
    !id ||
    !journal ||
    !candidate(input.status) ||
    !validDate(input.submitted) ||
    input.submitted > dateKey() ||
    (input.due && (!validDate(input.due) || input.due < input.submitted))
  )
    return "invalid";
  if (
    !validReviewDates(input.submitted, input.externalStart, input.externalEnd)
  )
    return "invalidReviewDates";
  let live = null;
  if (input.live) {
    const b = input.live;
    if (
      !input.fromPage ||
      input.auto ||
      columns.length ||
      !Number.isInteger(b.tabId) ||
      !b.documentId ||
      !b.entry ||
      (!safeURL(b.origin) &&
        b.origin !== "https://track.authorhub.elsevier.com") ||
      Date.now() - b.at > 600000 ||
      formatID(b.id) !== formatID(id) ||
      finished(stage(input.status, contextURL(b) || b.origin)) ||
      (url && new URL(url).origin !== b.origin)
    )
      return "liveEnded";
    live = {
      tabId: b.tabId,
      documentId: b.documentId,
      entry: b.entry,
      origin: b.origin,
      portalKey: portalFor(contextURL(b) || b.origin)?.key || "",
      id,
    };
    const observed = await readBound(live);
    if (
      observed.problem ||
      matching(observed.rows, id) !== normalize(input.status)
    )
      return "liveEnded";
  }
  const result = await mutate(async (s) => {
    let p = s.papers.find((t) => t.key === input.key);
    if (input.key && !p) return "missing";
    if (p && p.version !== input.version) return "stale";
    if (
      s.papers.some(
        (t) =>
          t !== p &&
          (formatID(t.id) === formatID(id) ||
            t.history.some(
              (e) => e.previousID && formatID(e.previousID) === formatID(id),
            )) &&
          ((url && t.url === url) ||
            t.journal.toLowerCase() === journal.toLowerCase()),
      )
    )
      return "duplicate";
    const origin = input.fromPage && input.sourceOrigin;
    if (
      p &&
      !input.confirmDecision &&
      decisionConflict(p, input.status, url || origin || contextURL(p))
    )
      return "conflictPrompt";
    if (
      input.counts &&
      !reviewStages.has(
        stage(input.status, url || origin || contextURL(p || {})),
      )
    )
      return "countsError";
    if (!p) {
      p = { key: crypto.randomUUID(), history: [], version: 0 };
      s.papers.unshift(p);
    } else if (p.id !== id || p.journal !== journal) return "invalid";

    const previousOrigin = p.url ? pattern(p.url) : "";
    const now = Date.now(),
      interval = [2, 6, 12, 24].includes(input.interval) ? input.interval : 6;
    if (input.fromPage && !url && input.sourceOrigin)
      p.portalKey = portalFor(input.sourceOrigin)?.key || "";
    if (live) p.portalKey = live.portalKey;
    else if (url) p.portalKey = portalFor(url)?.key || "";
    const previous = p.history.at(-1)?.text;
    const changed = previous !== normalize(input.status);
    const staleDate =
      previous &&
      !input.noticeDue &&
      !sameRound(previous, input.status, url || contextURL(p)) &&
      input.due === p.due;
    const due =
      staleDate || finished(stage(input.status, url || contextURL(p)))
        ? ""
        : input.due || "";
    p.url = url;
    if (changed || input.fromPage || input.fromNotice || input.counts)
      pairUpdate(
        p,
        input.status,
        now,
        input.fromNotice
          ? "notice"
          : input.fromPage && stage(input.status, contextURL(p)) !== "other"
            ? "page"
            : "manual",
      );
    if (input.counts) {
      addCounts(
        p,
        input.counts,
        input.fromPage && input.pageCounts ? "page" : "manual",
        now,
      );
    }
    if (!due || p.due !== due) {
      p.reminded = "";
      p.deadlineAlert = false;
    }
    const auto =
      !!input.auto && !finished(stage(input.status, url || contextURL(p)));
    Object.assign(p, {
      id,
      journal,
      title,
      columns,
      url,
      interval,
      auto,
      submitted: input.submitted,
      externalStart: input.externalStart || "",
      externalEnd: input.externalEnd || "",
      due,
      problem: "",
      retries: 0,
      next: now + interval * 3600000,
      version: p.version + 1,
    });
    if (!finished(stage(input.status, contextURL(p)))) delete p.archived;
    if (live) await api.storage.session.set({ [liveKey(p.key)]: live });
    else if (
      auto ||
      finished(stage(input.status, url || contextURL(p))) ||
      input.stopLive ||
      columns.length ||
      previousOrigin !== (url ? pattern(url) : "")
    )
      await api.storage.session.remove(liveKey(p.key));
    if (
      previousOrigin &&
      !s.papers.some(
        (other) => other.url && pattern(other.url) === previousOrigin,
      )
    )
      return { remove: previousOrigin };
    return "saved";
  });
  if (input.key && (result === "saved" || result?.remove))
    await pruneLogins((await state()).papers);
  if (result?.remove) {
    await api.permissions.remove({ origins: [result.remove] }).catch(() => {});
    return "saved";
  }
  return result;
}
async function route(m) {
  if (m.op === "connections") return configure(m, await state());
  if (m.op === "intake")
    return mutate((s) => {
      const additions = newPapers(s.papers, m.records);
      if (s.mask || !additions) return "stale";
      s.papers.unshift(...additions);
      return "saved";
    });
  if (m.op === "restore")
    return mutate((s) => {
      if (s.mask) return "stale";
      const { additions } = planRestore(s.papers, m.records);
      if (!additions.length || additions.length !== m.records.length)
        return "stale";
      s.papers.unshift(...additions);
      return "restored";
    });
  if (m.op === "mask")
    return mutate((s) => {
      s.mask = !!m.mask;
    });
  if (m.op === "display")
    return mutate((s) => {
      if (["system", "light", "dark"].includes(m.theme)) s.theme = m.theme;
      if (["priority", "recent", "journal"].includes(m.layout))
        s.layout = m.layout;
      if ([14, 30, 60, 90].includes(m.threshold)) s.threshold = m.threshold;
    });
  if (m.op === "archive")
    return mutate((s) => {
      const p = s.papers.find((p) => p.key === m.key);
      if (
        !p ||
        p.version !== m.version ||
        !finished(stage(p.history.at(-1).text, contextURL(p)))
      )
        return "stale";
      p.archived = !!m.value;
      p.auto = p.deadlineAlert = p.unread = false;
      p.problem = "";
      p.version++;
      return "saved";
    });
  if (m.op === "lang")
    return mutate((s) => {
      s.lang = m.lang === "zh" ? "zh" : "en";
    });
  if (m.op === "test") return (await alertUser("test")) ? "testSent" : "denied";
  if (m.op === "save") return save(m.data);
  if (m.op === "round")
    return mutate(async (s) => {
      const p = s.papers.find((t) => t.key === m.key);
      if (!p || p.version !== m.version) return "stale";
      if (
        s.papers.some(
          (t) =>
            t !== p &&
            (formatID(t.id) === formatID(m.id) ||
              t.history.some(
                (e) =>
                  e.previousID && formatID(e.previousID) === formatID(m.id),
              )) &&
            (t.journal.toLowerCase() === p.journal.toLowerCase() ||
              (p.url && p.url === t.url)),
        )
      )
        return "duplicate";
      if (!newRound(p, m.id, Date.now())) return "roundInvalid";
      await api.storage.session.remove(liveKey(p.key));
      return "roundSaved";
    });
  if (m.op === "batch") {
    const papers = (await state()).papers;
    const urls = [
      ...new Set(
        papers.filter((p) => p.auto && safeURL(p.url)).map((p) => p.url),
      ),
    ];
    return batch(urls, true);
  }
  if (m.op === "check") {
    const p = (await state()).papers.find((t) => t.key === m.key);
    if (!p || p.archived || !(await authorized(p.url))) return "permission";
    return poll(p.url, p.key);
  }
  if (m.op === "remove" || m.op === "read" || m.op === "pause") {
    const origin = await mutate(async (s) => {
      const p = s.papers.find((t) => t.key === m.key);
      if (!p) return;
      if (m.op !== "read") await api.storage.session.remove(liveKey(p.key));
      if (m.op === "remove") {
        s.papers = s.papers.filter((t) => t !== p);
        if (
          p.url &&
          !s.papers.some((t) => t.url && pattern(t.url) === pattern(p.url))
        )
          return pattern(p.url);
      } else if (m.op === "pause") {
        p.auto = false;
        p.version++;
      } else {
        p.unread = false;
        p.deadlineAlert = false;
      }
    });
    if (m.op === "remove") await pruneLogins((await state()).papers);
    if (origin)
      await api.permissions.remove({ origins: [origin] }).catch(() => {});
    return "saved";
  }
}
api.runtime.onMessage.addListener((m, sender, respond) => {
  if (sender.id !== api.runtime.id || sender.url?.split("#")[0] !== view)
    return;
  route(m)
    .then((r) => respond(r || "saved"))
    .catch(() => respond("error"));
  return true;
});
