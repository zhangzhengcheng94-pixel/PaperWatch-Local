// No host grants, test credentials, publisher visits or persisted test profiles.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { dateKey } from "../src/model.js";
import { readPage } from "../src/extract.js";
import { portalFor } from "../src/portals.js";
import { decryptBackup } from "../src/transfer.js";

const src = resolve(process.env.TEST_SRC || "src");
const requests = [],
  errors = [];
const c = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  acceptDownloads: true,
  viewport: { width: 1220, height: 980 },
  args: [
    "--disable-extensions-except=" + src,
    "--load-extension=" + src,
    "--disable-background-networking",
  ],
});
try {
  c.setDefaultTimeout(7000);
  await c.route(/^https?:/, (r) => {
    requests.push(r.request().url());
    return r.abort();
  });
  const w = c.serviceWorkers()[0] || (await c.waitForEvent("serviceworker"));
  const example = await c.newPage();
  const url = "https://track.authorhub.elsevier.com/";
  const single = portalFor(url).rules;
  const detail =
    "<main>Manuscript number: Q-210<br>Current status: Under Review<br>Reviews completed: 1<br>Review invitations accepted: 2<br>Review invitations sent: 2+<br>Other fields must stay private</main>";
  await example.setContent(detail);
  const extract = async (rules = {}) =>
    example.evaluate(
      ({ read, rules }) => Function("return (" + read + ")")()([], rules),
      { read: readPage.toString(), rules },
    );
  assert.deepEqual((await extract(single)).rows, [
    { id: "Q-210", status: "Under Review", counts: ["2+", "2", "1"] },
  ]);
  assert.equal((await extract()).rows.length, 0);
  await example.setContent(
    detail.replace("</main>", "<br>Manuscript ID: Q-211</main>"),
  );
  assert.deepEqual((await extract(single)).rows, []);
  await example.setContent(detail + '<input type="password">');
  assert.equal((await extract(single)).problem, "login");
  const table =
    "<table><tr><th>稿号</th><th>当前状态</th><th>邀请审稿人数</th><th>同意审稿人数</th><th>已交报告</th></tr><tr><td>Q-11</td><td>外审中</td><td>4</td><td>3</td><td>1</td></tr></table>";
  await example.setContent(table.replace("已交报告", "已返回报告数"));
  assert.deepEqual((await extract()).rows[0].counts, ["4", "3", "1"]);
  await example.setContent(table.replace("已交报告", "Accepted"));
  assert.equal((await extract()).rows[0].counts, undefined);
  await example.setContent(
    "<dl><dt>Manuscript ID</dt><dd>E-1</dd><dt>Status</dt><dd>Under Review</dd><dt>Reviewers invited</dt><dd>3</dd><dt>Reviewers agreed</dt><dd>2</dd><dt>Reviews completed</dt><dd>0</dd></dl>",
  );
  assert.deepEqual((await extract()).rows[0].counts, ["3", "2", "0"]);
  await example.close();
  console.log(
    "PASS single-paper status, multi-ID refusal, login stop, review counts in Chinese tables and labelled cards",
  );
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  const view = new URL("dashboard.html", w.url()).href;
  await p.goto(view);
  await p.locator("#bulk").waitFor();
  if ((await p.getAttribute("html", "lang")) !== "zh-Hans")
    await p.click("#lang");
  await p.locator('html[lang="zh-Hans"]').waitFor();
  const state = () =>
    p.evaluate(
      async () => (await chrome.storage.local.get("paperwatch")).paperwatch,
    );
  const papers = async () => (await state()).papers;
  const today = dateKey(),
    day = (n) => {
      let d = new Date();
      d.setDate(d.getDate() + n);
      return dateKey(d);
    };
  const future = day(3);
  const input = [
    ["Example Studies", "TP-71", "Minor Revision", day(-42), future, "Study A"],
    ["Example Studies", "TP-72", "Under Review", day(-57), "", "Study B"],
    ["Example Findings", "TP-71", "Accepted", day(-71), "", "Study C"],
    ["Example Letters", "TP-73", "Major Revision", day(-31), "", "Study D"],
  ]
    .map((r) => r.join("\t"))
    .join("\n");
  await p.click("#bulk");
  await p.fill("#sheet", input + "\n" + input.split("\n")[0]);
  assert.equal(await p.isDisabled("#intakeSave"), true);
  assert.equal(await p.locator("#intakeRows .issue").count(), 1);
  await p.fill("#sheet", input);
  await p.click("#intakeSave");
  await p.locator("article").nth(3).waitFor();
  assert.equal((await papers()).length, 4);
  // A notification older than the saved revision must not silently erase its deadline.
  await p.click("#notice");
  await p.fill("#excerpt", "稿号：TP-71\n状态：Under Review");
  await p.click("#recognize");
  await p
    .locator("#result button")
    .filter({ hasText: "Example Studies" })
    .click();
  assert.equal(await p.isVisible("#conflict"), true);
  await p.click("#save");
  assert.equal(await p.isVisible("#editor"), true);
  assert.equal((await papers())[0].due, future);
  assert.equal((await papers())[0].history[0].text, "Minor Revision");
  await p.check("#confirmDecision");
  await p.fill("#status", "With Editor");
  assert.equal(await p.isChecked("#confirmDecision"), false);
  await p.keyboard.press("Escape");
  const refused = await p.evaluate(
    (p) =>
      chrome.runtime.sendMessage({
        op: "save",
        data: { ...p, status: "Under Review", due: "", fromNotice: true },
      }),
    (await papers())[0],
  );
  assert.equal(refused, "conflictPrompt");
  await p.click("#agenda .due");
  assert.equal(await p.locator("article").count(), 1);
  await p.click("#agenda .missing");
  assert.match(await p.innerText("#papers"), /Study D/);
  await p.click("#scope button");
  await p.selectOption("#layout", "journal");
  await p.locator(".journalHeading").first().waitFor();
  assert.equal(await p.locator(".journalHeading").count(), 3);
  const article = (title) => p.locator("article").filter({ hasText: title });
  const review = article("Study B");
  const openReview = async () =>
    review.locator(".toolbar button").first().click();
  await openReview();
  await p.click("#reviewFields summary");
  await p.fill("#invitations", "4");
  await p.fill("#agreements", "2");
  await p.fill("#reports", "3");
  await p.click("#save");
  assert.match(await p.innerText("#warn"), /计数/);
  await p.fill("#reports", "0");
  await p.click("#save");
  await review.locator(".progress").filter({ hasText: "同意审稿" }).waitFor();
  await openReview();
  await p.fill("#reports", "1");
  await p.click("#save");
  await review.locator(".progress").filter({ hasText: "上次" }).waitFor();
  assert.equal((await papers())[1].history.length, 1);
  assert.equal((await papers())[1].history[0].reviews.length, 2);
  await p.selectOption("#layout", "priority");
  await p.locator(".journalHeading").first().waitFor({ state: "hidden" });
  const end = article("Study C");
  await end.locator(".expand").click();
  await end.getByText("归档", { exact: true }).click();
  await end.waitFor({ state: "hidden" });
  assert.equal(
    (await papers()).find((r) => r.title === "Study C").archived,
    true,
  );
  await p.locator("#filters button").last().click();
  await end.getByText("移回看板", { exact: true }).click();
  await p.locator("article").nth(3).waitFor();
  await p.click("#guide");
  await p.selectOption("#threshold", "14");
  await p.keyboard.press("Escape");
  await p.locator("#agenda .quiet").filter({ hasText: "14" }).waitFor();
  await p.click("#theme");
  await p.locator("html[data-theme=light]").waitFor();
  await p.locator("#theme").filter({ hasText: "浅色" }).waitFor();
  await p.click("#theme");
  await p.locator("html[data-theme=dark]").waitFor();
  await p.reload();
  await p.locator("html[data-theme=dark]").waitFor();
  for (const width of [1280, 840, 620, 390]) {
    await p.setViewportSize({ width, height: 900 });
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
      "overflow at " + width,
    );
  }
  await p.setViewportSize({ width: 1220, height: 980 });
  const getDownload = async () => {
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      p.click("#dataRun"),
    ]);
    return readFile(await d.path());
  };
  await p.fill("#search", "Study B");
  await p.click("#dataTools");
  await p.click("#reportMode");
  const text = (await getDownload()).toString();
  assert.doesNotMatch(text, /Example|Study|TP-7|http/);
  assert.equal((text.match(/^## PW-/gm) || []).length, 1);
  assert.match(text, /4 \/ 2 \/ 1/);
  await p.fill("#search", "");
  const pass = "fictitious test-only passphrase";
  await p.click("#dataTools");
  await p.fill("#phrase", pass);
  await p.fill("#again", pass + "-");
  await p.click("#dataRun");
  assert.match(await p.innerText("#dataNote"), /相同/);
  await p.fill("#again", pass);
  const backup = await getDownload();
  const saved = await decryptBackup(new Uint8Array(backup), pass);
  assert.equal(saved.length, 4);
  assert.equal(await p.inputValue("#phrase"), "");
  const restore = async (secret) => {
    await p.setInputFiles("#backupFile", {
      name: "test.pwl",
      mimeType: "application/octet-stream",
      buffer: backup,
    });
    await p.fill("#phrase", secret);
    await p.click("#dataRun");
  };
  await p.click("#dataTools");
  await p.click("#restoreMode");
  await restore(pass);
  await p.locator("#dataNote").filter({ hasText: "跳过 4" }).waitFor();
  assert.equal(await p.isDisabled("#dataRun"), true);
  await p.keyboard.press("Escape");
  const original = await state();
  await p.evaluate(async () =>
    chrome.storage.local.set({ paperwatch: { lang: "zh", papers: [] } }),
  );
  await p.locator("#demo").waitFor();
  await p.click("#dataTools");
  await restore(pass + "?");
  await p.locator("#dataNote").filter({ hasText: "检查文件" }).waitFor();
  assert.equal((await papers()).length, 0);
  await restore(pass);
  await p.locator("#dataNote").filter({ hasText: "新增 4" }).waitFor();
  assert.equal((await papers()).length, 0);
  await p.click("#dataRun");
  await p.locator("article").nth(3).waitFor();
  const restored = await papers();
  assert.deepEqual(
    restored.map((p) => p.history),
    original.papers.map((p) => p.history),
  );
  assert.equal(restored[0].due, future);
  assert.equal(
    restored.every((p) => !p.url && !p.auto),
    true,
  );
  assert.equal(JSON.stringify(await state()).includes(pass), false);
  await p.click("#mask");
  await p.locator("#mask").filter({ hasText: "显示详情" }).waitFor();
  assert.equal(await p.isVisible("#dataTools"), false);
  assert.equal(await p.isVisible("#bulk"), false);
  assert.doesNotMatch(await p.innerText("body"), /Study|TP-7|Example|已交报告/);
  await p.click("#mask");
  await p.locator("#bulk").waitFor();
  console.log(
    "PASS spreadsheet validation, grouping, filters, archive, progress, theme, private report, encrypted export, preview, restore, mask",
  );
  const key = await p.evaluate(async () => {
    const k = crypto.randomUUID();
    await chrome.storage.session.set({
      [k]: {
        at: Date.now(),
        origin: "https://track.authorhub.elsevier.com",
        url: "",
        unsafe: true,
        rows: [
          { id: "TRK-55", status: "Under Review", counts: ["3+", "2", "0"] },
          { id: "TRK-56", status: "With Editor" },
        ],
      },
    });
    return k;
  });
  await p.goto(view + "#" + key);
  await p.reload();
  await p.click("#capture .primary");
  assert.equal(await p.isVisible("#keepField"), false);
  for (const cb of await p.locator('#intakeRows input[type="checkbox"]').all())
    await cb.check();
  await p.fill("#commonJournal", "Fictional Track");
  await p.fill("#commonDate", today);
  await p.click("#applyCommon");
  await p.click("#intakeSave");
  await p.locator("article").nth(5).waitFor();
  const now = await papers();
  assert.equal(now[0].portalKey, "track");
  assert.deepEqual(now[0].history[0].reviews[0].values, ["3+", "2", "0"]);
  assert.equal(now[0].url, "");
  assert.doesNotMatch(JSON.stringify(now), /https|uuid|authorhub/);
  assert.deepEqual(
    (await w.evaluate(() => chrome.permissions.getAll())).origins,
    [],
  );
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log(
    "PASS multi-row capture without link storage, no grants or external requests",
  );
} finally {
  await c.close();
}
