import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { messages } from "../src/words.js";
import {
  stage,
  labels,
  finished,
  revision,
  dateKey,
  days,
  validDate,
  safeURL,
  siteName,
  pageProblem,
  cleanID,
  formatID,
  matching,
  pairUpdate,
  updateFromRead,
  dueNotice,
  candidate,
} from "../src/model.js";
test("English and Chinese portal vocabulary", () => {
  const examples = {
    submitted: ["Submitted to Journal", "Submission Received", "已投稿"],
    screening: [
      "Technical check in progress",
      "Pending initial check",
      "Pre-check",
      "Awaiting Admin Checklist",
      "初检",
    ],
    editor: [
      "With Editor",
      "Awaiting AE Assignment",
      "Manuscript under consideration",
      "Under Editorial Review",
      "编辑处理",
    ],
    invited: ["Reviewers Invited", "Awaiting Reviewer Selection", "邀请审稿人"],
    review: [
      "Under Review",
      "Under Peer Review",
      "Awaiting Reviewer Scores",
      "In Review",
      "同行评审",
      "外审中",
    ],
    complete: ["Required Reviews Completed", "Reviews Complete", "审稿完成"],
    decision: [
      "Awaiting EIC Decision",
      "Decision in Process",
      "Awaiting AE Recommendation",
      "Pending Editor Decision",
      "终审中",
    ],
    minor: ["Minor Revision", "小修"],
    major: ["Major revisions", "大修"],
    revise: [
      "Revision Required",
      "Pending revision",
      "Awaiting Author Revision",
      "返修",
    ],
    resubmitted: [
      "Revision Submitted",
      "Revised manuscript received",
      "已修回",
    ],
    accepted: ["Accepted", "Accepted for publication", "已录用"],
    rejected: ["Desk rejected", "拒稿"],
    proof: ["In Production", "校样"],
    closed: ["Published", "已撤稿"],
    other: [
      "Reviewer accepted invitation",
      "Acceptance pending",
      "Not accepted",
      "Awaiting reviews",
      "尚未录用",
      "未送审",
      "未完成",
      "Under Review → Accepted",
      "Unknown",
      "No reviews received",
      "1 of 3 reviews received",
      "Minor or major revision",
    ],
  };
  for (const [key, cases] of Object.entries(examples))
    for (const s of cases) assert.equal(stage(s), key, s);
  assert.equal(Object.keys(labels).length, Object.keys(examples).length);
  assert.equal(finished("complete"), false);
  assert.equal(revision("resubmitted"), false);
});
test("Only stable read-only HTTPS addresses and exact destinations", () => {
  const base = "https://journal.example.invalid/author";
  for (const bad of [
    "http://journal.example.invalid/",
    "file:///tmp/",
    "javascript:void(0)",
    "https://user@journal.example.invalid/",
    "https://127.0.0.1/",
    "https://localhost/",
    ...[
      "?token=x",
      "?status=delete",
      "?status=approve",
      "?site=login",
      "/logout",
      "/approve",
      "/login.html",
      "/sso",
      "/reset",
      "/%64elete",
      "/%2574oken",
      "#/dashboard?key=secret",
      "/ba45ab90-2613-4480-ae24-45d0a9ea3c84",
    ].map((p) => base + p),
  ])
    assert.equal(safeURL(bad), "", bad);
  for (const good of [
    base,
    base + "?page=2&tab=list",
    base + "#/list",
    base + "/dashboard.aspx",
  ])
    assert.equal(safeURL(good), good);
  assert.equal(pageProblem(base + "/login", base), "login");
  assert.equal(pageProblem(base + "/different", base), "redirect");
  assert.equal(
    pageProblem("https://different.example.invalid/author", base),
    "redirect",
  );
  assert.equal(pageProblem(base, base), "");
});
test("Provider labels match only domain boundaries", () => {
  for (const [host, value] of [
    ["mc.manuscriptcentral.com", "ScholarOne"],
    ["www.editorialmanager.com", "Editorial Manager"],
    ["susy.mdpi.com", "MDPI · SuSy"],
    ["submission.springernature.com", "Springer Nature"],
    ["authors.wiley.com", "Wiley"],
    ["acs.org", "ACS"],
    ["evilmdpi.com", "evilmdpi.com"],
  ])
    assert.equal(siteName("https://" + host), value);
});
test("Match a full ID, never a prefix, substring or conflicting record", () => {
  const rows = [
    { id: "AB-11", status: "With Editor" },
    { id: "ab-1", status: "Under Review" },
  ];
  assert.equal(matching(rows, "AB-1"), "Under Review");
  assert.equal(matching(rows, "AB-1.R1"), null);
  assert.equal(matching([...rows, rows[1]], "ab-1"), "Under Review");
  assert.equal(
    matching([...rows, { id: "AB-1", status: "Accepted" }], "AB-1"),
    null,
  );
  assert.equal(formatID(" ａｂ-１ "), "AB-1");
  assert.equal(cleanID("EX-110.R1"), "EX-110.R1");
  for (const s of [
    "a@example.invalid",
    "https://example.invalid",
    "<a>",
    "a".repeat(120),
  ]) {
    assert.equal(cleanID(s), "");
    assert.equal(candidate(s), false);
  }
});
function paper() {
  const p = { id: "EX-110", auto: true, history: [] };
  assert.equal(pairUpdate(p, "With Editor", 1), "new");
  return p;
}
test("Uncertain results pause without changing the last observation", () => {
  for (const result of [
    { problem: "login" },
    { problem: "timeout" },
    { rows: [] },
    { rows: [{ id: "EX-110", status: "Reviewer accepted" }] },
    {
      rows: [
        { id: "EX-110", status: "Under Review" },
        { id: "EX-110", status: "Accepted" },
      ],
    },
  ]) {
    const p = paper();
    assert.equal(updateFromRead(p, result, 2), "paused");
    assert.equal(p.auto, false);
    assert.equal(p.history.length, 1);
    assert.equal(p.checked, 1);
    assert.ok(p.problem);
  }
});
test("No repeated alerts for the same text, clear obsolete deadlines", () => {
  const p = paper();
  assert.equal(pairUpdate(p, "  WiTh    editor   ", 2), "same");
  assert.equal(p.checked, 2);
  assert.equal(p.history.length, 1);
  assert.equal(pairUpdate(p, "Minor Revision", 3), "changed");
  p.due = "2027-01-12";
  assert.equal(pairUpdate(p, "Revision required", 4), "changed");
  assert.ok(p.due);
  assert.equal(pairUpdate(p, "Revision Submitted", 5), "changed");
  assert.equal(p.due, "");
  assert.ok(p.unread);
  for (let i = 0; i < 200; i++)
    pairUpdate(p, i % 2 ? "With Editor" : "Under Review", 6 + i);
  assert.equal(p.history.length, 150);
});
test("Local days, leap year, DST and due-date windows", () => {
  assert.equal(days("2028-03-01", "2028-02-28"), 2);
  assert.equal(days("2026-03-09", "2026-03-07"), 2);
  assert.ok(validDate("2028-02-29"));
  assert.ok(!validDate("2027-02-29"));
  const p = paper();
  pairUpdate(p, "Major Revision", 2);
  p.due = "2027-03-10";
  const events = [];
  for (let i = 1; i <= 15; i++) {
    const key = dueNotice(p, dateKey(new Date(2027, 2, i)));
    if (key) {
      p.reminded = key;
      events.push(i);
    }
    assert.equal(dueNotice(p, dateKey(new Date(2027, 2, i))), "");
  }
  assert.deepEqual(events, [3, 7, 9, 10, 11]);
});
test("The distribution has no fixed host grants, cookie access, or remote scripts", () => {
  const m = JSON.parse(readFileSync("src/manifest.json"));
  assert.deepEqual(m.permissions.sort(), [
    "activeTab",
    "alarms",
    "notifications",
    "scripting",
    "storage",
  ]);
  assert.equal(m.host_permissions, undefined);
  assert.equal(m.content_scripts, undefined);
  assert.deepEqual(
    m.content_security_policy.extension_pages
      .split(";")
      .map((v) => v.trim())
      .filter((s) => s.startsWith("connect-src")),
    [
      "connect-src https://sctapi.ftqq.com https://www.pushplus.plus https://api.day.app https://ntfy.sh https://api.pushover.net",
    ],
  );
  for (const file of [
    "model",
    "service",
    "dashboard",
    "extract",
    "words",
    "notice",
    "insights",
    "portals",
  ]) {
    const src = readFileSync("src/" + file + ".js", "utf-8");
    assert.doesNotMatch(
      src,
      /\bfetch\s*\(|WebSocket|XMLHttpRequest|sendBeacon|\.storage\.sync|\.cookies\b|\.innerHTML\b/,
    );
  }
});
test("Bilingual interface entries and HTML keys", () => {
  for (const [k, v] of Object.entries({ ...messages, ...labels })) {
    assert.ok(/[\u4e00-\u9fff]/.test(v[0]), k);
    assert.ok(v[1] && !/[\u4e00-\u9fff]/.test(v[1]), k);
  }
  for (const match of readFileSync("src/dashboard.html", "utf8").matchAll(
    /data-msg="([^"]+)"/g,
  ))
    assert.ok(messages[match[1]]);
});
test("Custom headers must form a unique pair", async () => {
  const { columnPair } = await import("../src/model.js");
  assert.deepEqual(columnPair(" Reference key: ", "Task phase ↓"), [
    "Reference key",
    "Task phase",
  ]);
  assert.deepEqual(columnPair("", ""), []);
  assert.equal(columnPair("ID", "id"), null);
  assert.equal(columnPair("Reference key", ""), null);
  assert.equal(columnPair("ID", "https://example.invalid"), null);
});
