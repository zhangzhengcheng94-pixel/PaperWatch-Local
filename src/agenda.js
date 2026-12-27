import {
  days,
  dateKey,
  validDate,
  stage,
  revision,
  finished,
  labels,
} from "./model.js";
import { contextURL } from "./portals.js";
import { reference, measures } from "./insights.js";

export function lastActivity(p) {
  const status = p.history.at(-1);
  return status.reviews?.at(-1)?.at ?? status.at;
}

// Work in local calendar days, not 24-hour periods. A successful unchanged
// poll is evidence of freshness but does not restart the inactivity clock.
export function signals(p, threshold = 30, today = dateKey()) {
  const key = stage(p.history.at(-1).text, contextURL(p));
  const active = !finished(key);
  const age = days(today, dateKey(new Date(lastActivity(p))));
  const left = active && validDate(p.due) ? days(p.due, today) : Infinity;
  const due = left <= 7;
  const missing = revision(key) && !validDate(p.due);
  const verify = !!p.problem || key === "other";
  const quiet = active && !revision(key) && key !== "other" && age >= threshold;
  const changed = !!p.unread || !!p.deadlineAlert;
  const priority =
    left < 0
      ? 0
      : due
        ? 1
        : missing
          ? 2
          : verify
            ? 3
            : changed
              ? 4
              : quiet
                ? 5
                : active
                  ? 6
                  : 7;
  return { due, missing, verify, quiet, changed, priority, age, left };
}

export function ordered(list, layout, flags) {
  const compare = (a, b) => {
    const x = flags.get(a),
      y = flags.get(b);
    return (
      x.priority - y.priority ||
      x.left - y.left ||
      lastActivity(b) - lastActivity(a)
    );
  };
  const sorted = [...list].sort(
    layout === "recent" ? (a, b) => lastActivity(b) - lastActivity(a) : compare,
  );
  if (layout !== "journal") return [{ name: "", papers: sorted }];
  const groups = new Map();
  for (const p of sorted) {
    const name = p.journal.toLowerCase();
    if (!groups.has(name)) groups.set(name, { name: p.journal, papers: [] });
    groups.get(name).papers.push(p);
  }
  return [...groups.values()];
}

// Untrusted labels are kept inside single-line code spans in the optional
// identified copy. The default path never renders any free-text field.
const literal = (s) =>
  "`" +
  s.replace(
    /[`\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g,
    " ",
  ) +
  "`";
export function report(list, en, detailed = false, now = new Date()) {
  const t = (zh, eng) => (en ? eng : zh);
  const lines = [
    "# PaperWatch · " + dateKey(now),
    "",
    t(
      "状态日期为本机首次记录日。审稿计数按邀请、同意、完成排列。",
      "Status dates are local observation dates. Review counts show invitations, agreements, reports.",
    ),
    "",
  ];
  for (const [i, p] of list.entries()) {
    const url = contextURL(p),
      last = p.history.at(-1);
    const label = (row) => labels[stage(row.text, url)][en ? 1 : 0];
    const ref = reference(p) || "PW-" + (i + 1);
    const title = detailed
      ? [p.journal, p.id, p.title].filter(Boolean).map(literal).join(" · ")
      : ref;
    lines.push(
      "## " + title,
      "",
      "**" +
        label(last) +
        "** · " +
        t("投稿 ", "Submitted ") +
        p.submitted +
        " · " +
        t("返修轮次 ", "Revision rounds ") +
        measures(p).rounds,
    );
    if (p.due && !finished(stage(last.text, url)))
      lines.push("", "**" + t("返修截止 ", "Revision due ") + p.due + "**");
    if (p.problem)
      lines.push("", t("需重新核对网页。", "Recheck the source page."));
    if (p.historyTruncated)
      lines.push(
        "",
        t("部分早期记录已截断。", "Earlier observations truncated."),
      );
    lines.push("");
    for (const row of p.history) {
      const source =
        row.by === "manual"
          ? t("手动", "Manual")
          : row.by === "notice"
            ? t("通知", "Notice")
            : t("网页", "Page");
      lines.push(
        "- " +
          dateKey(new Date(row.at)) +
          " · " +
          label(row) +
          " · " +
          source +
          (detailed
            ? " · " +
              literal(row.text) +
              (row.previousID
                ? " · " + literal(row.previousID) + " → " + literal(row.newID)
                : "")
            : ""),
      );
      for (const r of row.reviews || [])
        lines.push(
          "  - " +
            dateKey(new Date(r.at)) +
            " · " +
            r.values.join(" / ") +
            " · " +
            (r.by === "manual" ? t("手动", "Manual") : t("网页", "Page")),
        );
    }
    lines.push("");
  }
  return lines.join("\n");
}
