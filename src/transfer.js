// Portable records, not a copy of extension storage. Rebuild each level from
// permitted fields. Neither site access nor an automatic visit can be imported.
import {
  candidate,
  cleanID,
  columnPair,
  dateKey,
  finished,
  formatID,
  normalize,
  stage,
  validDate,
  validReviewDates,
} from "./model.js";
import { contextURL, portalFor, portals } from "./portals.js";
import { counts } from "./reviews.js";

export const maxBytes = 10 * 1024 * 1024;
const encoder = new TextEncoder();
const magic = encoder.encode("PWL1");
const requireValue = (test) => {
  if (!test) throw new Error("invalidBackup");
};
const validText = (s, n) =>
  typeof s === "string" && s.length <= n && !/[\u0000-\u001f]/.test(s);
const timestamp = (at) =>
  Number.isSafeInteger(at) && at > 0 && at <= 253402300799999;
const idOK = (id) => !!id && cleanID(id) === id;
function observation(row) {
  requireValue(
    row &&
      validText(row.text, 110) &&
      candidate(row.text) &&
      timestamp(row.at) &&
      ["page", "manual", "notice"].includes(row.by),
  );
  const record = { text: row.text, by: row.by, at: row.at };
  if (row.previousID || row.newID) {
    requireValue(idOK(row.previousID) && idOK(row.newID));
    record.previousID = row.previousID;
    record.newID = row.newID;
  }
  if (row.reviews !== undefined) {
    requireValue(Array.isArray(row.reviews) && row.reviews.length <= 30);
    record.reviews = row.reviews.map((r) => {
      const values = counts(r.values);
      requireValue(
        values && timestamp(r.at) && ["page", "manual"].includes(r.by),
      );
      return { values, at: r.at, by: r.by };
    });
  }
  return record;
}
export function portable(p) {
  requireValue(
    p &&
      typeof p.key === "string" &&
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(p.key),
  );
  requireValue(
    idOK(p.id) &&
      validText(p.journal, 110) &&
      normalize(p.journal) &&
      validText(p.title ?? "", 160) &&
      validDate(p.submitted) &&
      p.submitted <= dateKey(),
  );
  requireValue(
    (!p.due || (validDate(p.due) && p.due >= p.submitted)) &&
      validReviewDates(p.submitted, p.externalStart, p.externalEnd),
  );
  requireValue(
    Array.isArray(p.history) && p.history.length > 0 && p.history.length <= 150,
  );
  requireValue(
    !p.columns ||
      (Array.isArray(p.columns) &&
        [0, 2].includes(p.columns.length) &&
        p.columns.every((c) => validText(c, 48))),
  );
  const columns = columnPair(...(p.columns || []));
  requireValue(columns);
  const history = p.history.map(observation);
  const portalKey = portals.some((d) => d.key === p.portalKey)
    ? p.portalKey
    : "";
  const record = {
    key: p.key.toLowerCase(),
    id: p.id,
    journal: p.journal,
    title: p.title || "",
    submitted: p.submitted,
    due: p.due || "",
    externalStart: p.externalStart || "",
    externalEnd: p.externalEnd || "",
    portalKey,
    history,
    historyTruncated: !!p.historyTruncated,
    interval: [2, 6, 12, 24].includes(p.interval) ? p.interval : 6,
    columns,
    checked: timestamp(p.checked) ? p.checked : history.at(-1).at,
    version:
      Number.isSafeInteger(p.version) && p.version > 0 && p.version < 2147483647
        ? p.version
        : 1,
    unread: !!p.unread,
  };
  const closed = finished(stage(history.at(-1).text, contextURL(record)));
  if (closed) record.due = "";
  record.archived = !!p.archived && closed;
  return record;
}
function cleanRecords(list) {
  requireValue(Array.isArray(list) && list.length > 0 && list.length <= 10000);
  return list.map(portable);
}
function tokens(p) {
  const journal = normalize(p.journal).toLowerCase();
  const ids = [
    p.id,
    ...p.history.flatMap((r) => (r.previousID ? [r.previousID, r.newID] : [])),
  ];
  return [
    p.key.toLowerCase(),
    ...ids.map((id) => JSON.stringify([journal, formatID(id)])),
  ];
}
export function planRestore(local, records) {
  const known = new Set(local.flatMap(tokens));
  const additions = [],
    skipped = [];
  for (const p of cleanRecords(records)) {
    const keys = tokens(p);
    if (keys.some((key) => known.has(key))) {
      skipped.push(p);
      continue;
    }
    additions.push({
      ...p,
      auto: false,
      url: "",
      next: 0,
      retries: 0,
      attempt: 0,
      problem: "",
      reminded: "",
      deadlineAlert: false,
    });
    keys.forEach((key) => known.add(key));
  }
  return { additions, skipped };
}

async function keyFor(passphrase, salt) {
  requireValue(
    typeof passphrase === "string" &&
      passphrase.trim().length >= 12 &&
      passphrase.length <= 512,
  );
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
// File version 1 has a fixed cost and lengths. No parameter is taken from the file.
export async function encryptBackup(papers, passphrase) {
  const data = cleanRecords(
    papers.map((p) => ({
      ...p,
      portalKey: portalFor(p.url)?.key || p.portalKey,
    })),
  );
  const bytes = encoder.encode(JSON.stringify(data));
  requireValue(bytes.length + 48 <= maxBytes);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFor(passphrase, salt);
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: magic },
    key,
    bytes,
  );
  const out = new Uint8Array(32 + sealed.byteLength);
  out.set(magic);
  out.set(salt, 4);
  out.set(iv, 20);
  out.set(new Uint8Array(sealed), 32);
  return out;
}
export async function decryptBackup(raw, passphrase) {
  requireValue(
    raw instanceof Uint8Array &&
      raw.length > 48 &&
      raw.length <= maxBytes &&
      magic.every((x, i) => raw[i] === x),
  );
  const key = await keyFor(passphrase, raw.slice(4, 20));
  const clear = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: raw.slice(20, 32), additionalData: magic },
    key,
    raw.slice(32),
  );
  return cleanRecords(
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(clear)),
  );
}
