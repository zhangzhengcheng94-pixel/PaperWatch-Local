// Contract tests for the actual packaged extractor. No network, no live records.
import { chromium } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const runtime = (file) =>
  import(pathToFileURL(resolve(process.env.TEST_SRC || "src", file)));
const { portals } = await runtime("portals.js");
const { stage, matching } = await runtime("model.js");
const { readPage } = await runtime("extract.js");
const { loginForm } = await runtime("login.js");
const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--disable-background-networking",
    "--host-resolver-rules=MAP * ~NOTFOUND",
  ],
});
try {
  const p = await browser.newPage();
  await p.route("**/*", (r) =>
    r.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<html><body></body></html>",
    }),
  );
  await p.goto("https://portal.example.org/login");
  const extract = async (key, html) => {
    await p.setContent(html);
    return p.evaluate(
      ({ fn, rules }) => Function("return (" + fn + ")")()([], rules),
      { fn: String(readPage), rules: portals.find((r) => r.key === key).rules },
    );
  };
  for (const portal of portals) {
    const { key, rules } = portal;
    const id = rules.idLabels[0],
      state = rules.statusLabels[0];
    const card = (n, s) =>
      '<article><span data-label="' +
      id +
      '">' +
      n +
      '</span><span data-label="' +
      state +
      '">' +
      s +
      "</span></article>";
    const html = card("ID-561", "With Editor") + card("ID-56", "Under Review");
    const rows = (await extract(key, html)).rows;
    assert.equal(matching(rows, "ID-56"), "Under Review", key);
    assert.equal(matching(rows, "ID-561"), "With Editor", key);
    assert.equal(
      matching(
        (await extract(key, html + card("ID-56", "Accepted"))).rows,
        "ID-56",
      ),
      null,
      key,
    );
    assert.equal(
      (await extract(key, html + "<input type=password>")).problem,
      "login",
      key,
    );
    assert.equal((await extract(key, card("ID-56", ""))).rows.length, 0, key);
  }
  assert.equal(
    (
      await extract(
        "hotcrp",
        '<table><tr class="pl"><td class="pl_id">#174</td><td class="pl_status">Accepted for oral presentation</td></tr></table>',
      )
    ).rows[0].id,
    "174",
  );
  assert.equal(
    stage("Accepted for oral presentation", "https://demo.hotcrp.com/"),
    "accepted",
  );
  assert.equal(stage("Not accepted", "https://edas.info/"), "rejected");
  assert.equal(stage("Not accepted"), "other");
  assert.equal(
    (
      await extract(
        "ojs",
        '<section class="pkpListPanelItem--submission"><span class="pkpListPanelItem--submission__id">#432</span><span class="pkpListPanelItem--submission__stage">Review</span></section>',
      )
    ).rows[0].id,
    "432",
  );
  assert.equal(
    stage("Review", "https://example.org/authorDashboard/submission/432"),
    "review",
  );
  console.log(
    "PASS",
    portals.length,
    "card profiles, similar and duplicate IDs, missing states, login stops, OJS and HotCRP structures",
  );
  const form =
    '<form action="/login" method=post><input name="email" type="email"><input name="passwd" type="password"><button>登录</button></form>';
  const inspect = async (html) => {
    await p.setContent(html);
    return p.evaluate(
      ({ fn }) => Function("return (" + fn + ")")()(location.origin),
      { fn: String(loginForm) },
    );
  };
  const pin = await inspect(form);
  assert.equal(pin.caption, "登录");
  assert.equal(
    (await inspect(form.replace("/login", "/login?next=%2Fauthor"))).returnPath,
    "/author",
  );
  for (const action of [
    "/login?next=//danger.example",
    "/login?token=hidden",
    "/login?next=https://elsewhere.example",
    "https://elsewhere.example/login",
    "/approve",
    "/upload",
    "/signin/withdraw",
    "/payment",
    "/logout",
    "/sso/login",
    "/login/reset",
    "http://portal.example.org/login",
  ]) {
    assert.equal(await inspect(form.replace("/login", action)), null, action);
  }
  for (const variant of [
    form.replace("post", "get"),
    form + form,
    form + "<iframe></iframe>",
    form.replace("<button>", "<button formaction='/other'>"),
    form.replace("登录", "Submit"),
    form.replace("email", "other"),
    form.replace('type="password"', 'type="password" hidden'),
    form + '<input autocomplete="one-time-code">',
    form + "<div>验证码</div>",
    form.replace("passwd", "password") + "<input type=password>",
    form.replace("<button>", "<input type=text><button>"),
  ])
    assert.equal(await inspect(variant), null, variant);
  console.log(
    "PASS sign-in inspection refuses unapproved actions, non-HTTPS, cross-origin, ambiguous fields, OTP and challenges",
  );
} finally {
  await browser.close();
}
