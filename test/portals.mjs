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
import { portalFor } from "../src/portals.js";
import { dateKey } from "../src/model.js";

const tmp = await mkdtemp(join(tmpdir(), "pw-portals-"));
const src = join(tmp, "extension");
const make = (row, id, cls) => (s) =>
  '<section class="' +
  row +
  '"><span class="' +
  id +
  '">EX-800</span><span class="' +
  cls +
  '">' +
  s +
  "</span><span>Other fields should never be imported</span></section>";
const table = (id, stage) => (value) =>
  "<table><tr><th>" +
  id +
  "</th><th>" +
  stage +
  "</th></tr><tr><td>EX-800</td><td>" +
  value +
  "</td></tr></table>";
const cases = [
  [
    "www.editorialmanager.com",
    "em",
    "Required Reviews Completed",
    (s) =>
      "<table><tr><th>Manuscript Num.</th><th>Current disposition</th></tr><tr><td>EX-80</td><td>Rejected</td></tr><tr><td>EX-800</td><td>" +
      s +
      "</td></tr></table>",
  ],
  [
    "link.springernature.com",
    "springer",
    "Editor selected",
    (s) =>
      '<div id="host"></div><script>document.getElementById("host").attachShadow({mode:"open"}).innerHTML=' +
      JSON.stringify(
        make("research-card", "submission-reference", "submission-stage")(s),
      ) +
      "</script>",
  ],
  [
    "authors.wiley.com",
    "wiley",
    "In screening",
    make("article-card", "article-id", "article-status"),
  ],
  [
    "ieee.submission.researchexchange.com",
    "ieee",
    "Awaiting Reviewer Scores",
    make("paper-card", "paper-id", "paper-status"),
  ],
  [
    "publish.acs.org",
    "acs",
    "Awaiting recommendation",
    make("manuscript-overview", "ms-id", "manuscript-stage"),
  ],
  [
    "susy.mdpi.com",
    "mdpi",
    "Pending review",
    make("manuscript", "manuscript_id", "manuscript_status"),
  ],
  [
    "mc.manuscriptcentral.com",
    "scholarone",
    "Awaiting AE Assignment",
    make("manuscriptRow", "msid", "statusText"),
  ],
  [
    "www.frontiersin.org",
    "frontiers",
    "Interactive review",
    make("review-forum", "article-reference", "review-phase"),
  ],
  [
    "rp.tandfonline.com",
    "tandf",
    "With Editor",
    table("Submission identifier", "Submission state"),
  ],
  [
    "peerj.com",
    "peerj",
    "Under Review",
    (s) =>
      "<table><tr><th>Submission ref</th><th>Article state</th><th>Review invitations sent</th><th>Review invitations accepted</th><th>Reviews completed</th></tr><tr><td>EX-800</td><td>" +
      s +
      "</td><td>3+</td><td>2</td><td>" +
      phase +
      "</td></tr></table>",
  ],
  [
    "cts.sciencemag.org",
    "science",
    "With Editor",
    table("MS #", "Current disposition"),
  ],
  [
    "authors.aps.org",
    "aps",
    "Under Review",
    (s) => "<main>Accession Code: EX-800<br>Status: " + s + "</main>",
  ],
  [
    "publishingsupport.iopscience.iop.org",
    "iop",
    "Under Review",
    table("Manuscript ref", "Article progress"),
  ],
  [
    "cmt3.research.microsoft.com",
    "cmt",
    "Accepted",
    table("Paper ID", "Paper decision"),
  ],
  ["easychair.org", "easychair", "Rejected", table("Submission #", "Decision")],
  [
    "openreview.net",
    "openreview",
    "Under Review",
    make("note-row", "note-number", "note-status"),
  ],
  [
    "www.scicloudcenter.com",
    "scicloud",
    "专家外审",
    table("稿件流水号", "当前审理阶段"),
  ],
  ["sample.cbpt.cnki.net", "cnki", "初审", table("文章号", "审稿进程")],
  [
    "sample.manuscriptcloud.com",
    "journalx",
    "待作者修回",
    table("稿件代码", "所处阶段"),
  ],
  [
    "sample.peerx-press.org",
    "aip",
    "With Editor",
    table("MS #", "Manuscript state"),
  ],
  [
    "sample.msubmit.net",
    "ejp",
    "Under Review",
    table("MS #", "Current manuscript stage"),
  ],
];
const domains = cases.map((c) => c[0]);
const hits = [],
  unexpected = [],
  errors = [];
let phase = 0,
  context,
  server;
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
    (req, res) => {
      const host = req.headers.host;
      const fixture = cases.find((c) => c[0] === host);
      if (!fixture || req.url !== "/author") {
        res.writeHead(404);
        res.end();
        return;
      }
      if (
        req.headers.cookie ||
        req.headers.authorization ||
        req.method !== "GET"
      )
        errors.push("unexpected credential or method");
      hits.push(host);
      const [, provider, status, render] = fixture;
      const html =
        phase && provider === "mdpi"
          ? render("Accepted") +
            '<div id="prompt"></div><script>document.getElementById("prompt").attachShadow({mode:"open"}).innerHTML=\'<input type="password">\'</script>'
          : render(phase && provider === "ieee" ? "Minor Revision" : status);
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(
        "<!doctype html><title>Fictional author portal</title><body>" +
          html +
          "</body>",
      );
    },
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  await cp(resolve(process.env.TEST_SRC || "src"), src, { recursive: true });
  const file = join(src, "manifest.json");
  const manifest = JSON.parse(await readFile(file, "utf8"));
  assert.equal(manifest.host_permissions, undefined);
  manifest.host_permissions = domains.map((h) => "https://" + h + "/*");
  await writeFile(file, JSON.stringify(manifest));
  // Only mute OS toasts in the temporary copy, leaving polling and readers intact.
  const js = join(src, "service.js");
  const service = await readFile(js, "utf8");
  assert.ok(service.includes("api.notifications.create("));
  await writeFile(
    js,
    service.replace("api.notifications.create(", "Promise.resolve("),
  );
  const rules = domains
    .map((h) => "MAP " + h + " 127.0.0.1:" + port)
    .concat("MAP * ~NOTFOUND")
    .join(", ");
  context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [
      "--disable-extensions-except=" + src,
      "--load-extension=" + src,
      "--disable-background-networking",
      "--no-proxy-server",
      "--host-resolver-rules=" + rules,
      "--ignore-certificate-errors-spki-list=" + pin,
    ],
  });
  context.setDefaultTimeout(9000);
  await context.route(/^https?:/, (r) => {
    const u = new URL(r.request().url());
    if (domains.includes(u.hostname) && u.pathname === "/author")
      return r.continue();
    if (!u.pathname.endsWith("/favicon.ico")) unexpected.push(u.hostname);
    return r.abort();
  });
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  const worker =
    context.serviceWorkers()[0] ||
    (await context.waitForEvent("serviceworker"));
  const dashboard = await context.newPage();
  await dashboard.goto(new URL("dashboard.html", worker.url()).href);
  await dashboard.waitForFunction(() => document.querySelector("h1").innerText);
  for (const [host, provider] of cases) {
    const url = "https://" + host + "/author";
    assert.equal(portalFor(url).key, provider);
    const data = {
      journal: "Example " + provider,
      id: "EX-800",
      title: "",
      submitted: dateKey(),
      interval: 6,
      auto: true,
      status: "Submitted",
      url,
    };
    assert.equal(
      await dashboard.evaluate(
        (data) => chrome.runtime.sendMessage({ op: "save", data }),
        data,
      ),
      "saved",
      host,
    );
  }
  assert.equal(hits.length, 0);
  await worker.evaluate(async () => {
    const { paperwatch } = await chrome.storage.local.get("paperwatch");
    paperwatch.papers.forEach((p) => (p.next = Date.now() - 100));
    await chrome.storage.local.set({ paperwatch });
    await chrome.alarms.create("tracker", {
      when: Date.now() + 300,
      periodInMinutes: 15,
    });
  });
  const read = () =>
    dashboard.evaluate(
      async () =>
        (await chrome.storage.local.get("paperwatch")).paperwatch.papers,
    );
  async function complete(attempt) {
    const limit = Date.now() + 70000;
    let state;
    while (Date.now() < limit) {
      state = await read();
      if (state.every((p) => p.version >= attempt)) return state;
      await new Promise((r) => setTimeout(r, 250));
    }
    throw new Error(
      "Checks timed out " +
        JSON.stringify(state.map((p) => [p.journal, p.problem, p.version])),
    );
  }
  // Six due URLs per alarm. Fast-forward further cycles only after the
  // previous six are committed, without making any of them due again.
  for (let done = 6; done < cases.length; done += 6) {
    const limit = Date.now() + 30000;
    while ((await read()).filter((p) => p.attempt).length < done) {
      assert.ok(Date.now() < limit, "alarm timed out");
      await new Promise((r) => setTimeout(r, 250));
    }
    await worker.evaluate(() =>
      chrome.alarms.create("tracker", {
        when: Date.now() + 500,
        periodInMinutes: 15,
      }),
    );
  }
  const first = await complete(2);
  assert.deepEqual(hits.slice().sort(), domains.slice().sort());
  for (const [host, , status] of cases) {
    const p = first.find((p) => p.url === "https://" + host + "/author");
    assert.equal(p.problem, "", host + " " + p.problem);
    assert.equal(p.history.at(-1).text, status, host);
    assert.equal(p.history.at(-1).by, "page");
    assert.equal(p.auto, !["Accepted", "Rejected"].includes(status));
    assert.ok(p.next > p.attempt);
    console.log("Alarm pass", host, status);
  }
  assert.doesNotMatch(JSON.stringify(first), /Other fields|EX-80"/);
  phase = 1;
  await dashboard.click("#batch");
  const limit = Date.now() + 60000;
  while ((await read()).some((p) => p.auto && p.version < 3)) {
    assert.ok(Date.now() < limit, "batch timed out");
    await new Promise((r) => setTimeout(r, 250));
  }
  const next = await read();
  assert.equal(next.filter((p) => p.version === 3).length, cases.length - 2);
  for (const p of next) {
    if (p.journal === "Example mdpi") {
      assert.equal(p.problem, "login");
      assert.equal(p.auto, false);
      assert.equal(p.history.at(-1).text, "Pending review");
    } else if (p.journal === "Example ieee") {
      assert.equal(p.history.at(-1).text, "Minor Revision");
      assert.equal(p.history.length, 3);
    } else if (p.journal === "Example peerj") {
      assert.equal(p.history.length, 2);
      assert.deepEqual(
        p.history.at(-1).reviews.map((r) => r.values),
        [
          ["3+", "2", "0"],
          ["3+", "2", "1"],
        ],
      );
      assert.equal(p.history.at(-1).text, "Under Review");
    } else assert.equal(p.history.length, 2);
  }
  assert.equal(hits.length, cases.length + first.filter((p) => p.auto).length);
  assert.deepEqual(unexpected, []);
  assert.deepEqual(errors, []);
  assert.equal(
    context.pages().filter((p) => p.url().endsWith("/author")).length,
    0,
  );
  console.log(
    "PASS",
    cases.length,
    "isolated synthetic sites,",
    hits.length,
    "loopback GETs, same ID across journals, login pause, batch, history and tab cleanup.",
  );
} finally {
  if (context) await context.close();
  if (server) {
    server.closeAllConnections();
    server.close();
  }
  await rm(tmp, { recursive: true, force: true });
}
