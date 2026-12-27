// Extension origin only. Stored CryptoKeys are non-extractable and local to
// this browser profile. This protects at rest, not against a compromised profile.
const encoder = new TextEncoder();
let opening;
function database() {
  if (!opening)
    opening = new Promise((resolve, reject) => {
      const req = indexedDB.open("pw-connections", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("items");
      req.onerror = () => reject(new Error("vault"));
      req.onsuccess = () => resolve(req.result);
    }).catch((e) => {
      opening = undefined;
      throw e;
    });
  return opening;
}
async function transaction(mode, run) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("items", mode);
    const request = run(tx.objectStore("items"));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(new Error("vault"));
  });
}
const get = (id) => transaction("readonly", (store) => store.get(id));
async function deviceKey() {
  const saved = await get("device-key");
  if (saved) return saved;
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  // add (never put) prevents simultaneous initializations from rotating the key.
  try {
    await transaction("readwrite", (store) => store.add(key, "device-key"));
  } catch {
    const existing = await get("device-key");
    if (!existing) throw new Error("vault");
    return existing;
  }
  return key;
}
export async function seal(id, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deviceKey();
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(id) },
    key,
    encoder.encode(JSON.stringify(value)),
  );
  await transaction("readwrite", (store) => store.put({ iv, cipher }, id));
}
export async function unseal(id) {
  const item = await get(id);
  if (!item) throw new Error("vault");
  const key = await get("device-key");
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: item.iv, additionalData: encoder.encode(id) },
    key,
    item.cipher,
  );
  return JSON.parse(new TextDecoder().decode(bytes));
}
export const erase = (id) =>
  transaction("readwrite", (store) => store.delete(id));
