import { canFill, filterLogins, safeOrigin } from "./sites.js";

const $ = (id) => document.getElementById(id);
const send = async (message) => {
  const result = await chrome.runtime.sendMessage(message);
  if (result?.error) throw new Error(result.error);
  return result;
};
const vault = {
  items: [], expiresAt: 0,
  get unlocked() { return this.expiresAt > Date.now(); },
  async refresh(touch = false) {
    const { state } = await send({ type: "snapshot", touch });
    this.items = state?.items || [];
    this.expiresAt = state?.expiresAt || 0;
  },
  async login(email, password) {
    const result = await send({ type: "login", email, password });
    await this.refresh();
    return result;
  },
};
let tabUrl = "";
let attempt = 0;
function message(text = "", error = false) {
  $("message").textContent = text;
  $("message").hidden = !text;
  $("message").className = error ? "error" : "";
}
function lock(text = "Bóveda bloqueada.") {
  attempt++;
  vault.items = [];
  vault.expiresAt = 0;
  $("items").replaceChildren();
  $("search").value = "";
  $("password").value = "";
  $("vault-view").hidden = true;
  $("login-view").hidden = false;
  $("unlock").disabled = false;
  $("unlock").textContent = "Desbloquear bóveda";
  message(text);
}
async function ensureUnlocked(itemId) {
  await vault.refresh(true);
  if (!vault.unlocked) { lock(); throw new Error("Desbloquea de nuevo tu bóveda."); }
  if (itemId !== undefined) {
    const current = vault.items.find((entry) => entry.id === itemId);
    if (!current) { renderItems(); throw new Error("La sesión cambió. Selecciona de nuevo la cuenta."); }
    return current;
  }
}
async function currentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}
async function updateSite() {
  try { tabUrl = (await currentTab())?.url || ""; } catch { tabUrl = ""; }
  $("site-name").textContent = safeOrigin(tabUrl) || "Abre un sitio HTTPS para autocompletar";
}
function renderItems() {
  $("items").replaceChildren();
  const items = filterLogins(vault.items, $("search").value, tabUrl, $("site-only").checked);
  $("count").textContent = `${items.length} de ${vault.items.length} contraseñas`;
  $("empty").hidden = items.length > 0;
  for (const item of items) {
    const card = document.createElement("article");
    card.className = "item";
    for (const [tag, text, cls] of [["h2", item.name, ""], ["p", item.username || "Sin usuario", ""], ["p", safeOrigin(item.url) || "Sin sitio compatible", "domain"]]) {
      const element = document.createElement(tag);
      element.textContent = text;
      element.className = cls;
      card.append(element);
    }
    const actions = document.createElement("div");
    actions.className = "actions";
    const button = (label, action) => {
      const element = document.createElement("button");
      element.type = "button";
      element.textContent = label;
      element.addEventListener("click", async () => {
        try { const current = await ensureUnlocked(item.id); message(); await action(current); } catch (error) { message(error.message || "No se pudo completar la acción.", true); }
      });
      actions.append(element);
      return element;
    };
    button("Copiar usuario", async (current) => { await navigator.clipboard.writeText(current.username); message("Usuario copiado."); });
    button("Copiar clave", async (current) => { await navigator.clipboard.writeText(current.password); message("Contraseña copiada al portapapeles."); });
    const fill = button("Autocompletar", async () => {
      const sessionAttempt = attempt;
      const tab = await currentTab();
      if (sessionAttempt !== attempt) throw new Error("La sesión cambió. Selecciona de nuevo la contraseña.");
      await ensureUnlocked();
      if (!tab?.id || !canFill(item.url, tab.url)) throw new Error("El sitio cambió o no coincide con la URL guardada.");
      await send({ type: "fill", tabId: tab.id, itemId: item.id });
      message("Datos completados. Revisa el formulario antes de entrar.");
    });
    fill.className = "primary";
    fill.disabled = !canFill(item.url, tabUrl);
    fill.title = fill.disabled ? "La URL guardada debe coincidir exactamente con el sitio actual." : "Completar sin enviar el formulario";
    card.append(actions);
    $("items").append(card);
  }
}
$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const id = ++attempt;
  message();
  $("unlock").disabled = true;
  $("unlock").textContent = "Desbloqueando…";
  const pending = vault.login($("email").value, $("password").value);
  $("password").value = "";
  try {
    const { skipped } = await pending;
    await updateSite();
    if (id !== attempt || !vault.unlocked) return;
    $("login-view").hidden = true;
    $("vault-view").hidden = false;
    $("site-only").checked = false;
    renderItems();
    $("search").focus();
    if (skipped) message(`${skipped} registros no pudieron descifrarse. Revísalos en la aplicación.`, true);
  } catch (error) {
    if (id === attempt) { lock(""); message(error.message || "No se pudo desbloquear la bóveda.", true); }
  } finally {
    if (id === attempt) { $("unlock").disabled = false; $("unlock").textContent = "Desbloquear bóveda"; }
  }
});
$("lock").addEventListener("click", async () => {
  try { await send({ type: "lock" }); lock(); }
  catch (error) { message(error.message, true); }
});
$("search").addEventListener("input", renderItems);
$("site-only").addEventListener("change", renderItems);
setInterval(async () => {
  if ($("vault-view").hidden) return;
  try { await vault.refresh(); if (!vault.unlocked) lock("Bóveda bloqueada por inactividad."); }
  catch { lock("No se pudo comprobar la sesión. Vuelve a desbloquear."); }
}, 1000);
// Closing the popup no longer destroys the temporary extension session.
try {
  await vault.refresh();
  await updateSite();
  if (vault.unlocked) {
    $("login-view").hidden = true;
    $("vault-view").hidden = false;
    renderItems();
  }
} catch (error) { message(error.message, true); }
