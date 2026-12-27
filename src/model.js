import { portalFor, contextURL } from "./portals.js";
import { addCounts, readCounts, reviewStages } from "./reviews.js";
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
export function stage(s, url = "") {
  s = normalize(s);
  const platform = portalFor(url)?.key;
  if (platform === "ojs") {
    if (/^(?:review|评审|审稿)$/i.test(s)) return "review";
    if (/^(copyediting|production|编校|制作)$/i.test(s)) return "proof";
    if (/^(submission|投稿)$/i.test(s)) return "submitted";
  }
  if (
    [
      "papercept",
      "ifac",
      "edas",
      "tcct",
      "hotcrp",
      "openconf",
      "conftool",
      "oxford",
      "softconf",
      "epapers",
      "exordo",
      "fourwaves",
      "morressier",
      "coms",
      "confcomm",
    ].includes(platform)
  ) {
    if (
      /^(?:in evaluation|being reviewed|in reviewing|评审中|正在评审)$/i.test(s)
    )
      return "review";
    if (
      /^(?:awaiting notification|awaiting final decision|待公布结果)$/i.test(s)
    )
      return "decision";
    if (
      /^(?:accepted for (?:oral|poster)(?: presentation)?|accept \((?:poster|oral)\)|口头报告录用|墙报录用)$/i.test(
        s,
      )
    )
      return "accepted";
    if (/^(?:not accepted|not selected|未录用)$/i.test(s)) return "rejected";
  }
  if (platform === "frontiers") {
    if (/^initial validation$/i.test(s)) return "screening";
    if (/^editorial assignment$/i.test(s)) return "editor";
    if (/^(?:independent|interactive) review$/i.test(s)) return "review";
    if (/^review finalized$/i.test(s)) return "complete";
  }
  if (/^(?:编辑部初审|初审|初审阶段|收稿审查|形式审查中)$/.test(s))
    return "screening";
  if (/^(?:送外审中|专家外审|外审阶段|专家审稿中|同行评议中|复审中)$/.test(s))
    return "review";
  if (/^(?:待作者修回|退修待修改|退修待修回|待修回|修改后复审)$/.test(s))
    return "revise";
  if (/^(?:终审|等待终审|待定稿会|编委会审定中)$/.test(s)) return "decision";
  if (
    /^(?:draft|incomplete|submission incomplete|incomplete submission|awaiting author approval|submission waiting for author's approval|unsubmitted|尚未投稿|未投稿|待提交|草稿|未确认投稿)$/i.test(
      s,
    )
  )
    return "other";
  if (["arxiv", "biorxiv", "square", "preprints", "osf"].includes(platform)) {
    if (/^(posted|announced|publicly available)$/i.test(s)) return "closed";
    if (
      /^(pending moderation|in moderation|screening|under screening|in screening)$/i.test(
        s,
      )
    )
      return "screening";
    // Moderation approval is not an editorial decision.
    if (/^(accepted|approved|rejected|declined|on hold|pending)$/i.test(s))
      return "other";
  }
  if (platform === "sciencesconf") {
    if (/^en relecture$/i.test(s)) return "review";
    if (/^déposé[e]?$/i.test(s)) return "submitted";
    if (/^accepté[e]?$/i.test(s)) return "accepted";
    if (/^refusé[e]?$/i.test(s)) return "rejected";
  }
  if (platform === "em" || platform === "emsubmit") {
    if (/^completed\s*[-–]\s*accept(?:ed)?$/i.test(s)) return "accepted";
    if (/^completed\s*[-–]\s*reject(?:ed)?$/i.test(s)) return "rejected";
    if (/^submission transferred$/i.test(s)) return "closed";
    if (/^revision submitted to journal$/i.test(s)) return "resubmitted";
  }
  if (
    platform === "mdpi" &&
    /^pending (?:assistant editor|academic editor|editor) assignment$/i.test(s)
  )
    return "editor";
  if (platform === "mdpi" && /^pending author revision$/i.test(s))
    return "revise";
  if (["ieee", "wiley", "acs", "scholarone"].includes(platform)) {
    if (
      /^(?:awaiting admin processing|under initial checks|screening in progress|in screening|initial screening|in submission checks)$/i.test(
        s,
      )
    )
      return "screening";
    if (
      /^(?:awaiting (?:handling editor|associate editor|editor-in-chief) selection|assigned to editor|awaiting editor evaluation)$/i.test(
        s,
      )
    )
      return "editor";
    if (
      /^(?:awaiting reviewer responses|awaiting reviewer invitations?|selecting reviewers)$/i.test(
        s,
      )
    )
      return "invited";
    if (/^(?:awaiting recommendation|awaiting (?:de|se|ge) decision)$/i.test(s))
      return "decision";
  }
  if (platform === "springer") {
    if (
      /^(?:submission is being checked|technical check in progress|initial submission checks in progress)$/i.test(
        s,
      )
    )
      return "screening";
    if (
      /^(?:editor selected|editor assignment|editor assigned to your submission)$/i.test(
        s,
      )
    )
      return "editor";
    if (/^(?:reviewers? contacted|reviewer invitations? sent)$/i.test(s))
      return "invited";
    if (/^(?:reviewers? accepted|reviewers? agreed to review)$/i.test(s))
      return "review";
  }
  // Some portals assign a very different meaning to "pending review".
  if (/^pending review$/i.test(s))
    return siteName(url) === "MDPI · SuSy" ? "screening" : "other";
  if (
    /^(?:submission passed technical check|editor appointed|editor assignment pending|editor evaluating revision|awaiting editor assignment|待分配|编辑处理中)$/i.test(
      s,
    )
  )
    return "editor";
  if (
    /^(?:submission in progress|reviewer accepted|decision sent|reviews? received|review received|review completed|one review received|待审|已收到审稿意见)$/i.test(
      s,
    )
  )
    return "other";
  if (
    /^(?:revision being processed|revised manuscript (?:was |has been )?submitted|修訂稿已提交|已提交修訂稿|revised version submitted|revision under consideration|修订稿已提交|已提交修回稿)$/i.test(
      s,
    )
  )
    return "resubmitted";
  if (
    /^(?:submission checks|initial submission checks|administrative screening|in quality check|quality control|awaiting admin processing|formal check|技术检查中|形式审核)$/i.test(
      s,
    )
  )
    return "screening";
  if (
    /^(?:awaiting (?:reviewer|referee) invitation|reviewer invitations sent|reviewers? being invited|寻找审稿人|审稿人邀请中)$/i.test(
      s,
    )
  )
    return "invited";
  if (
    /^(?:reviewers? agreed|peer reviewers? assigned|awaiting referee reports|referees assigned|外审|审理中)$/i.test(
      s,
    )
  )
    return "review";
  if (
    /^(?:pending final decision|awaiting (?:a |editor-in-chief |deputy editor |senior editor )?decision|editor decision pending|under final assessment|等待编辑决定|待终审)$/i.test(
      s,
    )
  )
    return "decision";
  if (
    /^(?:revision requested by editor|revisions required|revisions requested|revise|修改后再审|退修中|待作者修改)$/i.test(
      s,
    )
  )
    return "revise";
  if (/^(?:pending (?:major or minor|minor or major) revisions?)$/i.test(s))
    return "revise";
  if (
    /^(?:pending english editing|pending conversion|proofreading|in proof|awaiting author proof|production in progress|typesetting|制作中)$/i.test(
      s,
    )
  )
    return "proof";
  if (
    /(?:\b(?:previous|former|outdated|previously|formerly|without|whether|before|after|awaiting confirmation|invited to submit)\b|未修订|尚无|暂未|已取消|审核未|等待送审|[;；]|\b(?:rejected|accepted|withdrawn)\b.*(?:revision|under review)|(?:revision|under review).*\b(?:accepted|rejected|withdrawn)\b)/i.test(
      s,
    )
  )
    return "other";
  if (
    /\d+\s*(?:of|\/|reviews?\b)|\b(?:minor\b.+\bmajor|major\b.+\bminor)|(?:小修.*大修|大修.*小修)/i.test(
      s,
    )
  )
    return "other";
  if (
    /\b(?:not|if|unless|no|never|isn[’']t|wasn[’']t|no longer|declined to|pending acceptance|incomplete|cancelled|canceled|cancel|no reviews?)\b|无需|無需|毋须|不需|不用|未要求|未接收|尚未|未录用|未完成|未通过|未提交|未送审|未分配|未邀请|未修回|非小修|非大修|取消|不予接收|已撤回|[→⟶]|->/i.test(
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
  if (typeof s !== "string" || !/^\d{4}-\d\d-\d\d$/.test(s)) return false;
  const d = new Date(s + "T12:00:00");
  return Number.isFinite(+d) && dateKey(d) === s;
}
export function validReviewDates(submitted, start, end, today = dateKey()) {
  if (!start && !end) return true;
  if (
    !validDate(submitted) ||
    !validDate(start) ||
    start < submitted ||
    start > today
  )
    return false;
  return !end || (validDate(end) && end >= start && end <= today);
}
export function safeURL(s) {
  if (typeof s !== "string" || s.length > 500 || /[\u0000-\u0020\\]/.test(s))
    return "";
  try {
    const u = new URL(s);
    if (
      u.protocol !== "https:" ||
      portalFor(u.href)?.key === "track" ||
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
    const seen = new Set();
    if (
      /(?:^|[\/#])(?:edit|cancel|submitrevision|upload|process|unsubscribe|revise|invite|respond|register|changepassword|payment|logout|signout|returntoauthor)(?:[\/.#_-]|$)/i.test(
        path,
      )
    )
      return "";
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
      if (seen.has(key.toLowerCase()) || /^[a-f0-9]{16,}$/i.test(v)) return "";
      seen.add(key.toLowerCase());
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
  return /^[\w][\w.:/-]{1,79}$/.test(v) &&
    !v.includes("://") &&
    !/^(?:unknown|pending|none|null|undefined|n\/a|not-assigned|tbd|draft|nan)$/i.test(
      v,
    )
    ? v
    : "";
}
export const sameRound = (a, b, url = "") =>
  stage(a, url) === stage(b, url) ||
  (revision(stage(a, url)) && revision(stage(b, url)));
export function pairUpdate(p, raw, now, by = "page", previousID = "") {
  const text = normalize(raw);
  if (!candidate(text)) return "unknown";
  const k = stage(text, contextURL(p));
  if (k === "other" && by === "page") return "unknown";
  const prev = p.history.at(-1);
  if (
    !previousID &&
    prev &&
    normalize(prev.text).toLowerCase() === text.toLowerCase()
  ) {
    p.checked = now;
    p.problem = "";
    return "same";
  }

  // A date belongs to its revision round. An obsolete date must not send a new reminder.
  if (prev && !sameRound(prev.text, text, contextURL(p))) {
    p.due = "";
    p.reminded = "";
  }
  p.history.push({
    text,
    at: now,
    by,
    ...(previousID ? { previousID, newID: p.id } : {}),
  });
  if (p.history.length > 150) p.historyTruncated = true;
  p.history = p.history.slice(-150);
  if (prev) p.unread = true;
  p.checked = now;
  p.problem = "";
  return prev ? "changed" : "new";
}
// Link two submission rounds only through the explicit confirmation form.
export function newRound(p, id, now) {
  const newID = cleanID(id);
  if (
    !newID ||
    !p?.history?.length ||
    formatID(p.id) === formatID(newID) ||
    finished(stage(p.history.at(-1).text, contextURL(p))) ||
    p.history.some(
      (e) => e.previousID && formatID(e.previousID) === formatID(newID),
    )
  )
    return false;
  const previous = p.id;
  p.id = newID;
  p.due = "";
  p.reminded = "";
  p.deadlineAlert = false;
  p.auto = false;
  p.retries = 0;
  p.attempt = 0;
  p.version++;
  pairUpdate(p, "Revision Submitted", now, "manual", previous);
  return true;
}
export function dueNotice(p, today = dateKey()) {
  if (
    !validDate(p?.due) ||
    !validDate(today) ||
    !Array.isArray(p.history) ||
    !p.history.at(-1)?.text ||
    finished(stage(p.history.at(-1).text, contextURL(p)))
  )
    return "";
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
  const known = portalFor(url);
  if (known) return known.name;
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
export function readingSignature(rows, id) {
  const status = matching(rows, id);
  return status
    ? JSON.stringify([status, readCounts(rows, formatID, id)])
    : null;
}
export function decisionConflict(p, value, url = contextURL(p)) {
  const prior = stage(p.history.at(-1).text, contextURL(p));
  const next = stage(value, url);
  return (
    (revision(prior) &&
      !revision(next) &&
      !["resubmitted", "proof", "accepted", "rejected", "closed"].includes(
        next,
      )) ||
    (finished(prior) && prior !== next)
  );
}
export function updateFromRead(p, read, now) {
  const value = matching(read.rows || [], p.id);
  const reason =
    read.problem ||
    (!value
      ? "missing"
      : !candidate(value) || stage(value, contextURL(p)) === "other"
        ? "unknown"
        : "");
  if (reason) {
    p.problem = reason;
    p.auto = false;
    return "paused";
  }
  const next = stage(value, contextURL(p));
  if (decisionConflict(p, value)) {
    p.problem = "verifyChange";
    p.auto = false;
    return "paused";
  }
  const result = pairUpdate(p, value, now);
  if (
    reviewStages.has(next) &&
    addCounts(p, readCounts(read.rows, formatID, p.id), "page", now)
  )
    return "changed";
  return result;
}

// A temporary transport problem must not erase a reading or keep retrying indefinitely.
export function applyCheck(p, read, now) {
  p.attempt = now;
  p.version++;
  const temporary = ["timeout", "offline", "loading"].includes(read.problem);
  if (p.auto && temporary && (p.retries || 0) < 2) {
    p.problem = read.problem;
    const delay = (p.retries || 0) === 0 ? 30 : 120;
    p.retries = (p.retries || 0) + 1;
    p.next = now + delay * 60000;
    return "retry";
  }
  p.retries = 0;
  const result = updateFromRead(p, read, now);
  p.next = now + p.interval * 3600000;
  if (finished(stage(p.history.at(-1).text, contextURL(p)))) p.auto = false;
  if (!p.due) p.deadlineAlert = false;
  return result;
}
