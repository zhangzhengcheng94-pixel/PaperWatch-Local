import { contextURL } from "./portals.js";
import {
  days,
  dateKey,
  stage,
  revision,
  validDate,
  validReviewDates,
  finished,
} from "./model.js";
const outcomes = new Set(["accepted", "rejected"]);
const decisions = new Set(["minor", "major", "revise", "accepted", "rejected"]);
const initial = new Set(["submitted", "screening", "editor", "invited"]);
const endsReview = new Set(["complete", "decision", ...decisions]);

export function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
}
// An event timestamp is an observation, never a publisher-supplied transition time.
export function measures(p) {
  const result = {
    initialDays: null,
    reviewDays: [],
    rounds: 0,
    decision: null,
  };
  if (!p?.history?.length) return result;
  const last = stage(p.history.at(-1).text, contextURL(p));
  if (outcomes.has(last)) result.decision = last;
  // Preserve an explicit acceptance through proofing and publication only.
  // A later withdrawal, correction or reopened review invalidates that inference.
  else if (
    last === "proof" ||
    /^(?:published|已发表)$/i.test(p.history.at(-1).text)
  ) {
    for (const row of p.history.slice().reverse()) {
      const k = stage(row.text, contextURL(p));
      if (k === "proof" || /^(?:published|已发表)$/i.test(row.text)) continue;
      if (k === "accepted") result.decision = "accepted";
      break;
    }
  }
  let previous = null,
    openReview = null,
    canMeasure = false,
    first = true,
    priorDate = "",
    inRound = false;
  for (const row of p.history) {
    const k = stage(row.text, contextURL(p));
    const date = Number.isFinite(row.at) ? dateKey(new Date(row.at)) : "";
    const usable =
      validDate(date) &&
      validDate(p.submitted) &&
      date >= p.submitted &&
      date >= priorDate;
    if (first) {
      canMeasure = usable && initial.has(k) && !p.historyTruncated;
      first = false;
    }
    if (!usable) {
      canMeasure = false;
      openReview = null;
    }
    if (canMeasure && !initial.has(k)) {
      if (k === "review" || decisions.has(k))
        result.initialDays = days(date, p.submitted);
      canMeasure = false;
    }
    // Never infer an interval from a paper first recorded mid-review.
    if (
      usable &&
      k === "review" &&
      previous !== "review" &&
      (initial.has(previous) ||
        ["resubmitted", "complete", "decision"].includes(previous))
    )
      openReview = date;
    if (k !== "review" && openReview) {
      if (usable && endsReview.has(k))
        result.reviewDays.push(days(date, openReview));
      openReview = null;
    }
    if (revision(k) && !inRound) {
      result.rounds++;
      inRound = true;
    }
    if (
      [
        "submitted",
        "resubmitted",
        "review",
        "editor",
        "screening",
        "complete",
        "decision",
        "invited",
      ].includes(k)
    )
      inRound = false;
    if (usable) priorDate = date;
    previous = usable ? k : null;
  }
  return result;
}
export function summary(papers) {
  const items = papers.map(measures);
  const verified = papers.filter(
    (p) =>
      p.externalStart &&
      validReviewDates(p.submitted, p.externalStart, p.externalEnd),
  );
  const sent = verified.map((p) => days(p.externalStart, p.submitted));
  const completed = verified
    .filter((p) => p.externalEnd)
    .map((p) => days(p.externalEnd, p.externalStart));
  const initial = items.map((i) => i.initialDays).filter(Number.isFinite);
  const reviews = items.flatMap((i) => i.reviewDays);
  const yes = items.filter((i) => i.decision === "accepted").length;
  const no = items.filter((i) => i.decision === "rejected").length;
  return {
    confirmedInitial: median(sent),
    sentN: sent.length,
    external: median(completed),
    externalN: completed.length,
    total: items.length,
    first: median(initial),
    initialN: initial.length,
    review: median(reviews),
    reviewN: reviews.length,
    rounds: items.reduce((s, i) => s + i.rounds, 0),
    reviseN: items.filter((i) => i.rounds > 0).length,
    yes,
    no,
    rate: yes + no ? Math.round((1000 * yes) / (yes + no)) / 10 : null,
    partial: papers.some((p) => p.historyTruncated || p.history.length >= 150),
  };
}
function code(p) {
  // Only a generated UUID can enter the iCalendar document.
  if (
    typeof p?.key !== "string" ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(p.key)
  )
    return null;
  return p.key.toLowerCase();
}
export const reference = (p) =>
  code(p) ? "PW-" + code(p).slice(0, 8).toUpperCase() : "";
export function eligible(papers, today = dateKey()) {
  return papers
    .filter(
      (p) =>
        code(p) &&
        Array.isArray(p.history) &&
        p.history.at(-1)?.text &&
        validDate(p.due) &&
        p.due >= today &&
        !finished(stage(p.history.at(-1).text, contextURL(p))),
    )
    .sort((a, b) => a.due.localeCompare(b.due) || a.key.localeCompare(b.key));
}
function fold(line) {
  const enc = new TextEncoder();
  const pieces = [];
  let text = "",
    size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 75) {
      pieces.push(text);
      text = " ";
      size = 1;
    }
    text += ch;
    size += n;
  }
  pieces.push(text);
  return pieces.join("\r\n");
}
export function calendar(papers, en = true, now = new Date()) {
  const events = eligible(papers, dateKey(now));
  if (!events.length) return "";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PaperWatch Local//Revision Dates 1.2//EN",
    "CALSCALE:GREGORIAN",
  ];
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");
  const seen = new Set();
  for (const p of events) {
    if (seen.has(code(p))) continue;
    seen.add(code(p));
    const title = (en ? "Revision due" : "返修截止") + " · " + reference(p);
    const dt = p.due.replaceAll("-", "");
    // One all-day event in local calendar time. DTEND is exclusive.
    const end =
      p.due === "9999-12-31"
        ? null
        : new Date(Date.parse(p.due + "T00:00:00Z") + 86400000)
            .toISOString()
            .slice(0, 10)
            .replaceAll("-", "");
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + code(p) + "@paperwatch.invalid",
      "DTSTAMP:" + stamp,
      "SEQUENCE:" +
        (Number.isInteger(p.version) && p.version >= 0 ? p.version : 0),
      "DTSTART;VALUE=DATE:" + dt,
      end ? "DTEND;VALUE=DATE:" + end : "DURATION:P1D",
      "CLASS:PRIVATE",
      "TRANSP:TRANSPARENT",
      "SUMMARY:" + title,
    );
    const remaining = days(p.due, dateKey(now));
    for (const n of [7, 3, 1, 0]) {
      if (remaining < n || (remaining === n && now.getHours() >= 9)) continue;
      // For an all-day event this is 09:00 local time, n days before the due day.
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "TRIGGER:" + (n ? "-PT" + (24 * n - 9) + "H" : "PT9H"),
        "DESCRIPTION:" + title,
        "END:VALARM",
      );
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

// Compare the open first observed review only with one completed first span
// per other paper in this journal. A gap, a truncated history, or a start in
// mid-review cannot serve as a reference observation.
export function reviewBenchmarks(papers, today = dateKey()) {
  const journals = new Map(),
    open = [];
  for (const p of papers) {
    if (p.historyTruncated || !p.history?.length || !validDate(p.submitted))
      continue;
    const url = contextURL(p),
      journal = p.journal.trim().toLowerCase();
    let start = "",
      previous = p.submitted;
    for (const row of p.history) {
      const day = dateKey(new Date(row.at));
      if (!validDate(day) || day < previous || day > today) {
        start = "";
        break;
      }
      previous = day;
      const key = stage(row.text, url);
      if (!start) {
        if (initial.has(key)) continue;
        if (key !== "review" || row === p.history[0]) break;
        start = day;
      } else if (key !== "review") {
        if (endsReview.has(key)) {
          if (!journals.has(journal)) journals.set(journal, []);
          journals.get(journal).push(days(day, start));
        }
        start = "";
        break;
      }
    }
    if (start) open.push({ p, journal, age: days(today, start) });
  }
  const result = new Map();
  const baselines = new Map();
  for (const [journal, values] of journals)
    if (values.length >= 3)
      baselines.set(journal, { median: median(values), n: values.length });
  for (const item of open)
    if (baselines.has(item.journal))
      result.set(item.p.key, { ...baselines.get(item.journal), age: item.age });
  return result;
}
