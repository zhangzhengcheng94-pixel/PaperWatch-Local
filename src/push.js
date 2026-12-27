import { endpoint, validKey, kinds } from "./channels.js";
const encoder = new TextEncoder();
const encode = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
// Only signed, enumerated events cross the loopback boundary. Never send
// the pairing key, journal names, manuscript IDs, URLs or deadlines.
export async function localRequest(id, key, events, lang, operation = "post") {
  if (
    !validKey(key) ||
    !["phone", "wechat"].includes(id) ||
    !["post", "probe"].includes(operation)
  )
    throw new Error("invalid");
  const accepted =
    events.length === 1 && events[0] === "test"
      ? ["test"]
      : kinds.filter((k) => events.includes(k));
  if (operation === "post" && !accepted.length) throw new Error("event");
  const body = JSON.stringify({
    operation,
    channel: id,
    events: operation === "probe" ? [] : accepted,
    lang: lang === "zh" ? "zh" : "en",
    at: Date.now(),
    nonce: crypto.randomUUID(),
  });
  const signingKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = encode(
    await crypto.subtle.sign("HMAC", signingKey, encoder.encode(body)),
  );
  return {
    body,
    headers: { "Content-Type": "application/json", "X-PaperWatch": signature },
  };
}
export async function deliver(id, key, events, lang, operation = "post") {
  try {
    const options = await localRequest(id, key, events, lang, operation);
    const response = await fetch(endpoint + "/v1/event", {
      ...options,
      method: "POST",
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(12000),
    });
    if (response.status === 401) return "badPair";
    if (response.status === 429) return "limit";
    if (Number(response.headers.get("content-length")) > 4096)
      return "rejected";
    const reply = await response.json().catch(() => null);
    if (!response.ok)
      return reply?.code === "notReady" ? "notReady" : "rejected";
    return reply?.ok === true && reply?.channel === id ? "sent" : "rejected";
  } catch {
    return "network";
  }
}
