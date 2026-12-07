import { VaultSession } from "./vault.js";
import { SessionStore } from "./session.js";
import { canFill, safeOrigin } from "./sites.js";
import { fillLogin } from "./fill.js";

const ready = chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
const sessions = new SessionStore(chrome.storage.session, chrome.alarms);
let queue = Promise.resolve();
const serial = (operation) => {
  const result = queue.then(() => ready).then(operation);
  queue = result.catch(() => {});
  return result;
};
async function notifyTabs() {
  const tabs = await chrome.tabs.query({});
  await Promise.allSettled(tabs.map((tab) => chrome.tabs.sendMessage(tab.id, { type: "vault-changed" })));
}
function isPanel(sender) {
  return sender.id === chrome.runtime.id && sender.url === chrome.runtime.getURL("popup.html");
}
async function sourceTab(sender) {
  if (sender.id !== chrome.runtime.id || !sender.tab?.id || sender.frameId !== 0 || !sender.documentId) return null;
  const tab = await chrome.tabs.get(sender.tab.id);
  if (!tab.active || !safeOrigin(sender.url) || !canFill(sender.url, tab.url)) return null;
  return tab;
}
async function fill(state, itemId, tab, documentId) {
  const item = state?.items.find((entry) => entry.id === itemId);
  if (!item || !canFill(item.url, tab?.url)) throw new Error("El sitio cambió o no coincide con la URL guardada.");
  const target = documentId ? { tabId: tab.id, documentIds: [documentId] } : { tabId: tab.id, frameIds: [0] };
  const result = await chrome.scripting.executeScript({ target, world: "ISOLATED", func: fillLogin, args: [safeOrigin(item.url), item.username, item.password] });
  if (!result[0]?.result?.ok) throw new Error("No se encontró un formulario de acceso seguro y único. Puedes copiar los datos manualmente.");
  await sessions.save(state.items);
  return { ok: true };
}
async function handle(message, sender) {
  if (!message || typeof message.type !== "string") throw new Error("Solicitud no válida.");
  if (isPanel(sender)) {
    switch (message.type) {
      case "login": {
        if (typeof message.email !== "string" || typeof message.password !== "string") throw new Error("Credenciales no válidas.");
        await sessions.lock();
        const vault = new VaultSession();
        try {
          const result = await vault.login(message.email, message.password);
          await sessions.save(vault.items);
          await notifyTabs();
          return result;
        } finally { vault.lock(); }
      }
      case "snapshot": return { state: await sessions.read(message.touch === true) };
      case "lock": await sessions.lock(); await notifyTabs(); return { ok: true };
      case "fill": {
        const state = await sessions.read();
        if (!state) throw new Error("Desbloquea de nuevo tu bóveda.");
        const tab = await chrome.tabs.get(message.tabId);
        return fill(state, message.itemId, tab);
      }
      default: throw new Error("Solicitud no válida.");
    }
  }
  const tab = await sourceTab(sender);
  if (!tab) throw new Error("Página no autorizada.");
  if (message.type === "open-unlock") {
    await chrome.action.openPopup({ windowId: tab.windowId });
    return { ok: true };
  }
  const state = await sessions.read();
  if (message.type === "suggestions") {
    return { locked: !state, expiresAt: state?.expiresAt || 0,
      items: (state?.items || []).filter((item) => canFill(item.url, sender.url))
        .map(({ id, name, username }) => ({ id, name, username })) };
  }
  if (message.type === "fill-suggestion") {
    if (!state) throw new Error("Desbloquea de nuevo tu bóveda.");
    return fill(state, message.itemId, tab, sender.documentId);
  }
  throw new Error("Solicitud no válida.");
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  serial(() => handle(message, sender)).then(respond, (error) => respond({ error: error.message || "No se pudo completar la acción." }));
  return true;
});
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "vault-lock") serial(async () => { await sessions.read(); await notifyTabs(); }).catch(() => {});
});
