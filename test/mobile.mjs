// Separate temporary desktop and mobile profiles. No external network.
// Only Tencent's responses are simulated. Both real PaperWatch runtimes execute.
import { chromium } from "playwright";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const { start, newKey } = await import(
  pathToFileURL(
    resolve(process.env.TEST_COMPANION || "companion", "server.mjs"),
  )
);
const temp = await mkdtemp(join(tmpdir(), "pw-phone-"));
const key = newKey(),
  calls = [],
  errors = [];
let server, pc, phone;
try {
  const src = join(temp, "app");
  await cp(resolve(process.env.TEST_SRC || "src"), src, { recursive: true });
  const manifest = JSON.parse(
    await readFile(join(src, "manifest.json"), "utf8"),
  );
  assert.ok(!manifest.host_permissions);
  manifest.host_permissions = ["http://127.0.0.1/*"];
  await writeFile(join(src, "manifest.json"), JSON.stringify(manifest));
  const js = join(src, "service.js");
  await writeFile(
    js,
    (await readFile(js, "utf8")).replace(
      "api.notifications.create(",
      "Promise.resolve(",
    ),
  );
  const config = {
    enabled: true,
    appId: "fictionalID",
    appSecret: "fictionalSecret",
    openId: "testRecipient",
    templateId: "testTemplate",
    fields: { thing1: "event" },
  };
  server = await start({
    key,
    phoneAddress: "127.0.0.1",
    phonePort: 0,
    wechatConfig: config,
    request: async (url, opts) => {
      calls.push({ url, opts });
      return new Response(
        JSON.stringify(
          url.endsWith("stable_token")
            ? { access_token: "token_fixture", expires_in: 7200 }
            : { errcode: 0, msgid: 321 },
        ),
      );
    },
  });
  const args = [
    "--no-proxy-server",
    "--disable-background-networking",
    "--host-resolver-rules=EXCLUDE 127.0.0.1, MAP * ~NOTFOUND",
  ];
  pc = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [
      ...args,
      "--disable-extensions-except=" + src,
      "--load-extension=" + src,
    ],
  });
  phone = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const [p, m] = await Promise.all([pc.newPage(), phone.newPage()]);
  for (const tab of [p, m]) {
    tab.setDefaultTimeout(9500);
    tab.on("pageerror", (e) => errors.push(e.message));
    tab.on("request", (r) => {
      if (
        r.url().startsWith("http") &&
        new URL(r.url()).hostname !== "127.0.0.1"
      )
        errors.push("external");
    });
  }
  const worker =
    pc.serviceWorkers()[0] || (await pc.waitForEvent("serviceworker"));
  const url = new URL("dashboard.html", worker.url()).href;
  await p.goto(url);
  await p.locator("#connections").waitFor();
  await p.evaluate(() =>
    chrome.runtime.sendMessage({ op: "lang", lang: "zh" }),
  );
  await p.locator("html[lang=zh-Hans]").waitFor();
  await p.click("#connections");
  await p.selectOption("#linkChannel", "phone");
  await p.fill("#pairKey", "pw1_" + "0".repeat(43));
  await p.click("#pushSave");
  await p.locator("#linkStatus.bad").waitFor();
  assert.match(await p.innerText("#linkStatus"), /配对密钥无效/);
  await p.fill("#pairKey", key);
  await p.click("#pushSave");
  await p
    .locator("#linkStatus.bad")
    .filter({ hasText: "请先开启手机端" })
    .waitFor();
  await m.goto("http://127.0.0.1:" + server.phonePort + "/");
  await m.fill("#code", server.code);
  await m.click("#pair");
  await m.locator("#state.ready").waitFor();
  await p.fill("#pairKey", key);
  await p.click("#pushSave");
  await p.locator("#pushTest").waitFor();
  await p.click("#pushTest");
  await m.locator(".test").waitFor();
  assert.equal(calls.length, 0);
  await p.selectOption("#linkChannel", "wechat");
  await p.fill("#pairKey", key);
  await p.click("#pushSave");
  await p.locator("#pushTest").waitFor();
  assert.equal(calls.length, 0);
  await p.click("#pushTest");
  await p
    .locator("#linkStatus.good")
    .filter({ hasText: "微信接口已受理" })
    .waitFor();
  assert.equal(calls.length, 2);
  assert.ok(
    calls.every((c) => new URL(c.url).origin === "https://api.weixin.qq.com"),
  );
  await p.keyboard.press("Escape");
  const send = (msg) => p.evaluate((m) => chrome.runtime.sendMessage(m), msg);
  const data = await p.evaluate(() => {
    const day = (n) => {
      const d = new Date();
      d.setDate(d.getDate() + n);
      return [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0"),
      ].join("-");
    };
    return {
      id: "PW-91",
      journal: "Secret Journal",
      title: "fictional_title",
      status: "Minor Revision",
      submitted: day(-5),
      due: day(2),
      url: "",
      auto: false,
      interval: 6,
    };
  });
  assert.equal(await send({ op: "save", data }), "saved");
  await worker.evaluate(() =>
    chrome.alarms.create("tracker", {
      when: Date.now() + 300,
      periodInMinutes: 15,
    }),
  );
  await m.locator(".due").waitFor();
  assert.equal(calls.length, 3);
  assert.match(calls.at(-1).opts.body, /返修期限/);
  assert.doesNotMatch(
    JSON.stringify(calls),
    /PW-91|Secret Journal|fictional_title/,
  );
  assert.doesNotMatch(
    await m.innerText("body"),
    /PW-91|Secret Journal|fictional_title|pw1_/,
  );
  assert.ok(
    await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  const links = await send({ op: "connections", action: "list" });
  assert.ok(!JSON.stringify(links).includes(key));
  assert.ok(links.history.some((e) => e.kind === "due"));
  await p.click("#connections");
  await p.locator(".alertLine").first().waitFor();
  if (process.env.DOCS) {
    await p.locator("#linkDialog").screenshot({ path: "docs/center-zh.png" });
    await m.screenshot({ path: "docs/phone-zh.png" });
  }
  await m.reload();
  await m.locator(".due").waitFor();
  await m.click("#language");
  await m.locator("html[lang=en]").waitFor();
  await phone.setOffline(true);
  await m.click("#refresh");
  await m.locator("#state.offline").waitFor();
  await phone.setOffline(false);
  await m.click("#refresh");
  await m.locator("#state.ready").waitFor();
  m.on("dialog", (d) => d.accept());
  await m.click("#unpair");
  await m.locator("#pairing").waitFor();
  assert.equal(
    await send({ op: "connections", action: "test", id: "phone" }),
    "notReady",
  );
  assert.equal(
    await send({ op: "connections", action: "drop", id: "phone" }),
    "saved",
  );
  assert.equal(
    await send({ op: "connections", action: "drop", id: "wechat" }),
    "saved",
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS isolated extension → signed local companion → mobile browser + official WeChat mock, manual and deadline alerts, refresh, offline, privacy, unpair",
  );
} finally {
  if (pc) await pc.close();
  if (phone) await phone.close();
  if (server) await server.close();
  await rm(temp, { recursive: true, force: true });
}
