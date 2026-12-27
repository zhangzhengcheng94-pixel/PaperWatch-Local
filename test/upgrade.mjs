import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { mkdtemp, rm, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
// Provide an immutable earlier release ZIP as the first argument. Test only fresh profiles.
if (!process.argv[2])
  throw new Error("Pass the previous release ZIP as the first argument");
const previous = resolve(process.argv[2]);
const from = new Map([
  ["1b33e6a688f90fdaccaed91f2f751b35f599eae87f75e2757ade3dc4d1764aa2", "1.4.0"],
  ["ec52f2032abea825111df1ee8498aa96c32bbf4783107bf4260c40397c389c6b", "1.3.0"],
  ["bb46ec5e063274396c747a7b04373c2c64a8ab2615edb0272ec9032ece1e6e49", "1.2.0"],
  ["28dab7865277902fd291225baa2ed9cafa630e52ba2efee70c5c99c2fe9ea12d", "1.2.1"],
]).get(createHash("sha256").update(readFileSync(previous)).digest("hex"));
assert.ok(from);
const target = JSON.parse(readFileSync("src/manifest.json", "utf8")).version;
const root = await mkdtemp(join(tmpdir(), "pw-upgrade-")),
  src = join(root, "src"),
  profile = join(root, "profile");
const reqs = [];
let previousID, snapshot;
const loginURL = "https://journal.example.org/author";
const login =
  from === "1.4.0"
    ? {
        [loginURL]: {
          url: loginURL,
          origin: new URL(loginURL).origin,
          nonce: "fictional-nonce",
          locked: true,
          at: 0,
        },
      }
    : {};
try {
  await mkdir(src);
  for (const version of [from, target]) {
    execFileSync("unzip", [
      "-oq",
      version === from
        ? previous
        : resolve("dist/PaperWatch-Local-" + version + ".zip"),
      "-d",
      src,
    ]);
    const c = await chromium.launchPersistentContext(profile, {
      channel: "chromium",
      headless: true,
      args: [
        "--disable-extensions-except=" + src,
        "--load-extension=" + src,
        "--no-first-run",
      ],
    });
    try {
      c.setDefaultTimeout(9000);
      await c.route(/^https?:/, (r) => {
        reqs.push(r.request().url());
        return r.abort();
      });
      const id =
        previousID ||
        (c.serviceWorkers()[0] || (await c.waitForEvent("serviceworker")))
          .url()
          .split("/")[2];
      const p = await c.newPage();
      await p.goto("chrome-extension://" + id + "/dashboard.html");
      await p.waitForFunction(() => document.querySelector("h1").innerText);
      assert.equal(
        await p.evaluate(() => chrome.runtime.getManifest().version),
        version,
      );
      if (version === target)
        await p.waitForFunction(async () => {
          const registration = await navigator.serviceWorker.getRegistration();
          return (
            registration?.active?.scriptURL ===
              chrome.runtime.getURL(
                chrome.runtime.getManifest().background.service_worker,
              ) && registration.active.state === "activated"
          );
        });
      const read = () =>
        p.evaluate(
          async () =>
            (await chrome.storage.local.get("paperwatch")).paperwatch.papers,
        );
      if (version === from) {
        previousID = id;
        await p.click("#add");
        for (const [field, val] of Object.entries({
          journal: "Example Journal",
          id: "EX-541",
          status: "Minor Revision",
          submitted: "2026-01-02",
          due: "2099-12-21",
          title: "Fictional alias",
          ...(from === "1.4.0" ? { url: loginURL } : {}),
        }))
          await p.fill("#" + field, val);
        await p.click("#save");
        await p.locator("#editor").waitFor({ state: "hidden" });
        snapshot = await read();
        assert.equal(snapshot.length, 1);
        if (from === "1.4.0") {
          await p.evaluate(
            async ({ login, loginURL }) => {
              const { seal } = await import(chrome.runtime.getURL("vault.js"));
              const push = {};
              for (const id of ["server", "plus", "bark", "ntfy", "pushover"]) {
                await seal("push:" + id, ["retired-fixture"]);
                push[id] = {
                  active: true,
                  pending: ["due"],
                  events: ["changed", "due", "paused"],
                };
              }
              await seal("login:" + loginURL, {
                user: "fixture",
                password: "fixture",
                nonce: login[loginURL].nonce,
              });
              await chrome.storage.local.set({ links: { push, login } });
            },
            { login, loginURL },
          );
        }
        console.log("Old extension created a complete fictional record");
      } else {
        assert.equal(await p.evaluate(() => chrome.runtime.id), previousID);
        const fresh = await read();
        assert.deepEqual(fresh, snapshot);
        await p.getByText("Fictional alias", { exact: true }).waitFor();
        await p.click(".expand");
        assert.match(await p.innerText(".dates"), /2099-12-21/);
        assert.match(await p.innerText(".more"), /Minor Revision/);
        assert.equal(await p.locator("#stats").isVisible(), true);
        assert.equal(await p.locator("#export").isVisible(), true);
        assert.equal(await p.isVisible("#dataTools"), true);
        assert.equal(await p.isVisible("#connections"), true);
        await p.waitForFunction(async () =>
          Array.isArray(
            (
              await chrome.runtime.sendMessage({
                op: "connections",
                action: "list",
              })
            )?.history,
          ),
        );
        if (from === "1.4.0") {
          const cleared = await p.evaluate(async () => {
            const { unseal } = await import(chrome.runtime.getURL("vault.js"));
            return Promise.all(
              ["server", "plus", "bark", "ntfy", "pushover"].map((id) =>
                unseal("push:" + id).then(
                  () => false,
                  () => true,
                ),
              ),
            );
          });
          assert.ok(cleared.every(Boolean));
          assert.deepEqual(
            await p.evaluate(async (url) => {
              const { unseal } = await import(
                chrome.runtime.getURL("vault.js")
              );
              return unseal("login:" + url);
            }, loginURL),
            {
              user: "fixture",
              password: "fixture",
              nonce: login[loginURL].nonce,
            },
          );
          console.log(
            "Removed five legacy credentials and preserved the encrypted login and lock.",
          );
        }
        assert.deepEqual(
          await p.evaluate(() =>
            chrome.runtime.sendMessage({ op: "connections", action: "list" }),
          ),
          { push: {}, login, history: [] },
        );
        assert.deepEqual(
          (await p.evaluate(() => chrome.permissions.getAll())).origins,
          [],
        );
        console.log(
          "PASS",
          from,
          "→",
          target,
          "Same extension ID, exact stored record, deadline and history, updated worker, no enabled outbound alerts, no host grants.",
        );
      }
    } finally {
      await c.close();
    }
  }
  assert.deepEqual(reqs, []);
} finally {
  await rm(root, { recursive: true, force: true });
}
