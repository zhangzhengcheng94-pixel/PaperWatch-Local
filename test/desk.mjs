// Test the built extension exactly as packaged. All data belongs to a temporary profile.
import { chromium } from "playwright";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { dateKey } from "../src/model.js";
import assert from "node:assert/strict";
const src = resolve(process.env.TEST_SRC || "src");
const requests = [],
  errors = [];
const c = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  acceptDownloads: true,
  viewport: { width: 1190, height: 980 },
  args: [
    "--disable-extensions-except=" + src,
    "--load-extension=" + src,
    "--disable-background-networking",
  ],
});
try {
  c.setDefaultTimeout(9000);
  await c.route(/^https?:/, (r) => {
    requests.push(r.request().url());
    return r.abort();
  });
  const w = c.serviceWorkers()[0] || (await c.waitForEvent("serviceworker"));
  const p = await c.newPage();
  p.on("pageerror", (err) => errors.push(err.message));
  await p.goto(new URL("dashboard.html", w.url()).href);
  await p.waitForFunction(() => document.querySelector("h1").innerText);
  const use = async (lang) => {
    if ((await p.getAttribute("html", "lang")) !== lang) await p.click("#lang");
    await p.locator('html[lang="' + lang + '"]').waitFor();
  };
  await use("en");
  await p.click("#demo");
  await p.click("#stats");
  assert.equal(await p.locator("#kpis strong").count(), 4);
  assert.equal(await p.isVisible("#batch"), false);
  assert.equal(await p.isVisible("#export"), false);
  assert.equal(await p.isVisible("#connections"), false);
  if (process.env.DOCS) await p.screenshot({ path: "docs/en.png" });
  await use("zh-Hans");
  if (process.env.DOCS) await p.screenshot({ path: "docs/zh.png" });
  await p.selectOption("#byJournal", "Methods Bulletin");
  assert.equal((await p.locator("#kpis strong").allTextContents())[3], "—");
  await p.click("#add");
  assert.equal(await p.isVisible("#connections"), true);
  await p.click("#connections");
  await p.locator("#pushSave").waitFor();
  await p.check("#quietEnabled");
  assert.equal(await p.locator("#linkChannel option").count(), 3);
  await p.selectOption("#linkChannel", "phone");
  await p.fill("#pairKey", "bad");
  await p.click("#pushSave");
  await p.locator("#linkStatus.bad").waitFor();
  assert.equal(
    await p.evaluate(() =>
      chrome.runtime.sendMessage({
        op: "connections",
        action: "save",
        id: "phone",
        key: "pw1_" + "x".repeat(43),
        events: ["due"],
        hours: null,
      }),
    ),
    "permission",
  );
  await p.click("#tabLogin");
  assert.equal(await p.locator("#bindPassword").count(), 0);
  await p.keyboard.press("Escape");
  await p.waitForFunction(
    () => !document.querySelector("#linkContent").childElementCount,
  );
  assert.equal(await p.locator("#linkContent *").count(), 0);
  assert.deepEqual(
    (await w.evaluate(() => chrome.permissions.getAll())).origins,
    [],
  );
  await p.click("#portals");
  assert.equal(await p.locator("#publisherList button").count(), 49);
  assert.equal(await p.locator("#publisherList section").count(), 63);
  await p.fill("#findPortal", "hotcrp");
  assert.equal(await p.locator("#publisherList section").count(), 1);
  await p.fill("#findPortal", "cbpt.cnki");
  assert.match(await p.innerText("#publisherList"), /CNKI/);
  await p.fill("#findPortal", "");
  await p.keyboard.press("Escape");
  const day = (add) => {
    const d = new Date();
    d.setDate(d.getDate() + add);
    return dateKey(d);
  };
  const records = [
    ["Fictional Letters", "XX-111", "Minor Revision", day(10)],
    ["Sample Weekly", "XX-112", "Major Revision", day(18)],
    ["Sample Weekly", "XX-113", "Rejected", ""],
    ["Fictional Letters", "XX-114", "Accepted", ""],
    ["Sample Weekly", "XX-115", "With Editor", ""],
  ];
  for (const [journal, id, status, due] of records) {
    const data = {
      id,
      journal,
      status,
      due,
      auto: false,
      interval: 6,
      title: "Fictional author project",
      url: "",
      submitted: day(-50),
    };
    assert.equal(
      await p.evaluate(
        (data) => chrome.runtime.sendMessage({ op: "save", data }),
        data,
      ),
      "saved",
    );
  }
  await p.waitForFunction(
    () => document.querySelectorAll("article").length === 5,
  );
  const picked = p.locator("article").filter({ hasText: "XX-115" });
  await picked.locator(".toolbar button").first().click();
  await p.click("#verifiedDates summary");
  await p.fill("#externalStart", day(-35));
  await p.fill("#externalEnd", day(-22));
  await p.click("#save");
  await p.locator("#editor").waitFor({ state: "hidden" });
  if (!(await p.isVisible("#metrics"))) await p.click("#stats");
  await p.locator("#verifiedDays").filter({ hasText: "13 天" }).waitFor();
  assert.match(await p.innerText("#verifiedDays"), /15 天/);
  assert.deepEqual(await p.locator("#kpis strong").allTextContents(), [
    "—",
    "—",
    "2",
    "50%",
  ]);
  await p.selectOption("#byJournal", "Sample Weekly");
  assert.equal((await p.locator("#kpis strong").allTextContents())[3], "0%");
  await p.selectOption("#byJournal", "");
  await p.click("#export");
  assert.equal(await p.locator("#events input").count(), 2);
  assert.equal(await p.isEnabled("#batch"), false);
  // A check completing in another tab must invalidate the export preview.
  let earlyDownload = false;
  const early = () => {
    earlyDownload = true;
  };
  p.on("download", early);
  const newDate = day(12);
  await p.evaluate(async (due) => {
    const { paperwatch } = await chrome.storage.local.get("paperwatch");
    const row = paperwatch.papers.find((p) => p.id === "XX-111");
    row.due = due;
    row.version++;
    await chrome.storage.local.set({ paperwatch });
  }, newDate);
  await p.click("#download");
  await p.locator("#events p").filter({ hasText: "记录已变化" }).waitFor();
  assert.ok((await p.innerText("#events")).includes(newDate));
  assert.equal(earlyDownload, false);
  p.off("download", early);
  await p.locator("#events input").last().uncheck();
  const save = async (count) => {
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      p.click("#download"),
    ]);
    assert.match(d.suggestedFilename(), /^PaperWatch-\d{4}-\d\d-\d\d\.ics$/);
    const bytes = await readFile(await d.path());
    const text = bytes.toString("utf8");
    assert.equal(text.match(/BEGIN:VEVENT/g).length, count);
    assert.doesNotMatch(
      text,
      /Fictional|Letters|XX-11|Sample|Weekly|title|http/i,
    );
    assert.equal(text.match(/BEGIN:VALARM/g).length, count * 4);
    if (process.env.ICS_TEST_DIR)
      await writeFile(
        resolve(process.env.ICS_TEST_DIR, "check-" + count + ".ics"),
        bytes,
      );
    return text;
  };
  const one = await save(1);
  assert.match(one, /SUMMARY:返修截止/);
  assert.ok(one.includes("DTSTART;VALUE=DATE:" + newDate.replaceAll("-", "")));
  await use("en");
  await p.click("#export");
  const both = await save(2);
  assert.match(both, /SUMMARY:Revision due/);
  assert.ok(both.includes(one.match(/UID:.*/)[0]));
  await p.click("#mask");
  await p.locator("#mask").filter({ hasText: "Show details" }).waitFor();
  assert.equal(await p.isVisible("#metrics"), false);
  assert.equal(await p.isVisible("#export"), false);
  assert.equal(await p.isVisible("#connections"), false);
  assert.doesNotMatch(
    await p.innerText("body"),
    /Fictional|Letters|XX-11|Weekly|PW-/,
  );
  await p.click("#mask");
  await p.locator("#mask").filter({ hasText: "Hide details" }).waitFor();
  await p.click("#stats");
  if (!(await p.isVisible("#metrics"))) await p.click("#stats");
  for (const width of [1280, 870, 620, 390]) {
    await p.setViewportSize({ width, height: 900 });
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
      "horizontal overflow at " + width,
    );
  }
  await p.click("#connections");
  await p.selectOption("#linkChannel", "wechat");
  await p.check("#quietEnabled");
  assert.equal(
    await p
      .locator("#linkDialog")
      .evaluate((d) => d.scrollWidth <= d.clientWidth),
    true,
  );
  await p.keyboard.press("Escape");
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log(
    "PASS bilingual statistics, journal filter, 49 links, calendar selection, anonymous downloads, masking, responsive widths, no external requests",
  );
} finally {
  await c.close();
}
