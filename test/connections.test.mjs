import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { channels, validKeys, quietNow } from "../src/channels.js";
import { accepted, payload } from "../src/push.js";
import { portals, portalFor, contextURL } from "../src/portals.js";
import { stage } from "../src/model.js";
const keys = {
  server: ["SCT" + "0".repeat(25)],
  plus: ["a".repeat(32)],
  ntfy: ["sample-topic-for-unit-tests", ""],
  bark: ["fixture-device-key"],
  pushover: ["a".repeat(30), "b".repeat(30)],
};
test("Every provider has exactly one fixed HTTPS origin allowed by CSP", () => {
  const csp = JSON.parse(readFileSync("src/manifest.json"))
    .content_security_policy.extension_pages;
  const allowed = csp.match(/connect-src ([^;]+)/)[1].split(" ");
  assert.equal(allowed.length, 5);
  assert.deepEqual(
    channels.map((c) => c.origin),
    allowed,
  );
  for (const c of channels) {
    const data = keys[c.id];
    assert.ok(validKeys(c.id, data));
    const { url, body, headers } = payload(
      c.id,
      data,
      ["changed", "EX-777", "due", "alias", "paused", "test"],
      "zh",
    );
    assert.equal(new URL(url).origin, c.origin);
    const content = decodeURIComponent(String(body));
    assert.match(content, /状态/);
    assert.match(content, /返修/);
    assert.match(content, /暂停/);
    assert.doesNotMatch(content, /EX-777|alias|测试/);
    assert.equal(headers.Authorization, undefined);
    assert.throws(() => payload(c.id, ["../other"], ["changed"], "en"));
    assert.throws(() => payload(c.id, data, ["title"], "en"));
  }
});
test("Wire formats handle independent access tokens and provider errors on HTTP 200", () => {
  const a = payload("server", keys.server, ["test"], "en");
  assert.equal(a.url, "https://sctapi.ftqq.com/" + keys.server[0] + ".send");
  assert.equal(a.body.get("title"), "PaperWatch Local");
  const b = payload(
    "ntfy",
    ["topic-long-enough-for-test", "tk_placeholder"],
    ["due"],
    "zh",
  );
  assert.equal(b.headers.Authorization, "Bearer tk_placeholder");
  assert.doesNotMatch(b.body, /tk_placeholder/);
  assert.equal(
    JSON.parse(payload("plus", keys.plus, ["changed"], "en").body).channel,
    "wechat",
  );
  for (const c of channels)
    for (const invalid of [
      null,
      {},
      [],
      { code: 403, status: 0 },
      { code: 0, data: { errno: 1 } },
    ])
      assert.equal(accepted(c.id, invalid), false);
  assert.equal(accepted("server", { code: 0, data: { errno: 0 } }), true);
  assert.equal(accepted("pushover", { status: 1 }), true);
  assert.equal(accepted("ntfy", { id: "123", event: "message" }), true);
  assert.equal(accepted("ntfy", { id: "123", event: "open" }), false);
  assert.equal(accepted("bark", { code: 200 }), true);
  assert.equal(accepted("plus", { code: 200 }), true);
});
test("Quiet interval includes start and excludes end, including midnight", () => {
  const d = (hr, min = 0) => new Date(2026, 0, 14, hr, min);
  for (const [hr, min, v] of [
    [21, 59, false],
    [22, 0, true],
    [0, 0, true],
    [7, 59, true],
    [8, 0, false],
  ])
    assert.equal(quietNow([1320, 480], d(hr, min)), v);
  assert.ok(quietNow([60, 130], d(2)));
  assert.equal(quietNow([60, 130], d(3)), false);
  assert.equal(quietNow(null, d(3)), false);
});
test("Distinct profiles resolve by explicit domain or path and retain context without private links", () => {
  assert.equal(portals.length, 63);
  assert.equal(new Set(portals.map((x) => x.key)).size, 63);
  for (const p of portals) {
    assert.equal(portalFor(contextURL({ portalKey: p.key })).key, p.key);
    if (p.entry) assert.equal(new URL(p.entry).protocol, "https:");
  }
  for (const path of [
    "/Journalx_example/author",
    "/index.php/journal/submissions",
    "/authorDashboard/submission/12",
    "/openconf/author/",
  ])
    assert.ok(portalFor("https://journal.example.org" + path));
  for (const path of [
    "/notJournalx_example/",
    "/Journalx_/?q=xx",
    "/authors/ojs",
    "/authorDashboard/submissionx",
    "/x?view=Journalx_foo",
  ])
    assert.equal(portalFor("https://journal.example.org" + path), null);
  assert.equal(portalFor("https://ifac.papercept.net/").key, "ifac");
  assert.equal(
    portalFor("https://submit.editorialmanager.com/").key,
    "emsubmit",
  );
  assert.equal(
    stage("Completed - Accept", "https://submit.editorialmanager.com/"),
    "accepted",
  );
});
test("Preprint moderation does not imply a journal decision", () => {
  for (const key of ["arxiv", "biorxiv", "square", "preprints", "osf"]) {
    const url = contextURL({ portalKey: key });
    assert.equal(stage("Accepted", url), "other");
    assert.equal(stage("Posted", url), "closed");
    assert.equal(stage("In screening", url), "screening");
  }
  assert.equal(
    stage("Accepté", "https://sample.sciencesconf.org/"),
    "accepted",
  );
  assert.equal(stage("Accepté"), "other");
});
test("Self-hosted pages keep the profile through local intake without saving private paths", async () => {
  const { inspectRows } = await import("../src/intake.js");
  for (const [key, text] of [
    ["ojs", "Review"],
    ["journalxclassic", "专家外审"],
  ]) {
    const source = contextURL({ portalKey: key });
    const [r] = inspectRows(
      [],
      [
        {
          journal: "Sample",
          id: "EX-17",
          status: text,
          origin: source,
          submitted: "2020-04-03",
        },
      ],
    );
    assert.equal(r.paper.portalKey, key);
    assert.equal(r.paper.url, "");
    assert.equal(stage(text, contextURL(r.paper)), "review");
    assert.ok(!r.problem);
  }
});
