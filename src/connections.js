import {
  provider,
  kinds,
  validKey,
  quietNow,
  defaults,
  scope,
} from "./channels.js";
import { retire } from "./retire.js";
import { deliver } from "./push.js";
import { seal, unseal, erase } from "./vault.js";
import { inspect, loginForm } from "./login.js";
import { safeURL } from "./model.js";

const api = chrome;
const enabled = async (origin) =>
  api.permissions.contains({ origins: [origin + "/*"] });
const raw = async () =>
  (await api.storage.local.get("links")).links || {
    login: {},
    push: {},
  };
let writes = Promise.resolve();
function edit(fn) {
  const next = writes.then(async () => {
    const links = await raw();
    if (links.version !== 2) {
      const { paperwatch } = await api.storage.local.get("paperwatch");
      await retire(links, paperwatch?.papers || []);
    }
    const value = await fn(links);
    await api.storage.local.set({ links });
    return value;
  });
  writes = next.catch(() => {});
  return next;
}
export async function read() {
  const links = await raw();
  if (links.version !== 2) return edit((x) => x);
  return links;
}
const current = (links, id) =>
  links.push[id] || (id === "desktop" ? defaults() : null);
function validSchedule(m) {
  return (
    Array.isArray(m.events) &&
    m.events.length &&
    m.events.every((k) => kinds.includes(k)) &&
    (m.hours === null ||
      (Array.isArray(m.hours) &&
        m.hours.length === 2 &&
        m.hours[0] !== m.hours[1] &&
        m.hours.every((n) => Number.isInteger(n) && n >= 0 && n < 1440)))
  );
}
const inUse = (papers, url) =>
  papers.some((p) => !p.archived && p.url === url && safeURL(url));
export async function configure(m, { mask, papers, lang }, postLocal) {
  if (mask) return "stale";
  const { id, action } = m;
  if (action === "list") {
    const { push, login, history = [] } = await read();
    return { push, login, history };
  }
  if (action === "clear")
    return edit((links) => {
      links.history = [];
      return "saved";
    });
  if (action === "bind") {
    const { site, url, user, password } = m;
    if (
      !site ||
      !inUse(papers, url) ||
      site.origin !== new URL(url).origin ||
      !site.documentId ||
      !Number.isFinite(site.at) ||
      Date.now() - site.at > 600000 ||
      typeof user !== "string" ||
      !user.trim() ||
      user.length > 254 ||
      typeof password !== "string" ||
      !password ||
      password.length > 512
    )
      return "invalid";
    if (!(await enabled(site.origin))) return "permission";
    const f = await inspect(site.tabId, site.origin, site.documentId);
    if (
      !f ||
      (f.signature.returnPath &&
        new URL(url).pathname !== f.signature.returnPath) ||
      Object.keys(f.signature).some(
        (k) => f.signature[k] !== site.signature?.[k],
      )
    )
      return "form";
    return edit(async (links) => {
      const origin = site.origin,
        nonce = crypto.randomUUID();
      await seal("login:" + url, {
        user,
        password,
        pin: f.signature,
        nonce,
      });
      links.login[url] = { origin, url, nonce, locked: false, at: 0 };
      return "saved";
    });
  }
  if (action === "forget" || action === "unlock")
    return edit(async (links) => {
      if (!Object.hasOwn(links.login, id)) return "stale";
      if (action === "forget") {
        await erase("login:" + id);
        delete links.login[id];
      } else links.login[id].locked = false;
      return "saved";
    });

  if (!provider(id)) return "invalid";
  if (action === "test") return transmit(id, ["test"], lang, postLocal);
  if (action === "drop" && id !== "desktop") {
    await edit(async (links) => {
      await erase("push:" + id);
      delete links.push[id];
      if (!links.push.phone && !links.push.wechat) {
        await api.permissions
          .remove({ origins: [scope + "/*"] })
          .catch(() => {});
      }
    });
    return "saved";
  }
  if (action === "disable")
    return edit((links) => {
      const slot = current(links, id);
      if (!slot) return "invalid";
      links.push[id] = {
        ...slot,
        active: false,
        pending: [],
        nonce: crypto.randomUUID(),
      };
      return "saved";
    });
  if (action !== "save" || !validSchedule(m)) return "invalid";
  const old = current(await read(), id);
  if (id !== "desktop") {
    if (!validKey(m.key) && (m.key || !old)) return "invalid";
    if (!(await enabled(scope))) return "permission";
    const key = m.key || (await unseal("push:" + id));
    const result = await deliver(id, key, [], lang, "probe");
    if (result !== "sent") return result;
  }
  return edit(async (links) => {
    const slot = current(links, id);
    if (slot?.nonce !== old?.nonce) return "stale";
    if (id !== "desktop" && m.key) await seal("push:" + id, m.key);
    links.push[id] = {
      active: true,
      events: [...new Set(m.events)],
      hours: m.hours,
      pending:
        !m.key && old ? old.pending.filter((k) => m.events.includes(k)) : [],
      nonce: crypto.randomUUID(),
    };
    return "saved";
  });
}
// One failing channel cannot block another. Keep a bounded, generic
// event history locally, independent of the desktop notification setting.
const queues = new Map();
function transmit(id, events, lang, postLocal) {
  const job = (queues.get(id) || Promise.resolve())
    .then(async () => {
      const config = current(await read(), id);
      if (!config?.active) return "disabled";
      const test = events[0] === "test";
      const batch = test
        ? events
        : [
            ...new Set([
              ...config.pending,
              ...events.filter((k) => config.events.includes(k)),
            ]),
          ];
      if (!batch.length) return "none";
      const commit = (fn) =>
        edit((links) => {
          const slot = current(links, id);
          if (slot?.nonce === config.nonce) {
            fn(slot);
            links.push[id] = slot;
          }
        });
      if (!test && quietNow(config.hours)) {
        if (events.length)
          await commit((c) => {
            c.pending = batch;
          });
        return "quiet";
      }
      let status = "permission";
      if (id === "desktop")
        status = (await postLocal(batch, lang)) ? "sent" : "denied";
      else if (await enabled(scope)) {
        try {
          const key = await unseal("push:" + id);
          if (current(await read(), id)?.nonce !== config.nonce)
            return "disabled";
          status = await deliver(id, key, batch, lang);
        } catch {
          status = "vault";
        }
      }
      await commit((c) => {
        c.last = { at: Date.now(), status };
        if (!test) c.pending = [];
      });
      return status;
    })
    .catch(() => "error");
  queues.set(id, job);
  return job;
}
export async function notify(kind, lang, postLocal) {
  if (kind && !kinds.includes(kind)) return;
  if (kind)
    await edit((links) => {
      links.history = [
        { kind, at: Date.now() },
        ...(links.history || []),
      ].slice(0, 50);
    });
  const links = await read();
  const ids = ["desktop", "phone", "wechat"].filter((id) => {
    const slot = current(links, id);
    return (
      slot?.active && (kind ? slot.events.includes(kind) : slot.pending.length)
    );
  });
  await Promise.allSettled(
    ids.map((id) => transmit(id, kind ? [kind] : [], lang, postLocal)),
  );
}
export async function pruneLogins(papers) {
  await edit(async (links) => {
    for (const [url, login] of Object.entries(links.login)) {
      if (!papers.some((p) => p.url === login.url)) {
        await erase("login:" + url);
        delete links.login[url];
      }
    }
  });
}
export async function revoke() {
  await edit(async (links) => {
    for (const [url, slot] of Object.entries(links.login)) {
      if (!(await enabled(slot.origin))) {
        await erase("login:" + url);
        delete links.login[url];
      }
    }
    for (const [id, c] of Object.entries(links.push)) {
      if (id !== "desktop" && !(await enabled(scope))) {
        c.active = false;
        c.pending = [];
        c.nonce = crypto.randomUUID();
      }
    }
  });
}
export async function attemptLogin(tabId, current, url, focused) {
  const origin = new URL(url).origin;
  if (!current || new URL(current).origin !== origin || focused()) return null;
  // Bind by exact list, but hold the lock for the entire sign-in origin.
  // No alternate identity is attempted on failure or on a missing paper.
  const originBusy = (links) =>
    Object.values(links.login).some(
      (slot) => slot.origin === origin && slot.locked,
    );
  const savedLinks = await read();
  const config = savedLinks.login[url];
  if (
    !config ||
    config.origin !== origin ||
    originBusy(savedLinks) ||
    config.url !== url ||
    !(await enabled(origin))
  )
    return null;
  const doc = await inspect(tabId, origin);
  if (!doc || focused()) return null;
  // Lock before using the secret. Even an interrupted worker cannot repeat
  // a failed login. Only stable, unambiguous paper reads release the lock.
  const ticket = await edit((links) => {
    const slot = links.login[url];
    if (slot?.nonce !== config.nonce || originBusy(links)) return null;
    slot.locked = true;
    slot.at = Date.now();
    slot.attempt = crypto.randomUUID();
    return { origin, url, nonce: slot.nonce, attempt: slot.attempt };
  });
  if (!ticket) return null;
  try {
    const saved = await unseal("login:" + url);
    if (
      saved.nonce !== ticket.nonce ||
      Object.keys(doc.signature).some((k) => doc.signature[k] !== saved.pin[k])
    )
      return null;
    const t = await api.tabs.get(tabId);
    if (
      t.active ||
      focused() ||
      current !== t.url ||
      (await read()).login[url]?.attempt !== ticket.attempt
    )
      return null;
    const [frame] = await api.scripting.executeScript({
      target: { tabId, documentIds: [doc.documentId] },
      func: loginForm,
      args: [origin, saved.pin, { user: saved.user, password: saved.password }],
    });
    return frame?.result === true ? ticket : null;
  } catch {
    return null;
  }
}
export function confirmLogin(ticket) {
  return edit((links) => {
    const slot = links.login[ticket.url];
    if (slot?.nonce === ticket.nonce && slot.attempt === ticket.attempt)
      slot.locked = false;
  });
}
