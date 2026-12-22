export const labels = {
  submitted: ["已提交", "Submitted"],
  screening: ["技术审查", "Technical check"],
  editor: ["编辑处理", "With editor"],
  invited: ["邀请审稿人", "Inviting reviewers"],
  review: ["审稿中", "Under review"],
  complete: ["审稿意见已齐", "Reviews complete"],
  decision: ["等待决定", "Decision pending"],
  minor: ["小修", "Minor revision"],
  major: ["大修", "Major revision"],
  revise: ["需要修改", "Revision requested"],
  resubmitted: ["修回已提交", "Revision submitted"],
  proof: ["校样 / 制作", "Production"],
  accepted: ["已接收", "Accepted"],
  rejected: ["已拒稿", "Rejected"],
  closed: ["已结束", "Closed"],
  other: ["待核对", "Verify status"],
};
const patterns = [
  [
    "resubmitted",
    /revision (?:has been )?(?:received|submitted|sent)|revised (?:paper|manuscript) (?:received|submitted)|resubmitted|修回已提交|已修回|已提交修订稿/i,
  ],
  ["minor", /\bminor (?:revision|changes?|modifications?)|小修/i],
  ["major", /\bmajor (?:revision|changes?|modifications?)|大修/i],
  [
    "revise",
    /revise and resubmit|pending (?:minor |major )?revision|revision (?:requested|required|due)|awaiting (?:author )?revision|revisions? (?:needed|invited)|returned to author|sent back to author|author revision|退修|返修|退回作者|修改后重投|需要修改/i,
  ],
  [
    "complete",
    /^(?:(?:all |required |all required |peer )?reviews? (?:are )?completed?|(?:all |required |all required )reviews? received|(?:all )?review reports received)$|评审完成|审稿意见已齐|外审结束|审稿完成/i,
  ],
  [
    "decision",
    /decision (?:in process|pending|started|in progress)|awaiting decision approval|awaiting (?:ae|associate editor) recommendation|pending (?:a )?recommendation|awaiting (?:final |editor |ae |eic |editorial )?decision|pending (?:editor |editorial |final )?decision|等待决定|等待决策|终审中|决定中/i,
  ],
  [
    "invited",
    /awaiting reviewer invitation response|reviewers? invited|reviewer (?:selection|invitation|assignment)|inviting reviewers|awaiting reviewer (?:selection|assignment|invitation)|邀请审稿|遴选审稿/i,
  ],
  [
    "review",
    /under (?:external |peer )?review|in (?:peer )?review|peer review|review ongoing|awaiting reviewer (?:scores|reports)|reviewers? (?:assigned|agreed)|out for review|送外审|外审中|审稿中|同行评审|送审中/i,
  ],
  [
    "editor",
    /with (?:the )?(?:handling |associate )?editor|editor (?:assigned|invited|assignment|screening|handling)|editorial assessment|editorial review|pending editor assignment|(?:awaiting|pending) (?:section |associate |handling )?(?:ae|me|eic|editor|ed) (?:assignment|selection)|under (?:editorial|editor) (?:consideration|assessment|review)|manuscript under consideration|编辑处理|编辑初审|编辑分配|等待分配编辑|待分配编辑|已分配编辑/i,
  ],
  [
    "screening",
    /technical (?:check|screening)|awaiting (?:admin|administrative) checklist|pre-?check|quality check|initial (?:assessment|check|quality)|admin(?:istrative)? (?:check|processing)|pending (?:initial |technical )?check|技术审查|形式审查|初审中|初检/i,
  ],
  [
    "submitted",
    /^(?:new )?(?:submission|submitted|manuscript (?:submitted|received)|submission received|paper submitted)(?: to (?:the )?journal)?$|已投稿|已提交|投稿成功/i,
  ],
  [
    "proof",
    /^(?:proofs?|in production|author proof|proof correction|production|copyediting|sent to production)$|校样|排版中|校对中/i,
  ],
  [
    "accepted",
    /^(?:accepted(?: for publication)?|accept|manuscript accepted|article accepted|已接收|已接受|已录用|录用|接收)$/i,
  ],
  [
    "rejected",
    /^(?:reject(?:ed)?|desk reject(?:ed)?|declined|manuscript rejected|拒稿|已拒稿|退稿|不予录用)$/i,
  ],
  ["closed", /^(?:withdrawn|published|closed|archived|已结束|已撤稿|已发表)$/i],
];
export function normalize(s) {
  return String(s || "")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim();
}
export function stage(s) {
  s = normalize(s);
  if (
    /\d+\s*(?:of|\/|reviews?\b)|\b(?:minor\b.+\bmajor|major\b.+\bminor)|(?:小修.*大修|大修.*小修)/i.test(
      s,
    )
  )
    return "other";
  if (
    /\b(?:not|if|unless|no longer|declined to|pending acceptance|incomplete|cancelled|canceled|cancel|no reviews?)\b|未接收|尚未|未录用|未完成|未通过|未提交|未送审|未分配|未邀请|未修回|非小修|非大修|取消|不予接收|已撤回|[→⟶]|->/i.test(
      s,
    )
  )
    return "other";
  return patterns.find(([, re]) => re.test(s))?.[0] || "other";
}
export const finished = (k) => ["accepted", "rejected", "closed"].includes(k);
export const revision = (k) => ["minor", "major", "revise"].includes(k);
export function dateKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export const days = (a, b) =>
  Math.round(
    (Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 86400000,
  );
export function validDate(s) {
  if (!/^\d{4}-\d\d-\d\d$/.test(s)) return false;
  const d = new Date(s + "T12:00:00");
  return Number.isFinite(+d) && dateKey(d) === s;
}
export function safeURL(s) {
  if (typeof s !== "string" || s.length > 500) return "";
  try {
    const u = new URL(s);
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.port ||
      !u.hostname.includes(".") ||
      u.hostname.endsWith(".") ||
      u.hostname.endsWith(".local") ||
      /^[\d.]+$/.test(u.hostname)
    )
      return "";
    const path = decodeURIComponent(u.pathname + u.hash);
    if (
      /(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[a-f0-9]{24})/i.test(
        path,
      )
    )
      return "";
    if (
      /(?:%|password|token|ticket|credential|apikey|privatekey|login|logout|sign-?in|sign-?out|authcallback|oauth|session|saml|\/(?:sso|auth|decision|remove|send|resubmit|transfer|action|reset|activate)\b|delete|withdraw|approve|confirm|unsubmit|payment|editmanuscript|\/submit\b|\/save\b|\/accept\b|\/reject\b|\/decline\b|[?=&;@\\]|[a-z0-9_-]{40})/i.test(
        path,
      )
    )
      return "";
    for (const [key, v] of u.searchParams) {
      if (
        !/^(?:page|tab|view|journal|folder|lang|status|role|section|dashboard)$/i.test(
          key,
        ) ||
        !/^[\w-]{1,30}$/.test(v) ||
        /delete|logout|withdraw|submit$|approve|confirm|accept$|reject$|signout/i.test(
          v,
        )
      )
        return "";
    }
    return u.href;
  } catch {
    return "";
  }
}
export const pattern = (url) => new URL(url).origin + "/*";
export const formatID = (s) => normalize(s).toUpperCase();
export function cleanID(s) {
  const v = normalize(s);
  return /^[\w][\w.:/-]{1,79}$/.test(v) && !v.includes("://") ? v : "";
}
export const sameRound = (a, b) =>
  stage(a) === stage(b) || (revision(stage(a)) && revision(stage(b)));
export function pairUpdate(p, raw, now, by = "page") {
  const text = normalize(raw);
  if (!candidate(text)) return "unknown";
  const k = stage(text);
  if (k === "other" && by === "page") return "unknown";
  const prev = p.history.at(-1);
  if (prev && normalize(prev.text).toLowerCase() === text.toLowerCase()) {
    p.checked = now;
    p.problem = "";
    return "same";
  }

  // A date belongs to its revision round. An obsolete date must not send a new reminder.
  if (prev && !sameRound(prev.text, text)) {
    p.due = "";
    p.reminded = "";
  }
  p.history.push({ text, at: now, by });
  p.history = p.history.slice(-150);
  if (prev) p.unread = true;
  p.checked = now;
  p.problem = "";
  return prev ? "changed" : "new";
}
export function dueNotice(p, today = dateKey()) {
  if (!p.due || finished(stage(p.history.at(-1).text))) return "";
  const delta = days(p.due, today);
  if (delta > 7) return "";
  const threshold = delta < 0 ? -1 : delta <= 1 ? delta : delta <= 3 ? 3 : 7;
  const key = p.due + "@" + threshold;
  return p.reminded === key ? "" : key;
}
export function matching(rows, id) {
  const unique = new Map();
  for (const r of rows)
    if (formatID(r.id) === formatID(id)) {
      const raw = normalize(r.status);
      unique.set(raw.toLowerCase(), raw);
    }
  return unique.size === 1 ? [...unique.values()][0] : null;
}
export function siteName(url) {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
  const providers = [
    ["manuscriptcentral.com", "ScholarOne"],
    ["scholarone.com", "ScholarOne"],
    ["editorialmanager.com", "Editorial Manager"],
    ["mdpi.com", "MDPI · SuSy"],
    ["springernature.com", "Springer Nature"],
    ["springer.com", "Springer Nature"],
    ["nature.com", "Nature Portfolio"],
    ["wiley.com", "Wiley"],
    ["ieee.org", "IEEE"],
    ["elsevier.com", "Elsevier"],
    ["acs.org", "ACS"],
    ["tandfonline.com", "Taylor & Francis"],
    ["tandf.co.uk", "Taylor & Francis"],
    ["frontiersin.org", "Frontiers"],
    ["sciopen.com", "SciOpen"],
    ["sciencemag.org", "Science"],
    ["science.org", "Science"],
    ["iop.org", "IOP"],
    ["aps.org", "APS"],
    ["aip.org", "AIP"],
  ];
  return (
    providers.find(
      ([domain]) => host === domain || host.endsWith("." + domain),
    )?.[1] || host
  );
}
export function pageProblem(url, requested) {
  if (
    !url ||
    /\/(?:login|logout|auth|signin|sign-in|captcha|sso)(?:[./?#]|$)/i.test(url)
  )
    return "login";
  if (!safeURL(url) || safeURL(url) !== safeURL(requested)) return "redirect";
  return "";
}
export function columnPair(first, second) {
  const a = normalize(first)
    .replace(/[:*▲▼↑↓↕]+$/, "")
    .trim();
  const b = normalize(second)
    .replace(/[:*▲▼↑↓↕]+$/, "")
    .trim();
  if (!a && !b) return [];
  if (
    !a ||
    !b ||
    a.toLowerCase() === b.toLowerCase() ||
    [a, b].some((s) => s.length > 48 || !candidate(s))
  )
    return null;
  return [a, b];
}
export function candidate(raw) {
  const s = normalize(raw);
  return (
    s.length > 0 &&
    s.length <= 110 &&
    !/[@<>{}]|https?:|[\u0000-\u001f]/i.test(s)
  );
}
export function updateFromRead(p, read, now) {
  const value = matching(read.rows || [], p.id);
  const reason =
    read.problem ||
    (!value
      ? "missing"
      : !candidate(value) || stage(value) === "other"
        ? "unknown"
        : "");
  if (reason) {
    p.problem = reason;
    p.auto = false;
    return "paused";
  }
  return pairUpdate(p, value, now);
}
