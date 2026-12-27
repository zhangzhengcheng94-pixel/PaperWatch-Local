import assert from "node:assert/strict";
import { X509Certificate, createHash } from "node:crypto";
import { createServer } from "node:https";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { chromium } from "playwright";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { readPage } from "../src/extract.js";
import { dateKey } from "../src/model.js";

const tracking = "https://track.authorhub.elsevier.com/?uuid=fictional-one-use";
const url = "https://journal.example.invalid/author";
const errors = [],
  otherRequests = [];
let visits = 0,
  port = 0,
  testCert;
const table = (s1 = "With Editor", s2 = "Under Review") =>
  "<table><tr><th>Manuscript Number</th><th>Title</th><th>Current Status</th></tr><tr><td>EX-12</td><td>Do not import this field</td><td>" +
  s1 +
  "</td></tr><tr><td>EX-123</td><td>Not stored</td><td>" +
  s2 +
  "</td></tr></table>";
let pageHTML = table();
const launch = async (src) => {
  const c = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    viewport: { width: 1190, height: 940 },
    args: [
      "--disable-extensions-except=" + src,
      "--load-extension=" + src,
      "--no-proxy-server",
      ...(port
        ? [
            "--host-resolver-rules=MAP journal.example.invalid 127.0.0.1:" +
              port +
              ", MAP track.authorhub.elsevier.com 127.0.0.1:" +
              port +
              ", MAP * ~NOTFOUND",
            "--ignore-certificate-errors-spki-list=" + testCert,
          ]
        : []),
    ],
  });
  c.setDefaultTimeout(8000);

  c.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  await c.route(/^https?:/, (r) => {
    if (port && [url, tracking].includes(r.request().url()))
      return r.continue();
    if (!r.request().url().endsWith("/favicon.ico"))
      otherRequests.push(r.request().url());
    return r.abort();
  });
  const w = c.serviceWorkers()[0] || (await c.waitForEvent("serviceworker"));
  const view = new URL("dashboard.html", w.url()).href;
  const p = await c.newPage();
  await p.goto(view);
  await p.waitForFunction(() => document.querySelector("h1").innerText);
  if ((await p.locator("html").getAttribute("lang")) !== "en")
    await p.click("#lang");
  await p.locator('html[lang="en"]').waitFor();
  return { c, p, w, view };
};
const state = (p) =>
  p.evaluate(
    async () =>
      (await chrome.storage.local.get("paperwatch")).paperwatch?.papers || [],
  );
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(p, predicate, timeout = 20000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const s = await state(p);
    if (predicate(s)) return s;
    await wait(150);
  }
  throw new Error(
    "Timed out waiting for record " + JSON.stringify(await state(p)),
  );
}
async function layoutTests(c) {
  const portal = await c.newPage();
  const card =
    "<article><div>Manuscript ID: ZZ-01</div><div>Status: With Editor</div></article>";
  const o = (id, status) => ({ id, status });
  const scenarios = [
    [table(), [o("EX-12", "With Editor"), o("EX-123", "Under Review")]],
    [
      "<table><tr><td>Manuscript #</td><td>XX-22</td></tr><tr><td>Current Stage</td><td>Major Revision</td></tr></table>",
      [o("XX-22", "Major Revision")],
    ],
    [
      '<div role="grid"><div role="row"><div role="columnheader">Status</div><div role="columnheader">Manuscript ID</div></div><div role="row"><div role="gridcell">Awaiting AE Assignment</div><div role="gridcell">A-1.R1</div></div></div>',
      [o("A-1.R1", "Awaiting AE Assignment")],
    ],
    [
      "<table><tr><th>稿号</th><th>稿件状态</th></tr><tr><td>AB-1</td><td>小修</td></tr><tr hidden><td>AB-11</td><td>大修</td></tr></table>",
      [o("AB-1", "小修")],
    ],
    [
      "<dl><dt>Submission ID</dt><dd>EX-24</dd><dt>Article status</dt><dd>Under Review</dd></dl>",
      [o("EX-24", "Under Review")],
    ],
    [
      '<div class="card"><span data-testid="submission-id">EX-15</span><b class="submission-status">Technical Check</b></div>',
      [o("EX-15", "Technical Check")],
    ],
    [
      '<div data-manuscript-id="EX-19"><span class="status">Decision in Process</span></div>',
      [o("EX-19", "Decision in Process")],
    ],
    [
      '<table><tr><td data-label="Manuscript No.">EX-20</td><td data-label="Current Status">Revision Requested</td></tr></table>',
      [o("EX-20", "Revision Requested")],
    ],
    [card, [o("ZZ-01", "With Editor")]],
    [
      '<section class="card"><p>稿件编号：SS-25</p><p>投稿状态：外审中</p></section>',
      [o("SS-25", "外审中")],
    ],
    [
      "<article><b>Submission ID</b><span>RF-7</span><b>Current Status</b><span>Under Review</span></article>",
      [o("RF-7", "Under Review")],
    ],
    [
      '<article><span class="submission-id">ZZ-11</span><span class="submission-id">ZZ-12</span><b class="status">Accepted</b></article>',
      [],
    ],
    [
      "<table><tr><td>稿件编号</td><td>EX-13</td></tr><tr><td>稿件编号</td><td>EX-15</td></tr><tr><td>状态</td><td>已录用</td></tr></table>",
      [],
    ],
    ['<div>EX-25 Accepted</div><input value="Rejected">', []],
    [card + '<input type="password">', [], "login"],
    [card + '<div id="captcha">Check</div>', [], "login"],
  ];
  for (const [html, rows, problem] of scenarios) {
    await portal.setContent(html);
    const parsed = await portal.evaluate(readPage);
    assert.deepEqual(
      parsed,
      { rows, problem: problem || (!rows.length ? "layout" : "") },
      html,
    );
  }
  await portal.setContent(
    "<table><tr><th>Tracking code</th><th>Workflow phase</th></tr><tr><td>EX-50</td><td>With Editor</td></tr></table>",
  );
  assert.deepEqual((await portal.evaluate(readPage)).rows, []);
  assert.deepEqual(
    (await portal.evaluate(readPage, ["Tracking code", "Workflow phase"])).rows,
    [o("EX-50", "With Editor")],
  );
  assert.deepEqual(
    (await portal.evaluate(readPage, ["Tracking code", "Not this column"]))
      .rows,
    [],
  );
  await portal.setContent(
    '<section aria-busy="true">' + table() + "</section>",
  );
  assert.equal((await portal.evaluate(readPage)).problem, "loading");
  await portal.setContent(
    "<table><tr><th>Manuscript ID</th><th>Status</th></tr>" +
      Array.from(
        { length: 201 },
        (_, i) => "<tr><td>X-" + i + "</td><td>With Editor</td></tr>",
      ).join("") +
      "</table>",
  );
  assert.deepEqual(await portal.evaluate(readPage), {
    rows: [],
    problem: "overflow",
  });
  await portal.close();
  console.log(
    "DOM cases passed",
    scenarios.length,
    "plus custom columns, busy and overflow tests",
  );
}
async function dashboardTest() {
  const { c, p, w } = await launch(resolve(process.env.TEST_SRC || "src"));
  try {
    await layoutTests(c);
    assert.equal(
      (await w.evaluate(() => chrome.permissions.getAll())).origins.length,
      0,
    );
    await p.click("#demo");
    await p.getByText("Minor revision", { exact: true }).waitFor();
    assert.equal(await p.locator("article").count(), 4);
    if (process.env.DOCS) await p.screenshot({ path: "docs/en.png" });
    await p.click("#lang");
    await p.getByText("我的投稿", { exact: true }).waitFor();
    if (process.env.DOCS) await p.screenshot({ path: "docs/zh.png" });
    await p.click("#mask");
    await p.getByText("显示详情", { exact: true }).waitFor();
    const masked = await p.innerText("body");
    assert.doesNotMatch(
      masked,
      /EX-101|Field experiment|Journal of Example Research/,
    );
    await p.click("#mask");
    await p.click("#add");
    assert.deepEqual(await state(p), []);
    await p.click("#add");
    for (const [field, v] of Object.entries({
      id: "EX-121",
      journal: "Example Journal",
      status: "Required Reviews Completed",
      submitted: dateKey(),
      url: url + "?token=test",
    }))
      await p.fill("#" + field, v);
    await p.click("#save");
    assert.match(await p.innerText("#warn"), /网址/);
    await p.fill("#url", "");
    await p.click("#save");
    await p.locator("#editor").waitFor({ state: "hidden" });
    await p
      .locator("#papers")
      .getByText("审稿意见已齐", { exact: true })
      .waitFor();
    assert.equal((await state(p)).length, 1);
    await p.click(".expand");
    p.once("dialog", (d) => d.accept());
    await p.click(".danger");
    await until(p, (s) => !s.length);
    await p.click("#notice");
    if (process.env.DOCS) {
      await p.click("#noticeDemo");
      await p
        .locator("#pasteDialog")
        .screenshot({ path: "docs/notice-zh.png" });
    }
    await p.fill("#excerpt", "稿号：EX-112\n稿件编号：EX-115\n决定：小修");
    await p.click("#recognize");
    assert.match(await p.innerText("#result"), /冲突/);
    await p.fill(
      "#excerpt",
      "From: fictional@example.invalid\nDo not record any of this text\n稿件编号：EX-115\n决定：小修\n返修截止日：2099年5月30日",
    );
    await p.click("#recognize");
    await p.click("#result button");
    assert.equal(await p.inputValue("#id"), "EX-115");
    assert.equal(await p.inputValue("#due"), "2099-05-30");
    await p.fill("#journal", "Demo bulletin");
    await p.fill("#submitted", dateKey());
    await p.click("#save");
    await p.locator("#editor").waitFor({ state: "hidden" });
    assert.equal((await state(p))[0].history[0].by, "notice");
    assert.doesNotMatch(
      JSON.stringify(await state(p)),
      /fictional@example|Do not record/,
    );
    await p.click("#notice");
    await p.fill(
      "#excerpt",
      "Manuscript ID: EX-115\nStatus: Revision Submitted",
    );
    await p.click("#recognize");
    await p.locator("#result button").first().click();
    assert.equal(await p.inputValue("#due"), "");
    await p.click("#save");
    await p.locator("#editor").waitFor({ state: "hidden" });
    assert.equal((await state(p))[0].history.length, 2);
    await p.click(".expand");
    await p.getByText("登记修回新稿号", { exact: true }).first().click();
    await p.fill("#newID", "EX-115.R1");
    await p.check("#roundConfirm");
    await p.click("#saveRound");
    await p.locator("#roundDialog").waitFor({ state: "hidden" });
    const revised = (await state(p))[0];
    assert.equal(revised.id, "EX-115.R1");
    assert.equal(revised.history.length, 3);
    assert.equal(revised.history.at(-1).previousID, "EX-115");
    assert.equal(revised.auto, false);
    await p.click("#mask");
    await p.getByText("显示详情", { exact: true }).waitFor();
    await p.reload();
    await p.getByText("显示详情", { exact: true }).waitFor();
    assert.doesNotMatch(await p.innerText("body"), /EX-115|Demo bulletin/);
    await p.click("#mask");
    await p.click("#lang");
    await p.locator('html[lang="en"]').waitFor();
    await p.click("#notice");
    await p.click("#noticeDemo");
    if (process.env.DOCS)
      await p
        .locator("#pasteDialog")
        .screenshot({ path: "docs/notice-en.png" });
    await p.click("#recognize");
    await p.locator("#result button").first().waitFor();
    await p.keyboard.press("Escape");
    assert.equal(await p.inputValue("#excerpt"), "");
    assert.equal(visits, 0);
    console.log(
      "Original distribution passed without host grants. Language, masking, validation, manual record, deletion.",
    );
  } finally {
    await c.close();
  }
}
await dashboardTest();

// Simulate a grant on a single reserved hostname in an isolated temporary copy.
// Expose only the toolbar callback for testing and capture notifications locally.
async function networkTest(src) {
  const mf = join(src, "manifest.json");
  const manifest = JSON.parse(await readFile(mf, "utf8"));
  manifest.host_permissions = [
    "https://journal.example.invalid/*",
    "https://track.authorhub.elsevier.com/*",
  ];
  await writeFile(mf, JSON.stringify(manifest));
  const js = join(src, "service.js");
  const code = await readFile(js, "utf8");
  const patched = code
    .replace("api.action.onClicked.addListener(", "globalThis.testClick = (")
    .replace("api.notifications.create(", "globalThis.captureNotice(");
  await writeFile(
    js,
    "globalThis.notices=[];globalThis.captureNotice=async(kind,opts)=>globalThis.notices.push({kind,opts});\n" +
      patched,
  );
  const { c, p, w, view } = await launch(src);
  async function capture(keepOpen = false, target = url) {
    const portal = await c.newPage();
    await portal.goto(target);
    const opening = c.waitForEvent("page");
    await w.evaluate(async (u) => {
      const tab = (await chrome.tabs.query({})).find((t) => t.url === u);
      await globalThis.testClick(tab);
    }, target);
    const page = await opening;
    await page.waitForURL(view + "*");
    await page.waitForSelector("#capture .between button");
    assert.equal(
      await page.locator("#capture .between").count(),
      target === tracking ? 2 : 3,
    );
    assert.doesNotMatch(
      await page.innerText("#capture"),
      /Do not import|Not stored/,
    );
    if (keepOpen) return { portal, page };
    await portal.close();
    return page;
  }
  async function runAlarm() {
    await w.evaluate(async () => {
      const { paperwatch } = await chrome.storage.local.get("paperwatch");
      paperwatch.papers.forEach((p) => (p.next = Date.now() - 100));
      await chrome.storage.local.set({ paperwatch });
      await chrome.alarms.create("tracker", {
        when: Date.now() + 150,
        periodInMinutes: 15,
      });
    });
  }
  const notes = () => w.evaluate(() => globalThis.notices);
  try {
    for (const id of ["EX-12", "EX-123"]) {
      const page = await capture();
      await page
        .locator("#capture .between")
        .filter({ hasText: id + " ·" })
        .getByRole("button")
        .click();
      assert.equal(await page.inputValue("#url"), url);
      assert.equal(await page.inputValue("#id"), id);
      assert.equal(await page.inputValue("#title"), "");
      await page.fill("#journal", "Fictional Bulletin");
      await page.fill("#submitted", dateKey());
      if (id === "EX-12") await page.fill("#due", dateKey());
      await page.check("#auto");
      await page.click("#save");
      await page.locator("#editor").waitFor({ state: "hidden" });
      await page.close();
    }
    await p.bringToFront();
    const s = await state(p);
    assert.ok(
      s.length === 2 && s.every((p) => p.auto && p.history[0].by === "page"),
    );
    assert.equal(JSON.stringify(s).includes("Do not import"), false);
    assert.deepEqual(
      await w.evaluate(() => chrome.storage.session.get(null)),
      {},
    );
    const baseline = visits;
    pageHTML = table("With Editor", "Minor Revision");
    await runAlarm();
    const changed = await until(p, (s) => s.every((p) => p.attempt));

    assert.equal(visits, baseline + 1);
    const first = changed.find((t) => t.id === "EX-12"),
      second = changed.find((t) => t.id === "EX-123");
    assert.equal(first.history.length, 1);
    assert.ok(first.deadlineAlert);
    assert.equal(second.history.length, 2);
    assert.equal(second.history[1].text, "Minor Revision");
    assert.ok(second.unread);
    await wait(220);
    assert.deepEqual(
      (await notes()).map((n) => n.kind),
      ["due", "changed"],
    );
    assert.equal(await w.evaluate(() => chrome.action.getBadgeText({})), "2");
    console.log(
      "Scheduled grouped query, imported fields, ID isolation, due, badge and status alerts passed",
    );
    // Use a real dashboard button and a second page visit for an unchanged status.
    const row = p.locator("article").filter({ hasText: "EX-123" });
    await row.getByText("Check now", { exact: true }).click();
    const same = await until(
      p,
      (s) => s.find((x) => x.id === "EX-123").attempt > second.attempt,
    );
    assert.equal(same.find((x) => x.id === "EX-123").history.length, 2);
    assert.equal((await notes()).length, 2);
    // A lagging page cannot override an open revision request, even after an alert.
    pageHTML = table("With Editor", "Under Review");
    await row.getByText("Check now", { exact: true }).click();
    const stale = await until(p, (s) =>
      s.some((x) => x.problem === "verifyChange"),
    );
    const guarded = stale.find((x) => x.id === "EX-123");
    assert.equal(guarded.history.at(-1).text, "Minor Revision");
    assert.equal(guarded.auto, false);
    // One saved header mapping on the same URL must not affect the other record.
    await row.getByText("Edit / update", { exact: true }).click();
    await p.check("#auto");
    await p.locator("#headers summary").click();
    await p.fill("#idHeader", "Tracking code");
    await p.fill("#statusHeader", "Workflow phase");
    await p.click("#save");
    await p.locator("#editor").waitFor({ state: "hidden" });
    assert.deepEqual((await state(p)).find((t) => t.id === "EX-123").columns, [
      "Tracking code",
      "Workflow phase",
    ]);
    pageHTML =
      table("Accepted", "Rejected") +
      table("Rejected", "Unfamiliar wording")
        .replace("Manuscript Number", "Tracking code")
        .replace("Current Status", "Workflow phase");
    await runAlarm();
    const unknown = await until(p, (s) => s.every((x) => !x.auto));
    assert.equal(
      unknown.find((x) => x.id === "EX-12").history.at(-1).text,
      "Accepted",
    );
    const paused = unknown.find((x) => x.id === "EX-123");
    assert.equal(paused.problem, "unknown");
    assert.equal(paused.history.at(-1).text, "Minor Revision");
    pageHTML = '<input type="password">' + table("Rejected", "Rejected");
    await p.click("#lang");
    await p.getByText("我的投稿", { exact: true }).waitFor();
    await row.getByText("立即查询", { exact: true }).click();
    const login = await until(p, (s) => s.some((x) => x.problem === "login"));
    assert.equal(login.find((x) => x.id === "EX-123").history.length, 2);
    await wait(220);
    const notifications = await notes();
    assert.equal(notifications.at(-1).kind, "paused");
    assert.match(notifications.at(-1).opts.message, /暂停/);
    assert.doesNotMatch(
      JSON.stringify(notifications),
      /EX-12|Fictional|journal.example.invalid|Minor Revision/,
    );
    assert.equal(c.pages().filter((page) => page.url() === url).length, 0);
    // Bind only to the original document. No polling request, refresh, or persistent tab address.
    pageHTML = table("With Editor", "Under Review").replaceAll(
      "EX-12",
      "XW-42",
    );
    const { portal, page } = await capture(true);
    await page
      .locator("#capture .between")
      .filter({ hasText: "XW-42 ·" })
      .getByRole("button")
      .click();
    await page.fill("#url", "");
    await page.fill("#journal", "Fictional bulletin");
    await page.fill("#submitted", dateKey());
    await page.check("#live");
    await page.click("#save");
    await page.locator("#editor").waitFor({ state: "hidden" });
    await page.getByText("当前页跟踪中", { exact: true }).waitFor();
    const snapshot = visits;
    const original = (await state(p)).find((x) => x.id === "XW-42");
    assert.equal(original.url, "");
    assert.equal(original.auto, false);
    assert.doesNotMatch(
      JSON.stringify(original),
      /documentId|journal.example.invalid|tabId/,
    );
    await portal
      .locator("tr")
      .nth(1)
      .locator("td")
      .last()
      .evaluate((el) => (el.textContent = "Under Review"));
    await runAlarm();
    await until(p, (s) =>
      s.some(
        (x) => x.id === "XW-42" && x.history.at(-1).text === "Under Review",
      ),
    );
    assert.equal(visits, snapshot);
    await portal.evaluate(() => history.pushState({}, "", "/another-journal"));
    await portal
      .locator("tr")
      .nth(1)
      .locator("td")
      .last()
      .evaluate((el) => (el.textContent = "Rejected"));
    await runAlarm();
    const ended = await until(p, (s) =>
      s.some((x) => x.problem === "liveEnded"),
    );
    assert.equal(
      ended.find((x) => x.id === "XW-42").history.at(-1).text,
      "Under Review",
    );
    assert.deepEqual(
      await w.evaluate(() => chrome.storage.session.get(null)),
      {},
    );
    assert.equal(visits, snapshot);
    await portal.close();
    await page.close();
    console.log(
      "Open-tab observation passed. No reload, SPA navigation detached and no temporary identifiers persisted.",
    );
    pageHTML =
      "<main>Manuscript ID: TRK-001<br>Current status: Under Review<br>Review invitations sent: 3+<br>Review invitations accepted: 2<br>Reviews completed: <span id='reports'>0</span></main>";
    const one = await capture(true, tracking);
    await one.page
      .locator("#capture .between")
      .filter({ hasText: "TRK-001" })
      .getByRole("button")
      .click();
    assert.equal(await one.page.inputValue("#url"), "");
    assert.equal(await one.page.inputValue("#invitations"), "3+");
    await one.page.fill("#journal", "Example one-time view");
    await one.page.fill("#submitted", dateKey());
    await one.page.check("#live");
    await one.page.click("#save");
    await one.page.locator("#editor").waitFor({ state: "hidden" });
    const before = visits;
    await one.portal
      .locator("#reports")
      .evaluate((el) => (el.textContent = "1"));
    await runAlarm();
    const updated = await until(p, (s) =>
      s.some((x) => x.id === "TRK-001" && x.history[0].reviews?.length === 2),
    );
    const item = updated.find((x) => x.id === "TRK-001");
    assert.deepEqual(item.history[0].reviews[1].values, ["3+", "2", "1"]);
    assert.equal(item.unread, true);
    assert.equal(item.history.length, 1);
    assert.equal(item.auto, false);
    assert.equal(visits, before);
    assert.doesNotMatch(
      JSON.stringify(item),
      /authorhub|uuid|fictional-one-use/,
    );
    assert.doesNotMatch(
      JSON.stringify(await w.evaluate(() => chrome.storage.session.get(null))),
      /uuid|fictional-one-use/,
    );
    await one.page.close();
    await one.portal.close();
    console.log(
      "PASS private tracking view, live count change with no URL saved or reloaded",
    );
    console.log(
      "Manual online check, no duplicate notice, terminal state, unknown status, login pause, generic alerts and tab cleanup passed",
    );
  } finally {
    await c.close();
  }
}
const tmp = await mkdtemp(join(tmpdir(), "paperwatch-"));
try {
  const key = join(tmp, "ephemeral.key"),
    cert = join(tmp, "ephemeral.crt");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=journal.example.invalid",
      "-keyout",
      key,
      "-out",
      cert,
    ],
    { stdio: "ignore" },
  );
  const publicKey = new X509Certificate(await readFile(cert)).publicKey;
  testCert = createHash("sha256")
    .update(publicKey.export({ type: "spki", format: "der" }))
    .digest("base64");
  const server = createServer(
    { key: await readFile(key), cert: await readFile(cert) },
    (req, res) => {
      if (
        !(
          req.url === "/author" &&
          req.headers.host === "journal.example.invalid"
        ) &&
        !(
          req.url === "/?uuid=fictional-one-use" &&
          req.headers.host === "track.authorhub.elsevier.com"
        )
      ) {
        res.writeHead(404);
        res.end();
        return;
      }
      visits++;
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(pageHTML);
    },
  );
  const src = join(tmp, "src");
  await cp(resolve(process.env.TEST_SRC || "src"), src, { recursive: true });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  port = server.address().port;
  try {
    await networkTest(src);
  } finally {
    server.closeAllConnections();
    server.close();
  }
} finally {
  await rm(tmp, { recursive: true, force: true });
}
assert.deepEqual(errors, []);
assert.deepEqual(otherRequests, []);
console.log("Fictitious portal visits served over loopback HTTPS", visits);
