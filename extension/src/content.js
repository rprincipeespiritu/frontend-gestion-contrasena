// Runs in Chrome's isolated world. No page messages, credentials or master-password inputs.
if (window.top === window) {
  let anchor = null, host = null, shadow = null, request = 0, expiryTimer;
  let filling = false;
  const send = async (message) => {
    const response = await chrome.runtime.sendMessage(message);
    if (response?.error) throw new Error(response.error);
    return response;
  };
  function close() {
    request++;
    clearTimeout(expiryTimer);
    host?.remove();
    host = shadow = null;
  }
  function eligible(input) {
    if (!(input instanceof HTMLInputElement) || input.autocomplete === "new-password") return false;
    const form = fillLogin(location.origin, "", "", true);
    return form.ok && (input === form.user || input === form.pass);
  }
  function position() {
    if (!host || !anchor?.isConnected || !eligible(anchor)) { close(); return; }
    const rect = anchor.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth) { close(); return; }
    const width = Math.max(0, Math.min(340, innerWidth - 16));
    host.style.width = `${width}px`;
    host.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - width - 8))}px`;
    const height = host.getBoundingClientRect().height;
    host.style.top = `${Math.max(8, rect.bottom + height + 8 > innerHeight && rect.top > height ? rect.top - height - 6 : Math.min(rect.bottom + 6, innerHeight - height - 8))}px`;
  }
  function mount() {
    host = document.createElement("div");
    host.setAttribute("data-cifralock-suggestions", "");
    host.style.cssText = "all:initial;position:fixed!important;z-index:2147483647!important;display:block!important;";
    shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = `:host{color-scheme:light}*{box-sizing:border-box}.panel{font:14px/1.4 system-ui,sans-serif;color:#20304d;background:#fff;border:1px solid #dbe3ff;border-radius:14px;box-shadow:0 8px 28px #172c5730;overflow:hidden}.head{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:#f1f5ff;color:#3158df;font-weight:700}.list{padding:6px;max-height:210px;overflow:auto}button{font:inherit;cursor:pointer;border:0;background:transparent;color:inherit}.choice{display:block;width:100%;padding:10px;border-radius:8px;text-align:left}.choice:hover,.choice:focus-visible{background:#edf2ff;outline:2px solid #4567e9;outline-offset:-2px}.choice strong,.choice small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.choice small{font-size:12px;color:#62718a;margin-top:2px}.note{margin:8px;font-size:12px;color:#62718a}.close{font-size:20px;line-height:1;padding:4px}.status{padding:8px 12px;font-size:12px;color:#a63333}`;
    shadow.append(style);
    const panel = document.createElement("section");
    panel.className = "panel";
    panel.setAttribute("aria-label", "Sugerencias de CifraLock");
    const heading = document.createElement("div");
    heading.className = "head";
    const title = document.createElement("span"); title.textContent = "CifraLock";
    const dismiss = document.createElement("button"); dismiss.className = "close"; dismiss.type = "button";
    dismiss.textContent = "×"; dismiss.setAttribute("aria-label", "Cerrar sugerencias");
    dismiss.addEventListener("click", (event) => { if (event.isTrusted) { const input = anchor; close(); input?.focus(); close(); } });
    heading.append(title, dismiss);
    panel.append(heading);
    const list = document.createElement("div"); list.className = "list"; panel.append(list);
    shadow.append(panel); document.documentElement.append(host);
    shadow.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { const input = anchor; close(); input?.focus(); close(); }
      if (["ArrowDown", "ArrowUp"].includes(event.key)) {
        const buttons = [...shadow.querySelectorAll(".choice")];
        if (!buttons.length) return;
        event.preventDefault();
        const at = buttons.indexOf(shadow.activeElement);
        buttons[(at + (event.key === "ArrowDown" ? 1 : buttons.length - 1)) % buttons.length].focus();
      }
    });
    return list;
  }
  async function show(input) {
    close(); anchor = input;
    if (!eligible(input) || document.hidden || filling) return;
    const id = request;
    try {
      const result = await send({ type: "suggestions" });
      if (id !== request || !eligible(input) || document.activeElement !== input) return;
      const list = mount();
      const add = (label, detail, action) => {
        const button = document.createElement("button"); button.type = "button"; button.className = "choice";
        const name = document.createElement("strong"); name.textContent = label;
        const subtitle = document.createElement("small"); subtitle.textContent = detail;
        button.append(name, subtitle);
        button.addEventListener("click", async (event) => {
          if (!event.isTrusted || !eligible(anchor) || filling) return;
          button.disabled = true;
          try { filling = true; await action(); close(); }
          catch (error) {
            if (shadow) { const status = document.createElement("p"); status.className = "status"; status.role = "status"; status.textContent = error.message; shadow.querySelector(".panel").append(status); position(); }
          } finally { filling = false; button.disabled = false; }
        });
        list.append(button);
      };
      if (result.locked) add("Desbloquear CifraLock", "Abre tu bóveda para elegir una cuenta", () => send({ type: "open-unlock" }));
      else {
        for (const item of result.items) add(item.name, item.username || "Sin usuario", () => send({ type: "fill-suggestion", itemId: item.id }));
        if (!result.items.length) { const note = document.createElement("p"); note.className = "note"; note.textContent = "No hay cuentas guardadas para este sitio."; list.append(note); }
        expiryTimer = setTimeout(() => { close(); }, Math.max(0, result.expiresAt - Date.now()));
      }
      position();
    } catch { close(); }
  }
  document.addEventListener("focusin", (event) => {
    if (event.target === host || filling) return;
    if (event.isTrusted && eligible(event.target)) show(event.target); else close();
  });
  document.addEventListener("click", (event) => {
    if (event.isTrusted && !host && eligible(event.target)) show(event.target);
  });
  document.addEventListener("pointerdown", (event) => {
    if (event.target !== host && event.target !== anchor) close();
  }, true);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
    else if (event.key === "ArrowDown" && event.target === anchor && shadow) {
      event.preventDefault(); shadow.querySelector(".choice")?.focus();
    }
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) close(); });
  window.addEventListener("blur", close);
  window.addEventListener("scroll", position, true);
  window.addEventListener("resize", position);
  window.addEventListener("focus", () => { if (eligible(document.activeElement)) show(document.activeElement); });
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "vault-changed") {
      close();
      if (eligible(document.activeElement)) show(document.activeElement);
    }
  });
  // Delegated listeners also handle SPA forms inserted after page load.
  if (eligible(document.activeElement)) show(document.activeElement);
}
