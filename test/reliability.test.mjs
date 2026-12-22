import test from "node:test";
import assert from "node:assert/strict";
import { noticeDate, noticeFields } from "../src/notice.js";
import { stage, safeURL, cleanID, applyCheck } from "../src/model.js";
const paper = () => ({
  id: "XX-1",
  url: "https://example.invalid/author",
  version: 1,
  interval: 6,
  checked: 20,
  auto: true,
  history: [{ text: "With Editor", by: "page", at: 20 }],
});
test("A bounded offline and timeout retry never replaces verified data", () => {
  const p = paper();
  assert.equal(applyCheck(p, { problem: "offline" }, 100), "retry");
  assert.equal(p.next, 100 + 30 * 60000);
  assert.ok(p.auto);
  assert.equal(applyCheck(p, { problem: "loading" }, 200), "retry");
  assert.equal(p.next, 200 + 120 * 60000);
  assert.equal(applyCheck(p, { problem: "timeout" }, 300), "paused");
  assert.equal(p.history.length, 1);
  assert.equal(p.auto, false);
  assert.equal(p.checked, 20);
});
test("Retries reset on recovery. No retry on access or identification failures", () => {
  for (const problem of [
    "permission",
    "login",
    "layout",
    "unknown",
    "missing",
    "redirect",
    "overflow",
    "openTab",
  ]) {
    const p = paper();
    assert.equal(applyCheck(p, { problem }, 100), "paused");
    assert.equal(p.auto, false);
  }
  const p = paper();
  applyCheck(p, { problem: "offline" }, 200);
  assert.equal(
    applyCheck(p, { rows: [{ id: "XX-1", status: "Under Review" }] }, 400),
    "changed",
  );
  assert.equal(p.retries, 0);
  assert.equal(p.problem, "");
  assert.equal(p.next, 400 + 6 * 3600000);
  assert.equal(p.history.length, 2);
  p.auto = false;
  assert.equal(applyCheck(p, { problem: "timeout" }, 500), "paused");
});
test("Portal context and ambiguous status guards", () => {
  assert.equal(
    stage("Pending review", "https://susy.mdpi.com/page"),
    "screening",
  );
  assert.equal(
    stage("Pending review", "https://other.example.invalid"),
    "other",
  );
  for (const s of [
    "Awaiting Editor Assignment",
    "Submission passed technical check",
  ])
    assert.equal(stage(s), "editor");
  assert.equal(stage("pending major or minor revisions"), "revise");
  for (const s of [
    "Reviewer accepted invitation",
    "Revisions accepted",
    "Formerly under review",
    "Minor revision or major revision",
    "Decision sent",
    "Review completed",
    "Review received",
    "1 of 3 reviews received",
    "Accepted; under review",
    "未完成审稿",
  ])
    assert.equal(stage(s), "other", s);
});
test("No action links, repeated parameters, transient IDs or account data", () => {
  for (const url of [
    "/revise",
    "/submitrevision.aspx",
    "/upload/",
    "/cancel",
    "/author?page=2&page=3",
    "/edit",
    "/invite",
    "/dashboard?tab=0123456789abcdef",
  ])
    assert.equal(safeURL("https://example.invalid" + url), "", url);
  for (const id of ["N/A", "pending", "None", "TBD", "unknown"])
    assert.equal(cleanID(id), "");
});
test("Notification excerpt returns only explicitly labelled fields", () => {
  const msg =
    "From: demo@example.invalid\nPrivate text\nManuscript no.: XX-19.R2\nDecision: Minor revision\nRevision due: 12-Nov-2027\nSubmission date: 2027/7/5\nhttps://example.invalid/not-used";
  assert.deepEqual(noticeFields(msg), {
    id: "XX-19.R2",
    status: "Minor revision",
    submitted: "2027-07-05",
    due: "2027-11-12",
  });
  assert.deepEqual(
    noticeFields("稿件编号：EX-19\n当前状态：大修\n修回截止日：2028年02月29日"),
    { id: "EX-19", status: "大修", due: "2028-02-29" },
  );
});
test("Reject old replies, partial decisions and ambiguous dates", () => {
  for (const v of [
    "04/05/2029",
    "2028-02-30",
    "2028-02-03 17:30 UTC",
    "3 Septober 2028",
    "Feb 29, 2027",
  ])
    assert.equal(noticeDate(v), "");
  for (const v of ["29 February 2028", "February 29, 2028", "2028.02.29"])
    assert.equal(noticeDate(v), "2028-02-29");
  for (const extra of [
    "\n稿号：EX-55",
    "\n>Status: Rejected",
    "\nDecision: Under Review",
    "\nRevision due: 02/03/2028",
  ])
    assert.ok(noticeFields("稿号：EX-11\n决定：已接收" + extra).error);
  for (const status of [
    "Awaiting acceptance",
    "Reviewer accepted",
    "Not accepted",
    "Under Review https://example.invalid",
    "",
  ])
    assert.ok(noticeFields("稿号: EX-33\nStatus: " + status).error);
});
test("A stale dashboard cannot clear a revision or reverse a final decision", () => {
  for (const text of [
    "Minor revision",
    "大修",
    "Revision required",
    "Accepted",
    "Rejected",
  ]) {
    const p = paper();
    p.history.push({ by: "notice", text, at: 50 });
    p.due = "2028-03-02";
    assert.equal(
      applyCheck(p, { rows: [{ id: "XX-1", status: "Under Review" }] }, 100),
      "paused",
    );
    assert.equal(p.due, "2028-03-02");
    assert.equal(p.history.at(-1).text, text);
    assert.equal(p.problem, "verifyChange");
  }
});
test("Confirmed revised IDs keep the timeline without retaining the old deadline", async () => {
  const { newRound } = await import("../src/model.js");
  const p = paper();
  p.due = "2027-01-01";
  p.deadlineAlert = true;
  for (const id of ["", p.id, "xx-1", "name@example.invalid"])
    assert.equal(newRound(p, id, 90), false);
  assert.equal(newRound(p, "XX-1.R1", 100), true);
  assert.equal(newRound(p, "XX-1.R2", 110), true);
  assert.equal(newRound(p, "XX-1", 120), false);
  assert.equal(p.history.length, 3);
  assert.equal(p.history.at(-1).previousID, "XX-1.R1");
  assert.equal(p.deadlineAlert, false);
  assert.equal(p.auto, false);
  assert.equal(p.due, "");
});
