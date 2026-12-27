import assert from "node:assert/strict";
import test from "node:test";
import {
  measures,
  median,
  calendar,
  eligible,
  summary,
  reference,
} from "../src/insights.js";
import { portalFor, portals } from "../src/portals.js";
import { stage, dateKey, applyCheck, validReviewDates } from "../src/model.js";
const now = new Date(2028, 1, 23, 10);
function paper(events, fields = {}) {
  const history = events.map(([i, text]) => ({
    text,
    at: +new Date(2028, 0, 1 + i, 10),
  }));
  return {
    history,
    submitted: "2028-01-01",
    id: "PRIVATE-ID",
    journal: "Example Secret Journal",
    title: "Hidden title",
    url: "https://example.invalid/private",
    key: "12345678-1234-4456-8a71-000000000001",
    version: 3,
    ...fields,
  };
}
test("Publisher domain boundaries, shared portals and local status interpretation", () => {
  assert.equal(portals.filter((p) => p.entry).length, 49);
  for (const d of portals)
    for (const host of d.hosts) {
      assert.equal(portalFor("https://" + host + "/author")?.key, d.key);
      assert.equal(portalFor("https://" + host + ".example.invalid/"), null);
    }
  assert.equal(
    portalFor("https://ieee.submission.researchexchange.com/").key,
    "ieee",
  );
  assert.equal(portalFor("https://ieee.atyponrex.com/").key, "ieee");
  assert.equal(
    portalFor("https://submission.researchexchange.com/").key,
    "wiley",
  );
  assert.equal(
    portalFor("https://mc.manuscriptcentral.com/").key,
    "scholarone",
  );
  assert.equal(portalFor("http://susy.mdpi.com/"), null);
  assert.equal(
    stage("Completed - Accept", "https://www.editorialmanager.com/"),
    "accepted",
  );
  assert.equal(
    stage("Completed - Reject", "https://www.editorialmanager.com/"),
    "rejected",
  );
  assert.equal(
    stage("Completed - Accept/Reject", "https://www.editorialmanager.com/"),
    "other",
  );
  assert.equal(stage("Pending review", "https://susy.mdpi.com/"), "screening");
  assert.equal(
    stage("Pending review", "https://other.example.invalid/"),
    "other",
  );
});
test("Initial handling, review spans and distinct revision requests", () => {
  const a = paper([
    [0, "Submitted"],
    [4, "With Editor"],
    [8, "Under Review"],
    [12, "Awaiting Reviewer Scores"],
    [22, "Required Reviews Completed"],
    [23, "Major Revision"],
    [24, "Revision required"],
    [35, "Revision Submitted"],
    [37, "Under Review"],
    [39, "Minor Revision"],
    [42, "Accepted"],
  ]);
  assert.deepEqual(measures(a), {
    initialDays: 8,
    reviewDays: [14, 2],
    decision: "accepted",
    rounds: 2,
  });
  assert.equal(median([2, 14]), 8);
  assert.equal(median([3, 14, 2]), 3);
  assert.equal(median([]), null);
  assert.equal(summary([a]).review, 8);
  const direct = paper([
    [0, "Submitted"],
    [2, "Desk rejected"],
  ]);
  assert.equal(measures(direct).initialDays, 2);
  assert.equal(measures(direct).reviewDays.length, 0);
  assert.equal(summary([direct, a]).rate, 50);
});
test("Unknown, late-start and still-running stages cannot invent zero-day spans", () => {
  for (const events of [
    [
      [1, "Under Review"],
      [4, "Accepted"],
    ],
    [
      [0, "Submitted"],
      [7, "Awaiting Decision"],
    ],
    [
      [8, "With Editor"],
      [1, "Under Review"],
    ],
    [
      [0, "Submitted"],
      [6, "Unknown"],
      [7, "Under Review"],
    ],
  ]) {
    const x = measures(paper(events));
    assert.equal(x.initialDays, null);
    assert.deepEqual(x.reviewDays, []);
  }
  assert.deepEqual(
    measures(
      paper([
        [0, "已提交"],
        [6, "外审中"],
      ]),
    ).reviewDays,
    [],
  );
  assert.equal(
    measures(
      paper(
        [
          [0, "已提交"],
          [6, "外审中"],
        ],
        { historyTruncated: true },
      ),
    ).initialDays,
    null,
  );
  const zero = measures(
    paper([
      [0, "Submitted"],
      [0, "Under Review"],
      [0, "Major Revision"],
    ]),
  );
  assert.equal(zero.initialDays, 0);
  assert.deepEqual(zero.reviewDays, [0]);
});
test("Personal acceptance rate excludes open, withdrawn and published-only entries", () => {
  const group = [
    "Under Review",
    "撤回",
    "已撤稿",
    "Published",
    "小修",
    "Decision in process",
  ].map((s) => paper([[1, s]]));
  assert.equal(summary(group).rate, null);
  group.push(
    paper([[1, "Accepted"]]),
    paper([[1, "拒稿"]]),
    paper([[1, "Rejected"]]),
  );
  assert.equal(summary(group).rate, 33.3);
  assert.equal(summary(group).yes, 1);
  assert.equal(summary(group).no, 2);
  assert.equal(summary(group).rounds, 1);
});
test("Upcoming deadlines only, stable anonymous UID, UTF-8 CRLF, no identifiers", () => {
  const p = paper([[3, "大修"]], { due: "2028-02-29" });
  const e = paper([[4, "已接收"]], { due: p.due });
  const gone = { ...p, due: "2028-02-22" },
    bad = { ...p, key: "bad\r\nSUMMARY:Injected" };
  assert.deepEqual(eligible([p, e, gone, bad], dateKey(now)), [p]);
  assert.equal(calendar([e, gone, bad], true, now), "");
  const data = calendar([p, p], false, now);
  assert.match(
    data,
    /DTSTART;VALUE=DATE:20280229\r\nDTEND;VALUE=DATE:20280301/,
  );
  assert.match(data, /SUMMARY:返修截止 · PW-12345678/);
  assert.equal(reference(p), "PW-12345678");
  assert.doesNotMatch(
    data,
    /PRIVATE-ID|Secret|Hidden|private|example\.invalid|URL:|ATTENDEE/,
  );
  assert.equal(data.match(/BEGIN:VEVENT/g).length, 1);
  assert.equal(data.match(/BEGIN:VALARM/g).length, 3);
  assert.ok(data.endsWith("END:VCALENDAR\r\n"));
  for (const l of data.split("\r\n"))
    assert.ok(!l.includes("\n") && Buffer.byteLength(l) <= 75);
  const changed = calendar(
    [{ ...p, due: "2028-12-31", version: 4 }],
    true,
    now,
  );
  assert.match(changed, /DTEND;VALUE=DATE:20290101/);
  assert.match(changed, /SEQUENCE:4/);
  assert.equal(changed.match(/UID:.*/)[0], data.match(/UID:.*/)[0]);
  assert.equal(changed.match(/BEGIN:VALARM/g).length, 4);
});
test("Confirmed external review dates stay separate from inferred portal intervals", () => {
  const entered = {
    submitted: "2020-01-01",
    externalStart: "2020-01-05",
    externalEnd: "2020-01-11",
  };
  const full = paper([[1, "Under Review"]], entered);
  const incomplete = paper([[1, "Under Review"]], {
    ...entered,
    externalEnd: "",
  });
  const none = paper([[1, "Under Review"]]);
  const m = summary([full, incomplete, none]);
  assert.equal(m.external, 6);
  assert.equal(m.externalN, 1);
  assert.equal(m.sentN, 2);
  assert.equal(m.confirmedInitial, 4);
  assert.equal(m.review, null);
  assert.equal(summary([incomplete]).external, null);
  for (const [start, end] of [
    ["", "2020-01-15"],
    ["2019-12-01", ""],
    ["2020-01-05", "2020-01-04"],
    ["2020-01-05", "2020-01-16"],
    ["2020-01-16", ""],
  ])
    assert.equal(
      validReviewDates(entered.submitted, start, end, "2020-01-15"),
      false,
    );
});
test("A session-only portal key gives status context without a saved author link", () => {
  const tracked = paper([[1, "Submitted"]], {
    url: "",
    portalKey: "mdpi",
    interval: 6,
  });
  assert.equal(
    applyCheck(
      tracked,
      { rows: [{ id: tracked.id, status: "Pending review" }] },
      +now,
    ),
    "changed",
  );
  assert.equal(tracked.url, "");
  assert.equal(tracked.problem, "");
  const untracked = paper([[1, "Submitted"]], { url: "", interval: 6 });
  assert.equal(
    applyCheck(
      untracked,
      { rows: [{ id: untracked.id, status: "Pending review" }] },
      +now,
    ),
    "paused",
  );
});
test("Production or publication preserves a confirmed acceptance only", () => {
  const accepted = paper([
    [0, "Accepted"],
    [1, "In Production"],
    [2, "Published"],
  ]);
  const withdrawn = paper([
    [0, "Accepted"],
    [1, "Withdrawn"],
  ]);
  const revised = paper([
    [0, "Accepted"],
    [1, "Under review"],
    [2, "Published"],
  ]);
  assert.equal(summary([accepted, withdrawn, revised]).yes, 1);
  assert.equal(summary([withdrawn, revised]).rate, null);
});
