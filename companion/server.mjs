// No runtime packages. The signed desktop receiver listens on loopback only.
// The optional phone listener serves a fixed read-only UI on a separate port.
import { createServer as http } from "node:http";
import { createServer as https } from "node:https";
import {
  randomBytes,
  randomInt,
  createHmac,
  timingSafeEqual,
  randomUUID,
} from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { wechat } from "./wechat.mjs";
const events = ["changed", "due", "paused", "test"];
export const newKey = () => "pw1_" + randomBytes(32).toString("base64url");
const equal = (a, b) =>
  typeof a === "string" &&
  typeof b === "string" &&
  Buffer.byteLength(a) === Buffer.byteLength(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
const send = (res, code, data) => {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
};
const files = new Map([
  ["/", ["index.html", "text/html"]],
  ["/phone.css", ["phone.css", "text/css"]],
  ["/phone.js", ["phone.js", "text/javascript"]],
  ["/icon.png", ["icon.png", "image/png"]],
]);
const fail = (res, code = 400) => send(res, code, { ok: false });
const headers = (res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; object-src 'none'",
  );
};
async function body(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""))
    throw new Error("type");
  let text = "";
  for await (const buf of req) {
    text += buf.toString();
    if (text.length > 2048) throw new Error("size");
  }
  return text;
}
function valid(v) {
  const { operation, channel, events: types, lang, at, nonce } = v;
  return (
    Object.keys(v).length === 6 &&
    ["post", "probe"].includes(operation) &&
    ["phone", "wechat"].includes(channel) &&
    ["zh", "en"].includes(lang) &&
    Number.isSafeInteger(at) &&
    Math.abs(Date.now() - at) <= 90000 &&
    typeof nonce === "string" &&
    /^[0-9a-f-]{36}$/.test(nonce) &&
    Array.isArray(types) &&
    types.every((t) => events.includes(t)) &&
    new Set(types).size === types.length &&
    (operation === "probe"
      ? types.length === 0
      : types.length > 0 && (types.length === 1 || !types.includes("test")))
  );
}
async function listen(address, port, cert, handle) {
  const handler = (req, res) => {
    headers(res);
    if (
      req.headers.host !== address + ":" + srv.address().port &&
      !(cert?.host && req.headers.host === cert.host + ":" + srv.address().port)
    )
      return fail(res, 403);
    handle(req, res).catch(() => {
      if (!res.headersSent) fail(res);
      else res.end();
    });
  };
  const srv = cert
    ? https({ key: cert.key, cert: cert.cert }, handler)
    : http(handler);
  srv.requestTimeout = 15000;
  srv.headersTimeout = 8000;
  srv.maxConnections = 24;
  srv.listen(port, address);
  await once(srv, "listening");
  return srv;
}
export async function start({
  key,
  port = 17683,
  phoneAddress,
  phonePort = 17684,
  cert,
  wechatConfig,
  request,
}) {
  if (!/^pw1_[A-Za-z0-9_-]{43}$/.test(key)) throw new Error("badKey");
  const notifyWechat = wechat(wechatConfig, request);
  const used = new Map(),
    history = [];
  const code = String(randomInt(1000000000, 10000000000)),
    expires = Date.now() + 600000;
  let token = "",
    tries = 0,
    phone;
  const local = await listen("127.0.0.1", port, null, async (req, res) => {
    if (req.method !== "POST" || req.url !== "/v1/event") return fail(res, 404);
    if (
      req.headers.origin &&
      !/^chrome-extension:\/\/[a-p]{32}$/.test(req.headers.origin)
    )
      return fail(res, 403);
    const raw = await body(req);
    const expected = createHmac("sha256", key).update(raw).digest("base64url");
    if (!equal(req.headers["x-paperwatch"], expected)) return fail(res, 401);
    const msg = JSON.parse(raw);
    if (!valid(msg)) return fail(res);
    const { channel, nonce, events, operation } = msg;
    for (const [id, value] of used)
      if (Date.now() - value > 180000) used.delete(id);
    if (used.has(nonce)) return fail(res, 409);
    if (used.size >= 240) return fail(res, 429);
    used.set(nonce, Date.now());
    if (!(channel === "phone" ? phone && token : notifyWechat))
      return send(res, 409, { ok: false, code: "notReady" });
    if (operation === "post") {
      if (channel === "phone") {
        history.unshift({ events, at: Date.now(), id: randomUUID() });
        if (history.length > 50) history.pop();
      } else if (!(await notifyWechat(events))) return fail(res, 502);
    }
    send(res, 200, { ok: true, channel });
  });
  try {
    if (phoneAddress)
      phone = await listen(phoneAddress, phonePort, cert, async (req, res) => {
        if (req.method === "GET" && files.has(req.url)) {
          const [file, type] = files.get(req.url);
          const bytes = readFileSync(
            new URL("./phone/" + file, import.meta.url),
          );
          res.writeHead(200, { "Content-Type": type });
          res.end(bytes);
          return;
        }
        if (
          req.headers.origin &&
          req.headers.origin !==
            (cert ? "https://" : "http://") + req.headers.host
        )
          return fail(res, 403);
        if (req.method === "POST" && req.url === "/pair") {
          if (token || Date.now() > expires || tries >= 6)
            return fail(res, 403);
          const answer = JSON.parse(await body(req));
          if (
            token ||
            Date.now() > expires ||
            tries++ >= 6 ||
            !equal(answer.code, code)
          )
            return fail(res, 403);
          token = randomBytes(32).toString("base64url");
          return send(res, 200, { token });
        }
        if (!token || !equal(req.headers.authorization, "Bearer " + token))
          return fail(res, 401);
        if (req.method === "GET" && req.url === "/alerts")
          return send(res, 200, { items: history });
        if (req.method === "POST" && req.url === "/unpair") {
          history.length = 0;
          token = "";
          tries = 6;
          return send(res, 200, { ok: true });
        }
        return fail(res, 404);
      });
  } catch (e) {
    local.close();
    throw e;
  }
  return {
    code,
    localPort: local.address().port,
    phonePort: phone?.address().port,
    close: () =>
      Promise.all(
        [local, phone].filter(Boolean).map(
          (s) =>
            new Promise((resolve) => {
              s.close(resolve);
              s.closeAllConnections();
            }),
        ),
      ),
  };
}
