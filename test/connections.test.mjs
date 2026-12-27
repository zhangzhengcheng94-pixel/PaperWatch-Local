import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { channels, validKey, quietNow, endpoint } from "../src/channels.js";
import { localRequest } from "../src/push.js";
import { portals, portalFor, contextURL } from "../src/portals.js";
import { stage } from "../src/model.js";
test("Phone and WeChat connect only to the user's own local receiver", () => {
  const m = JSON.parse(readFileSync("src/manifest.json"));
  assert.deepEqual(m.optional_host_permissions, [
    "https://*/*",
    "http://127.0.0.1/*",
  ]);
  assert.equal(
    m.content_security_policy.extension_pages.match(/connect-src ([^;]+)/)[1],
    endpoint,
  );
  assert.equal(endpoint, "http://127.0.0.1:17683");
  assert.deepEqual(
    channels.map((c) => c.id),
    ["desktop", "phone", "wechat"],
  );
  assert.equal(validKey("test"), false);
});
test("Signed envelopes carry only event names and protocol fields", async () => {
  const key = "pw1_" + "0".repeat(43);
  const request = await localRequest(
    "phone",
    key,
    ["changed", "changed", "test", "EX-Private", "due"],
    "zh",
  );
  const msg = JSON.parse(request.body);
  assert.deepEqual(msg.events, ["changed", "due"]);
  assert.deepEqual(Object.keys(msg).sort(), [
    "at",
    "channel",
    "events",
    "lang",
    "nonce",
    "operation",
  ]);
  assert.ok(!JSON.stringify(request).includes(key));
  await assert.rejects(() => localRequest("example", key, ["due"], "zh"));
  await assert.rejects(() => localRequest("wechat", "bad", ["due"], "zh"));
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
