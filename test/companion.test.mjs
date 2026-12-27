import { test } from "node:test";
import assert from "node:assert/strict";
import { start, newKey } from "../companion/server.mjs";
import { localRequest } from "../src/push.js";
import { wechat } from "../companion/wechat.mjs";
const config = {
  enabled: true,
  appId: "exampleId",
  appSecret: "secret_fixture",
  openId: "fixtureRecipient",
  templateId: "fixtureTemplate",
  fields: { thing1: "event", time2: "time", thing3: "app" },
};
const response = (data) => new Response(JSON.stringify(data), { status: 200 });
test("WeChat official token and template requests, cached credentials, no redirects", async () => {
  const calls = [];
  const send = wechat(config, async (url, opts) => {
    calls.push({ url, opts });
    return url.endsWith("stable_token")
      ? response({ access_token: "token_fixture", expires_in: 7200 })
      : response({ errcode: 0, msgid: 789 });
  });
  assert.equal(await send(["changed"]), true);
  assert.equal(await send(["due", "changed"]), true);
  assert.equal(calls.length, 3);
  assert.deepEqual(
    calls.map((c) => new URL(c.url).hostname),
    Array(3).fill("api.weixin.qq.com"),
  );
  assert.equal(calls[0].url, "https://api.weixin.qq.com/cgi-bin/stable_token");
  assert.equal(
    calls[1].url,
    "https://api.weixin.qq.com/cgi-bin/message/template/send?access_token=token_fixture",
  );
  assert.deepEqual(JSON.parse(calls[0].opts.body), {
    appid: config.appId,
    secret: config.appSecret,
    grant_type: "client_credential",
    force_refresh: false,
  });
  assert.ok(
    calls.every((c) => c.opts.redirect === "error" && c.opts.method === "POST"),
  );
  const payload = JSON.parse(calls[1].opts.body);
  assert.equal(payload.touser, config.openId);
  assert.equal(payload.template_id, config.templateId);
  assert.equal(payload.data.thing1.value, "投稿进度有更新");
  assert.equal(payload.data.thing3.value, "PaperWatch");
  assert.match(payload.data.time2.value, /^\d{4}-\d{2}-\d{2} \d\d:\d\d$/);
  assert.doesNotMatch(calls[1].opts.body, /secret_fixture|https?:/);
});
test("No service account by default, no retries or response leakage on failure", async () => {
  assert.equal(wechat(), null);
  assert.equal(wechat({ enabled: false }), null);
  assert.equal(wechat({ ...config, enabled: "false" }), null);
  assert.throws(() => wechat({ enabled: true }));
  let times = 0;
  const send = wechat(config, async (url) => {
    times++;
    if (url.endsWith("stable_token"))
      return response({ access_token: "test", expires_in: 7200 });
    return response({ errcode: 40014, errmsg: "sensitive" });
  });
  assert.equal(await send(["test"]), false);
  assert.equal(times, 2);
  assert.equal(await send(["changed"]), false);
  assert.equal(times, 4);
});
test("Receiver rejects stale or signed-again events and ignores unconfigured phone or WeChat", async (t) => {
  const key = newKey(),
    server = await start({ key, port: 0 });
  t.after(() => server.close());
  const post = (opt) =>
    fetch("http://127.0.0.1:" + server.localPort + "/v1/event", {
      method: "POST",
      ...opt,
    });
  const original = await localRequest("phone", key, ["test"], "en");
  const clock = Date.now;
  try {
    Date.now = () => clock() + 96000;
    assert.equal((await post(original)).status, 400);
  } finally {
    Date.now = clock;
  }
  assert.equal(
    (await post({ ...original, body: original.body.replace("test", "due") }))
      .status,
    401,
  );
  assert.equal(
    (await post(await localRequest("phone", newKey(), ["due"], "zh"))).status,
    401,
  );
  assert.equal((await (await post(original)).json()).code, "notReady");
  assert.equal((await post(original)).status, 409);
  assert.equal(
    (
      await (
        await post(await localRequest("wechat", key, ["test"], "zh"))
      ).json()
    ).code,
    "notReady",
  );
  assert.equal(
    (
      await post({
        ...original,
        headers: { ...original.headers, Origin: "https://site.example" },
      })
    ).status,
    403,
  );
  assert.equal(server.phonePort, undefined);
});
test("Mobile code expires, limited guesses, read-only pairing and maximum 50 records", async (t) => {
  const key = newKey(),
    server = await start({
      key,
      port: 0,
      phoneAddress: "127.0.0.1",
      phonePort: 0,
    });
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.phonePort;
  const pair = (code) =>
    fetch(base + "/pair", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
  const clock = Date.now;
  try {
    Date.now = () => clock() + 610000;
    assert.equal((await pair(server.code)).status, 403);
  } finally {
    Date.now = clock;
  }
  assert.equal((await fetch(base + "/alerts")).status, 401);
  const { token } = await (await pair(server.code)).json();
  assert.ok(token);
  assert.equal((await pair(server.code)).status, 403);
  const headers = { Authorization: "Bearer " + token };
  assert.equal(
    (await fetch(base + "/v1/event", { method: "POST", headers })).status,
    404,
  );
  for (let i = 0; i < 55; i++) {
    const result = await fetch(
      "http://127.0.0.1:" + server.localPort + "/v1/event",
      { method: "POST", ...(await localRequest("phone", key, ["due"], "en")) },
    );
    assert.equal(result.status, 200);
  }
  const { items } = await (await fetch(base + "/alerts", { headers })).json();
  assert.equal(items.length, 50);
  assert.deepEqual(Object.keys(items[0]).sort(), ["at", "events", "id"]);
  assert.equal(
    (await fetch(base + "/unpair", { method: "POST", headers })).status,
    200,
  );
  assert.equal((await fetch(base + "/alerts", { headers })).status, 401);
  const other = await start({
    key,
    port: 0,
    phoneAddress: "127.0.0.1",
    phonePort: 0,
  });
  t.after(() => other.close());
  for (let i = 0; i < 7; i++) {
    const r = await fetch("http://127.0.0.1:" + other.phonePort + "/pair", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: i === 6 ? other.code : "wrong" }),
    });
    assert.equal(r.status, 403);
  }
});

test("A WeChat response must contain a message ID and a success code", async () => {
  for (const result of [
    { errcode: 0 },
    { errcode: 0, msgid: "" },
    { errcode: 42001, msgid: 1234 },
  ]) {
    const send = wechat(config, async (url) =>
      response(
        url.endsWith("stable_token")
          ? { access_token: "test", expires_in: 7200 }
          : result,
      ),
    );
    assert.equal(await send(["test"]), false);
  }
});
