import {
  cleanID,
  formatID,
  candidate,
  normalize,
  dateKey,
  validDate,
  stage,
  finished,
  safeURL,
  pairUpdate,
} from "./model.js";
import { contextURL, portalFor } from "./portals.js";
import { reviewStages, addCounts } from "./reviews.js";
import { noticeDate } from "./notice.js";

// Pasted rows are plain text, never spreadsheet formulas, links or HTML.
// Blank dates must be supplied by the author, not defaulted to the observation.
export function sheet(text) {
  if (typeof text !== "string" || text.length > 64000) return [];
  const rows = text.split(/\r\n?|\n/).filter((line) => line.trim());
  if (!rows.length || rows.length > 100) return [];
  return rows.map((line) => {
    const fields = line.split("\t").map(normalize);
    const [journal, id, status, submitted, due, title] = fields;
    return {
      journal,
      id,
      status,
      submitted: noticeDate(submitted),
      due: due ? noticeDate(due) || "invalid" : "",
      title,
      malformed: fields.length < 4 || fields.length > 6,
    };
  });
}
function identities(p) {
  const ids = [
    p.id,
    ...(p.history || []).map((e) => e.previousID).filter(Boolean),
  ];
  const sites = ["journal:" + normalize(p.journal).toLowerCase()];
  if (p.url) sites.push("url:" + p.url);
  return ids.flatMap((id) =>
    sites.map((site) => JSON.stringify([site, formatID(id)])),
  );
}
export function inspectRows(papers, rows, today = dateKey()) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 100) return [];
  const existing = new Set(papers.flatMap(identities));
  return rows.map((r) => {
    const journal = normalize(r.journal),
      id = cleanID(r.id),
      status = normalize(r.status),
      title = normalize(r.title);
    const url = safeURL(r.url);
    const portalKey = portalFor(url || r.origin)?.key || "";
    const kind = stage(status, contextURL({ url, portalKey }));
    const invalid =
      r.malformed ||
      !id ||
      !journal ||
      journal.length > 110 ||
      title.length > 160 ||
      /https?:\/\//i.test(journal + title) ||
      !candidate(status) ||
      kind === "other" ||
      !validDate(r.submitted) ||
      r.submitted > today ||
      (r.due && (!validDate(r.due) || r.due < r.submitted || finished(kind))) ||
      (r.url && !url);
    const paper = {
      id,
      journal,
      title,
      url,
      portalKey,
      submitted: r.submitted,
      due: r.due || "",
    };
    const ids = identities(paper);
    const problem = invalid
      ? "invalid"
      : ids.some((x) => existing.has(x))
        ? "duplicate"
        : "";
    if (!problem) ids.forEach((x) => existing.add(x));
    return { paper, status, problem };
  });
}
export function newPapers(local, rows, now = Date.now()) {
  const checked = inspectRows(local, rows, dateKey(new Date(now)));
  if (!checked.length || checked.some((r) => r.problem)) return null;
  return checked.map(({ paper, status }, i) => {
    const p = {
      ...paper,
      key: crypto.randomUUID(),
      history: [],
      auto: false,
      interval: 6,
      columns: [],
      version: 1,
      externalStart: "",
      externalEnd: "",
      next: 0,
      attempt: 0,
      unread: false,
      reminded: "",
      deadlineAlert: false,
      retries: 0,
    };
    const due = p.due;
    const by = rows[i].fromPage ? "page" : "manual";
    pairUpdate(p, status, now, by);
    p.due = due;
    if (by === "page" && reviewStages.has(stage(status, contextURL(p))))
      addCounts(p, rows[i].counts, by, now);
    return p;
  });
}
