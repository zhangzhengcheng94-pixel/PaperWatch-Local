import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  dateKey,
  applyCheck,
  newRound,
  stage,
  safeURL,
  formatID,
  readingSignature,
} from "../src/model.js";
import { counts, readCounts } from "../src/reviews.js";
import { inspectRows, newPapers, sheet } from "../src/intake.js";
import { signals, ordered, lastActivity, report } from "../src/agenda.js";
import {
  decryptBackup,
  encryptBackup,
  portable,
  planRestore,
  maxBytes,
} from "../src/transfer.js";
import { contextURL, portals } from "../src/portals.js";
import { measures } from "../src/insights.js";
const at = (d) => +new Date(2025, 2, d, 11);
const now = at(27);
const today = dateKey(new Date(now));
function sample(props = {}) {
  return {
    key: crypto.randomUUID(),
    id: "XYZ-10",
    journal: "Fictional J",
    title: "Alias",
    url: "https://www.editorialmanager.com/list",
    history: [
      { at: at(1), text: "Submitted", by: "manual" },
      { at: at(4), text: "Under Review", by: "page" },
    ],
    version: 4,
    submitted: "2025-03-01",
    due: "",
    interval: 6,
    auto: true,
    next: now,
    checked: now,
    ...props,
  };
}
function read(values, status = "Under Review") {
  return { rows: [{ id: "XYZ-10", status, counts: values }] };
}
test("complete counts allow bounded lower limits, not partial or impossible triples", () => {
  for (const cs of [
    ["0", "0", "0"],
    ["2+", "3", "2"],
    ["4", "3+", "3+"],
    ["3", "2", "0"],
  ])
    assert.deepEqual(counts(cs), cs);
  for (const cs of [
    null,
    [],
    [0, 0, 0],
    ["2", "3", "0"],
    ["3", "1", "2+"],
    ["0+", "0", "0"],
    ["1.0", "1", "1"],
    ["2", "02", "1"],
    ["1111", "1", "1"],
    ["4", "", "1"],
  ])
    assert.equal(counts(cs), null);
});
test("count-only changes are deduplicated and do not affect review time, rounds or status timestamps", () => {
  const p = sample();
  const a = read(["3", "2", "0"]),
    b = read(["3", "2", "1"]);
  assert.equal(applyCheck(p, a, at(10)), "same");
  assert.equal(p.unread, undefined);
  assert.equal(applyCheck(p, b, at(15)), "changed");
  assert.equal(p.unread, true);
  assert.equal(applyCheck(p, b, at(16)), "same");
  assert.equal(applyCheck(p, read(undefined), at(17)), "same");
  assert.equal(lastActivity(p), at(15));
  assert.equal(p.history.at(-1).reviews.length, 2);
  assert.equal(p.history.length, 2);
  assert.equal(applyCheck(p, read(null, "Minor Revision"), at(24)), "changed");
  assert.deepEqual(measures(p).reviewDays, [20]);
  assert.equal(measures(p).rounds, 1);
  assert.equal(newRound(p, "XYZ-10.R1", at(25)), true);
  assert.equal(p.history.at(-1).reviews, undefined);
  assert.equal(p.history[1].reviews.length, 2);
});
test("count conflicts and ID suffixes cannot produce cross-row progress", () => {
  const rows = read(["4", "3", "2"]).rows;
  const before = readingSignature(rows, "XYZ-10");
  rows.push({
    id: "XYZ-10.R1",
    status: "Under Review",
    counts: ["1", "1", "0"],
  });
  assert.equal(readingSignature(rows, "XYZ-10"), before);
  rows.push({ ...rows[0], counts: ["4", "3", "3"] });
  assert.equal(readCounts(rows, formatID, "XYZ-10"), null);
  assert.notEqual(readingSignature(rows, "XYZ-10"), before);
  assert.deepEqual(readCounts(rows, formatID, "XYZ-10.R1"), ["1", "1", "0"]);
});
test("review snapshots are bounded and a final outcome is never inferred from them", () => {
  const p = sample();
  for (let i = 0; i < 45; i++)
    applyCheck(p, read(["50", "50", String(i)]), now + i);
  assert.equal(p.history[1].reviews.length, 30);
  assert.equal(p.history[1].text, "Under Review");
  assert.equal(measures(p).decision, null);
});
test("triage separates missing, overdue, imminent, failed and quiet records", () => {
  const old = sample({ due: "2025-03-25" });
  const late = sample({ due: "2025-03-26", unread: true });
  const soon = sample({ due: "2025-04-03" });
  const needs = sample({ history: [{ text: "大修", at: at(1) }] });
  const err = sample({ problem: "login", journal: "Test" });
  const quiet = sample({ journal: "TEST" });
  const end = sample({
    history: [{ text: "Accepted", at: at(1) }],
    due: "2025-03-06",
  });
  const list = [quiet, err, end, late, needs, soon, old];
  const flags = new Map(list.map((p) => [p, signals(p, 14, today)]));
  assert.equal(flags.get(quiet).age, 23);
  assert.equal(flags.get(quiet).quiet, true);
  assert.equal(flags.get(soon).due, true);
  assert.equal(signals(sample({ due: "2025-04-04" }), 14, today).due, false);
  assert.equal(flags.get(needs).missing, true);
  assert.equal(flags.get(end).due, false);
  assert.deepEqual(ordered(list, "priority", flags)[0].papers, [
    old,
    late,
    soon,
    needs,
    err,
    quiet,
    end,
  ]);
  assert.deepEqual(ordered(list, "journal", flags)[1].papers, [err, quiet]);
  assert.equal(signals(quiet, 30, today).quiet, false);
  assert.equal(
    signals(sample({ history: [{ text: "Incomplete", at: at(1) }] }), 30, today)
      .verify,
    true,
  );
});
test("redacted report uses only generated identifiers and stage labels", () => {
  const p = sample({ title: "`[label](hidden)\n## New", due: "2025-04-02" });
  p.history[1].text = "Reviews ongoing SECRET";
  const plain = report([p], true, false, new Date(now));
  assert.doesNotMatch(
    plain,
    /hidden|XYZ|Example|Fictional|SECRET|editorialmanager|Alias/,
  );
  assert.match(plain, /PW-[A-F0-9]{8}/);
  assert.match(plain, /2025-04-02/);
  const detailed = report([p], false, true, new Date(now));
  assert.match(detailed, /XYZ-10/);
  assert.doesNotMatch(detailed, /\n## New|editorialmanager/);
});
test("portal-only states keep context when a private URL is absent", () => {
  for (const site of portals) assert.ok(contextURL({ portalKey: site.key }));
  for (const url of [
    "https://track.authorhub.elsevier.com/",
    "https://track.authorhub.elsevier.com/?uuid=test",
  ])
    assert.equal(safeURL(url), "");
  assert.equal(
    stage("Independent Review", "https://www.frontiersin.org"),
    "review",
  );
  assert.equal(stage("Independent Review"), "other");
  assert.equal(
    stage("Review finalized", "https://www.frontiersin.org"),
    "complete",
  );
  for (const v of [
    "Awaiting author approval",
    "Incomplete",
    "未确认投稿",
    "未提交",
    "No review requested",
    "Reviewers accepted invitations",
  ])
    assert.equal(stage(v), "other", v);
});
test("spreadsheet intake is all-or-nothing, excludes previous IDs and upper/lower-case duplicates", () => {
  const local = sample();
  newRound(local, "XYZ-10.R1", at(20));
  const ok = "Example B\tXYZ-10\t小修\t1 Mar 2025\t2025-04-02\tStudy 1";
  const invalid = [
    "Fictional J\txyz-10\t小修\t2025-03-23",
    "fictional j\tXYZ-10.R1\t小修\t2025-03-23",
    ok,
    "Test\tX-1\tUnsubmitted\t2025-03-23",
    "Test\tX-1\tSubmitted\t2025-02-30",
    "Test\tX-1\tSubmitted\t2025-03-15\t2025-03-01",
    "Test\tX-1\tAccepted\t2025-03-01\t2025-03-30",
    "Test\tX-1\tAccepted\t2025-03-01\t\tname\textra",
    "Test\tX-1\tSubmitted\t2025-03-01\t\thttps://example.invalid/",
  ];
  for (const line of invalid)
    assert.equal(newPapers([local], sheet(ok + "\n" + line), now), null, line);
  const [p] = newPapers([local], sheet(ok), now);
  assert.equal(p.due, "2025-04-02");
  assert.equal(p.auto, false);
  assert.equal(p.title, "Study 1");
  assert.equal(p.history[0].by, "manual");
  assert.equal(inspectRows([], sheet(ok), today)[0].problem, "");
  assert.deepEqual(sheet((ok + "\n").repeat(101)), []);
});
test("capture preserves portal context, rejects private URLs and never enables checks", () => {
  const input = {
    id: "AB-55",
    journal: "Fictional",
    status: "Pending review",
    origin: "https://susy.mdpi.com",
    submitted: "2025-01-15",
    fromPage: true,
  };
  const [p] = newPapers([], [input], now);
  assert.equal(p.portalKey, "mdpi");
  assert.equal(p.auto, false);
  assert.equal(p.url, "");
  assert.equal(p.history[0].by, "page");
  assert.equal(
    newPapers(
      [],
      [{ ...input, url: "https://example.invalid/?token=abc" }],
      now,
    ),
    null,
  );
});
test("encrypted backup round-trip keeps paper data, drops site access and handles incorrect input", async () => {
  const p = sample({
    problem: "login",
    live: true,
    auto: true,
    session: "NEVER",
    columns: ["Article", "Stage"],
    externalStart: "2025-03-04",
    externalEnd: "2025-03-21",
  });
  applyCheck(p, read(["4", "2", "1"]), at(20));
  p.history[1].other = "NEVER";
  p.history[1].reviews[0].other = "NEVER";
  const phrase = "sample-only phrase for testing";
  const first = await encryptBackup([p], phrase);
  assert.doesNotMatch(
    new TextDecoder().decode(first),
    /XYZ-10|Fictional J|phrase for testing/,
  );
  assert.notDeepEqual(first, await encryptBackup([p], phrase));
  const result = await decryptBackup(first, phrase);
  assert.doesNotMatch(
    JSON.stringify(result),
    /NEVER|editorialmanager|live|https|login/,
  );
  const {
    additions: [q],
  } = planRestore([], result);
  assert.equal(q.auto, false);
  assert.equal(q.url, "");
  assert.equal(q.portalKey, "em");
  assert.equal(q.key, p.key);
  assert.deepEqual(q.history[1].reviews[0].values, ["4", "2", "1"]);
  assert.equal(q.externalStart, p.externalStart);
  assert.equal(q.externalEnd, p.externalEnd);
  assert.deepEqual(q.columns, p.columns);
  await assert.rejects(decryptBackup(first, "wrong test passphrase"));
  const damaged = first.slice();
  damaged[damaged.length - 2] ^= 1;
  await assert.rejects(decryptBackup(damaged, phrase));
  await assert.rejects(decryptBackup(new Uint8Array(maxBytes + 1), phrase));
  await assert.rejects(encryptBackup([p], "short"));
});
test("restore never overwrites existing histories, including revised manuscript IDs", () => {
  const p = sample(),
    old = portable(p);
  newRound(p, "XYZ-10.R2", now);
  const sameID = sample(),
    sameKey = sample({ key: p.key.toUpperCase(), journal: "Other" });
  const different = sample({ journal: "Other" });
  const plan = planRestore([p], [old, sameID, sameKey, different, different]);
  assert.equal(plan.skipped.length, 4);
  assert.deepEqual(
    plan.additions.map((p) => p.key),
    [different.key],
  );
  assert.equal(p.id, "XYZ-10.R2");
  assert.equal(planRestore([old], [p]).additions.length, 0);
  assert.throws(() => planRestore([], [p, { ...p, due: "2025-02-29" }]));
  assert.throws(() =>
    planRestore(
      [],
      [{ ...p, history: [{ at: 12, text: "A", by: "invalid" }] }],
    ),
  );
  assert.throws(() => planRestore([], [{ ...p, key: "no" }]));
});
test("only the optional push transport uses fetch", () => {
  for (const f of readdirSync("src").filter((f) => f.endsWith(".js"))) {
    const source = readFileSync("src/" + f, "utf8");
    if (f !== "push.js") assert.doesNotMatch(source, /\bfetch\s*\(/, f);
    assert.doesNotMatch(
      source,
      /WebSocket|XMLHttpRequest|sendBeacon|\.storage\.sync|\.cookies\b|\.innerHTML\b/,
      f,
    );
  }
});

test("journal comparison requires three complete distinct papers with an observed start", async () => {
  const { reviewBenchmarks } = await import("../src/insights.js");
  const open = sample();
  const complete = (days) => {
    const p = sample();
    p.history.push({ text: "Minor revision", at: at(4 + days) });
    return p;
  };
  const noStart = complete(9);
  noStart.history.shift();
  const truncated = complete(11);
  truncated.historyTruncated = true;
  const other = complete(1);
  other.journal = "Other journal";
  const second = complete(8);
  second.history.push(
    { text: "Revision Submitted", at: at(13) },
    { text: "Under Review", at: at(15) },
  );
  const list = [open, complete(6), noStart, other, truncated, second];
  assert.equal(reviewBenchmarks(list, today).size, 0);
  const results = reviewBenchmarks([...list, complete(19)], today);
  assert.equal(results.size, 1);
  assert.deepEqual(results.get(open.key), { median: 8, n: 3, age: 23 });
});
test("an old notice or an earlier portal stage requires confirmation", async () => {
  const { decisionConflict } = await import("../src/model.js");
  const p = sample({ history: [{ text: "Major revision" }] });
  assert.equal(decisionConflict(p, "Under Review"), true);
  assert.equal(decisionConflict(p, "Revision submitted"), false);
  assert.equal(decisionConflict(p, "Minor revision"), false);
  assert.equal(
    decisionConflict(sample({ history: [{ text: "Accepted" }] }), "Rejected"),
    true,
  );
});
