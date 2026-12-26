import test from "node:test";
import assert from "node:assert/strict";
import { stage, dueNotice } from "../src/model.js";
import { noticeDate } from "../src/notice.js";
import { calendar } from "../src/insights.js";

const p = {
  key: "afbd0525-c48f-4a5f-9290-81215d388605",
  history: [{ text: "Revision Requested" }],
  due: "2028-02-29",
};

test("neither negative nor uncertain wording is a revision decision", () => {
  for (const s of [
    "No revision required",
    "No further revisions needed",
    "Revision not required",
    "No major revision",
    "Not under review",
    "无需大修",
    "不需要修改",
    "已取消小修",
    "無需返修",
  ])
    assert.equal(stage(s), "other", s);
  for (const s of ["Revised manuscript has been submitted", "已提交修訂稿"])
    assert.equal(stage(s), "resubmitted");
  assert.equal(stage("Major revision"), "major");
});

test("ambiguous dates and incomplete records never schedule reminders", () => {
  for (const s of ["2028年02-29", "2028/02.29", "2027-02-29"])
    assert.equal(noticeDate(s), "");
  for (const s of ["2028年02月29日", "2028/2/29", "2028-02-29"])
    assert.equal(noticeDate(s), p.due);
  for (const bad of [null, { ...p, history: [] }, { ...p, due: "2028-02-30" }])
    assert.equal(dueNotice(bad, p.due), "");
  assert.equal(dueNotice(p, p.due), p.due + "@0");
});

test("private calendars deduplicate event IDs, omit elapsed alarms and handle year boundaries", () => {
  const today = new Date(2028, 1, 29, 10);
  const data = calendar([p, { ...p, key: p.key.toUpperCase() }], true, today);
  assert.equal(data.match(/BEGIN:VEVENT/g).length, 1);
  assert.doesNotMatch(data, /VALARM/);
  assert.match(calendar([p], true, new Date(2028, 1, 29, 8)), /TRIGGER:PT9H/);
  assert.match(
    calendar([{ ...p, due: "9999-12-31" }], true, today),
    /DURATION:P1D/,
  );
});
