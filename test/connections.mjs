// The browser has a fresh profile and an isolated DNS map. Every test hostname
// resolves to a loopback-only HTTPS server. No publisher credentials or APIs.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:https";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { X509Certificate, createHash } from "node:crypto";
import { channels } from "../src/channels.js";
import { dateKey } from "../src/model.js";

const tmp = await mkdtemp(join(tmpdir(), "pw-links-"));
const src = join(tmp, "extension");

let server, context, page, worker;
const portal = "https://journal.example.org";
const hosts = channels
  .map((c) => new URL(c.origin).host)
  .concat("journal.example.org");
const form =
  '<form method="post" action="/session"><input name="username" type="text"><input type="password" name="pass"><button type="submit">Sign in</button></form>';
const requests = [],
  errors = [];
let visibleStatus = "Under Review",
  mode = "normal",
  signed = false,
  rejectPush = "",
  redirectPush = "",
  loginAttempts = 0;
const replies = {
  server: { code: 0, data: { errno: 0 } },
  plus: { code: 200 },
  bark: { code: 200 },
  ntfy: { event: "message", id: "fake" },
  pushover: { status: 1 },
};
const keys = {
  server: ["SCT" + "0".repeat(28)],
  plus: ["a".repeat(32)],
  bark: ["fixture-device-123456"],
  ntfy: ["test-topic-" + "x".repeat(18), "tk_sample_private"],
  pushover: ["u".repeat(30), "y".repeat(30)],
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (predicate) => {
  for (let i = 0; i < 110; i++) {
    if (await predicate()) return;
    await wait(100);
  }
  throw Error("Timed out in " + String(predicate));
};
let args;
async function launch() {
  context = await chromium.launchPersistentContext(join(tmp, "profile"), {
    channel: "chromium",
    headless: true,
    viewport: { width: 1000, height: 900 },
    args,
  });
  context.setDefaultTimeout(6500);
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  worker =
    context.serviceWorkers()[0] ||
    (await context.waitForEvent("serviceworker"));
  page = await context.newPage();
  await page.goto(new URL("dashboard.html", worker.url()).href);
  await page.waitForFunction(() => document.querySelector("h1").innerText);
}
const send = (msg) => page.evaluate((m) => chrome.runtime.sendMessage(m), msg);
const call = (action, id, params = {}) =>
  send({ op: "connections", action, id, ...params });
const links = () => call("list");
const check = () =>
  page.evaluate(async () =>
    chrome.runtime.sendMessage({
      op: "check",
      key: (
        await chrome.storage.local.get("paperwatch")
      ).paperwatch.papers.find((p) => p.id === "EX-541").key,
    }),
  );
try {
  const key = join(tmp, "loop.key"),
    cert = join(tmp, "loop.crt");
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
      "/CN=example.invalid",
      "-keyout",
      key,
      "-out",
      cert,
    ],
    { stdio: "ignore" },
  );
  const publicKey = new X509Certificate(await readFile(cert)).publicKey;
  const pin = createHash("sha256")
    .update(publicKey.export({ type: "spki", format: "der" }))
    .digest("base64");
  server = createServer(
    { key: await readFile(key), cert: await readFile(cert) },
    async (req, res) => {
      const host = req.headers.host;
      const c = channels.find((c) => new URL(c.origin).hostname === host);
      let body = "";
      for await (const chunk of req) body += chunk;
      if (req.url === "/favicon.ico") {
        res.writeHead(404);
        res.end();
        return;
      }
      if (c) {
        if (
          req.method !== "POST" ||
          req.headers.cookie ||
          req.headers.referer ||
          /EX-541|Secret Journal|private_title|test_account|test_password|journal\.example\.org/.test(
            body,
          )
        )
          errors.push("unsafe payload");
        requests.push({
          id: c.id,
          url: req.url,
          body,
          auth: req.headers.authorization,
        });
        if (c.id === redirectPush) {
          res.writeHead(307, { Location: portal + "/wrong" });
          res.end();
          return;
        }
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify(
            rejectPush === c.id
              ? {
                  code: 401,
                  status: 0,
                  message: "secret echo must stay out of storage",
                }
              : replies[c.id],
          ),
        );
        return;
      }
      if (host !== "journal.example.org") {
        errors.push("unexpected host");
        res.writeHead(404);
        res.end();
        return;
      }
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      const redirect = (path) => {
        res.writeHead(303, { Location: path });
        res.end();
      };
      if (req.url === "/session" && req.method === "POST") {
        loginAttempts++;
        if (body !== "username=test_account&pass=test_password")
          errors.push("unexpected credentials");
        signed = mode !== "bad";
        redirect(signed ? "/home" : "/login");
        return;
      }
      if (
        req.method !== "GET" ||
        !["/author", "/home", "/login", "/second"].includes(req.url)
      ) {
        errors.push("unexpected request " + req.url);
        res.writeHead(404);
        res.end();
        return;
      }
      if (req.url === "/home") {
        res.end("<p>Account</p>");
        return;
      }
      if (req.url === "/login") {
        res.end(
          "<title>Sign in</title>" +
            (mode === "mfa"
              ? form + '<input autocomplete="one-time-code">'
              : mode === "changed"
                ? form.replace("/session", "/session2")
                : mode === "challenge"
                  ? form + "<div id=captcha>Captcha</div>"
                  : form),
        );
        return;
      }
      if (!signed) {
        redirect("/login");
        return;
      }
      res.end(
        "<table><tr><th>Manuscript ID</th><th>Status</th></tr><tr><td>EX-541</td><td>" +
          visibleStatus +
          "</td></tr></table>",
      );
    },
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  await cp(resolve(process.env.TEST_SRC || "src"), src, { recursive: true });
  const manifestPath = join(src, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  assert.equal(manifest.host_permissions, undefined);
  manifest.host_permissions = hosts.map((host) => "https://" + host + "/*");
  await writeFile(manifestPath, JSON.stringify(manifest));
  // Only in the disposable build, expose the toolbar listener to the test driver
  // and mute native OS notifications. No routing or provider code is replaced.
  const file = join(src, "service.js");
  const js = await readFile(file, "utf8");
  assert.ok(js.includes("api.action.onClicked.addListener("));
  await writeFile(
    file,
    js
      .replace(
        "api.action.onClicked.addListener(",
        "api.action.onClicked.addListener(globalThis.toolbar=",
      )
      .replace("api.notifications.create(", "Promise.resolve("),
  );
  args = [
    "--disable-extensions-except=" + src,
    "--load-extension=" + src,
    "--disable-background-networking",
    "--no-proxy-server",
    "--host-resolver-rules=" +
      hosts
        .map((h) => "MAP " + h + " 127.0.0.1:" + port)
        .concat("MAP * ~NOTFOUND")
        .join(", "),
    "--ignore-certificate-errors-spki-list=" + pin,
  ];
  await launch();
  await send({ op: "lang", lang: "en" });
  const data = {
    url: portal + "/author",
    id: "EX-541",
    journal: "Secret Journal",
    title: "private_title",
    submitted: dateKey(),
    status: "Submitted",
    interval: 6,
    auto: true,
  };
  assert.equal(await send({ op: "save", data }), "saved");
  assert.deepEqual(await links(), { login: {}, push: {} });
  assert.equal(await check(), "paused");
  assert.equal(loginAttempts, 0);
  assert.deepEqual(requests, []);
  const nextURL = portal + "/second";
  assert.equal(
    await send({
      op: "save",
      data: {
        ...data,
        url: nextURL,
        id: "EX-543",
        journal: "Other Journal",
        auto: false,
      },
    }),
    "saved",
  );
  const login = await context.newPage();
  await login.goto(portal + "/login");
  const opened = context.waitForEvent("page");
  await worker.evaluate(async () => {
    const t = (await chrome.tabs.query({})).find((t) =>
      t.url?.endsWith("/login"),
    );
    await globalThis.toolbar(t);
  });
  page = await opened;
  await page.locator("#capture button").last().waitFor();
  await page.click("#connections");
  await page.selectOption("#bindURL", data.url);
  await page.fill("#bindUser", "test_account");
  await page.fill("#bindPassword", "test_password");
  await page.check("#bindConsent");
  await page.click("#bindSave");
  await until(async () => !!(await links()).login[data.url]);
  await page.locator("#linkStatus.good").waitFor();
  await page.selectOption("#bindURL", nextURL);
  await page.fill("#bindUser", "second_account");
  await page.fill("#bindPassword", "another_password");
  await page.check("#bindConsent");
  await page.click("#bindSave");
  await until(async () => !!(await links()).login[nextURL]);
  assert.equal(Object.keys((await links()).login).length, 2);
  await page.keyboard.press("Escape");
  await login.close();
  const secondKey = await page.evaluate(
    async () =>
      (await chrome.storage.local.get("paperwatch")).paperwatch.papers.find(
        (p) => p.id === "EX-543",
      ).key,
  );
  const result = await check();

  assert.equal(result, "changed");
  assert.equal(loginAttempts, 1);
  assert.equal((await links()).login[data.url].locked, false);
  assert.equal(await check(), "same");
  assert.equal(loginAttempts, 1);
  console.log(
    "PASS explicit toolbar binding, single sign-in, landing page, stable read and existing session",
  );
  signed = false;
  for (const variant of ["challenge", "mfa", "changed"]) {
    mode = variant;
    assert.equal(await check(), "paused");
    assert.equal(loginAttempts, 1);
  }
  assert.equal((await links()).login[data.url].locked, true);
  await page.locator("#connections.linkWarning").waitFor();
  await call("unlock", data.url);
  mode = "bad";
  assert.equal(await check(), "paused");
  assert.equal(loginAttempts, 2);
  assert.equal(await check(), "paused");
  assert.equal(loginAttempts, 2);
  assert.equal((await links()).login[data.url].locked, true);
  const second = await send({ op: "check", key: secondKey });
  assert.equal(second, "paused");
  assert.equal(loginAttempts, 2);
  assert.equal((await links()).login[nextURL].locked, false);
  await send({ op: "remove", key: secondKey });
  assert.ok(!(await links()).login[nextURL]);
  assert.ok((await links()).login[data.url].locked);
  console.log(
    "PASS two list bindings, same-origin lock across lists and independent credential deletion",
  );
  console.log(
    "PASS CAPTCHA, MFA, action drift, bad password and lock after one attempt",
  );
  await page.click("#connections");
  await page.click("#tabPush");
  await page.locator("#pushSave").waitFor();
  if (process.env.DOCS14)
    await page.locator("#linkDialog").screenshot({ path: "../push14.png" });
  await page.fill("#pushKey0", keys.server[0]);
  await page.click("#pushSave");
  await page.locator("#pushTest").waitFor();
  await page.click("#pushTest");
  await until(async () => !!(await links()).push.server?.last);
  assert.equal((await links()).push.server.last.status, "sent");
  await page.keyboard.press("Escape");
  const config = (id, events = ["changed", "paused", "due"], hours = null) =>
    call("save", id, { keys: keys[id], hours, events });
  for (const id of ["plus", "bark", "ntfy", "pushover"]) {
    assert.equal(await config(id), "saved");
    assert.equal(await call("test", id), "sent");
  }
  assert.equal(requests.length, 5);
  assert.equal(requests[0].url, "/" + keys.server[0] + ".send");
  assert.equal(requests[1].url, "/send");
  assert.equal(JSON.parse(requests[1].body).token, keys.plus[0]);
  assert.equal(requests[2].url, "/push");
  assert.equal(JSON.parse(requests[2].body).device_key, keys.bark[0]);
  assert.equal(requests[3].auth, "Bearer " + keys.ntfy[1]);
  assert.equal(requests[4].url, "/1/messages.json");
  assert.equal(
    new URLSearchParams(requests[4].body).get("user"),
    keys.pushover[1],
  );
  console.log(
    "PASS five independent TLS POST requests with correct paths, keys, response handling and generic messages",
  );
  const stored = () =>
    page.evaluate(async () =>
      JSON.stringify([
        await chrome.storage.local.get(null),
        await chrome.storage.session.get(null),
        await chrome.runtime.sendMessage({ op: "connections", action: "list" }),
      ]),
    );
  const safe = async () => {
    const s = await stored();
    for (const marker of [
      "test_account",
      "test_password",
      "secret echo",
      ...Object.values(keys).flat(),
    ])
      assert.equal(s.includes(marker), false);
  };
  await safe();
  const vault = () =>
    page.evaluate(async () => {
      const db = await new Promise((ok, no) => {
        const q = indexedDB.open("pw-connections");
        q.onsuccess = () => ok(q.result);
        q.onerror = no;
      });
      const all = await new Promise((ok, no) => {
        const req = db.transaction("items").objectStore("items").getAll();
        req.onsuccess = () => ok(req.result);
        req.onerror = no;
      });
      db.close();
      return all
        .map((x) =>
          x instanceof CryptoKey
            ? x.extractable
            : x.iv instanceof Uint8Array &&
                x.iv.length === 12 &&
                x.cipher instanceof ArrayBuffer
              ? "sealed"
              : "unexpected",
        )
        .sort();
    });
  assert.deepEqual(await vault(), [false, ...Array(6).fill("sealed")]);
  await context.close();
  await launch();
  assert.equal(await check(), "paused");
  assert.equal(loginAttempts, 2);
  assert.equal((await links()).login[data.url].locked, true);
  assert.equal(await call("test", "bark"), "sent");
  await call("unlock", data.url);
  mode = "normal";
  assert.equal(await check(), "same");
  assert.equal(loginAttempts, 3);
  console.log(
    "PASS non-extractable device key, encrypted items, restart, persistent sign-in lock and manual recovery",
  );
  const local = new Date();
  const now = local.getHours() * 60 + local.getMinutes();
  await config(
    "ntfy",
    ["changed", "due"],
    [(now + 1430) % 1440, (now + 90) % 1440],
  );
  await config("server", ["due"]);
  rejectPush = "plus";
  redirectPush = "bark";
  const before = requests.length;
  visibleStatus = "With Editor";
  assert.equal(await check(), "changed");
  assert.deepEqual(
    requests
      .slice(before)
      .map((r) => r.id)
      .sort(),
    ["bark", "plus", "pushover"],
  );
  const first = (await links()).push;
  assert.deepEqual(first.ntfy.pending, ["changed"]);
  assert.equal(first.plus.last.status, "rejected");
  await page.locator('#connections[data-target="plus"]').waitFor();
  assert.equal(first.bark.last.status, "network");
  assert.equal(first.pushover.last.status, "sent");
  await safe();
  rejectPush = redirectPush = "";
  for (const id of ["plus", "bark", "pushover"])
    assert.equal(await call("disable", id), "saved");
  assert.equal(await call("test", "plus"), "disabled");
  const old = requests.length;
  visibleStatus = "Major Revision";
  assert.equal(await check(), "changed");
  assert.equal(requests.length, old);
  const trigger = async (endQuiet = false) =>
    worker.evaluate(async (endQuiet) => {
      const { paperwatch, links } = await chrome.storage.local.get([
        "paperwatch",
        "links",
      ]);
      if (endQuiet) links.push.ntfy.hours = null;
      else
        paperwatch.papers[0].due = new Date(Date.now() + 36 * 3600000)
          .toISOString()
          .slice(0, 10);
      await chrome.storage.local.set({ links, paperwatch });
      await chrome.alarms.create("tracker", {
        when: Date.now() + 250,
        periodInMinutes: 15,
      });
    }, endQuiet);
  await trigger();
  await until(async () => (await links()).push.ntfy.pending.length === 2);
  await until(async () => (await links()).push.server.last?.status === "sent");
  assert.deepEqual(
    requests.slice(old).map((r) => r.id),
    ["server"],
  );
  await trigger(true);
  await until(async () => (await links()).push.ntfy.pending.length === 0);
  assert.deepEqual(
    requests.slice(old).map((r) => r.id),
    ["server", "ntfy"],
  );
  const message = JSON.parse(requests.at(-1).body).message;
  assert.equal(message.match(/activity/g).length, 1);
  assert.match(message, /deadlines/);
  await safe();
  console.log(
    "PASS channel filters, HTTP 200 API failure, redirect refusal, deadline event, quiet-hours digest and delivery isolation",
  );
  for (const c of channels) assert.equal(await call("drop", c.id), "saved");
  assert.deepEqual((await links()).push, {});
  assert.deepEqual(await vault(), [false, "sealed"]);
  const pk = await page.evaluate(
    async () =>
      (await chrome.storage.local.get("paperwatch")).paperwatch.papers[0].key,
  );
  assert.equal(await send({ op: "remove", key: pk }), "saved");
  assert.deepEqual((await links()).login, {});
  assert.deepEqual(await vault(), [false]);
  assert.deepEqual(errors, []);
  console.log(
    "PASS removal of provider keys and automatic deletion of unbound credentials",
  );
} finally {
  if (context) await context.close();
  if (server) {
    server.closeAllConnections();
    server.close();
  }
  await rm(tmp, { recursive: true, force: true });
}
