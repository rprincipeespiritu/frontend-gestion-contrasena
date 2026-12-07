import { deriveMasterMaterial, authHashFromMaterial, masterKeyFromMaterial, unprotectVaultKey, decryptJson } from "./crypto.js";

import { API_URL } from "./config.js";
export { API_URL } from "./config.js";
export const LOCK_AFTER_MS = 5 * 60 * 1000;

export class VaultSession {
  #fetch;
  #abort = new AbortController();
  #generation = 0;
  #items = [];
  #expiresAt = 0;
  constructor(fetcher = globalThis.fetch.bind(globalThis)) { this.#fetch = fetcher; }
  lock() {
    this.#generation++;
    this.#abort.abort();
    this.#abort = new AbortController();
    this.#items = [];
    this.#expiresAt = 0;
  }
  get unlocked() {
    if (this.#expiresAt && Date.now() >= this.#expiresAt) this.lock();
    return this.#expiresAt > 0;
  }
  get items() { return this.unlocked ? this.#items : []; }
  touch() { if (this.unlocked) this.#expiresAt = Date.now() + LOCK_AFTER_MS; }
  async login(email, password) {
    this.lock();
    const generation = this.#generation;
    const signal = this.#abort.signal;
    const current = () => { if (generation !== this.#generation) throw new Error("Operación cancelada."); };
    const request = async (path, body, token) => {
      current();
      let response;
      try {
        response = await this.#fetch(`${API_URL}${path}`, {
          method: body ? "POST" : "GET", credentials: "omit", redirect: "error", cache: "no-store",
          signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
          headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
      } catch {
        current();
        throw new Error("No se pudo conectar con CifraLock. Comprueba tu conexión e inténtalo de nuevo.");
      }
      current();
      if (!response.ok) throw new Error(response.status === 401 ? "Revisa el correo y la contraseña maestra." : "El backend no pudo completar la operación. Inténtalo de nuevo.");
      return response.json();
    };
    try {
      email = email.trim().toLowerCase();
      const pre = await request("/api/auth/prelogin", { email });
      if (typeof pre.kdfSalt !== "string" || !Number.isInteger(pre.kdfIterations) || pre.kdfIterations < 100000 || pre.kdfIterations > 1000000) throw new Error("Parámetros de cifrado no válidos.");
      const material = await deriveMasterMaterial(password, pre.kdfSalt, pre.kdfIterations);
      password = "";
      current();
      const authHash = await authHashFromMaterial(material);
      const payload = await request("/api/auth/login", { email, authHash });
      if (typeof payload.token !== "string" || !payload.token) throw new Error("El backend no devolvió una sesión válida.");
      const key = await unprotectVaultKey(payload.protectedVaultKey, await masterKeyFromMaterial(material));
      new Uint8Array(material).fill(0);
      const result = await request("/api/items", null, payload.token);
      const items = [];
      let skipped = 0;
      for (const item of result.items) {
        current();
        if (item.type !== "login" || item.deletedAt) continue;
        try {
          const data = await decryptJson(item.cipherBlob, key);
          if (!["name", "username", "password", "url"].every((field) => typeof data?.[field] === "string")) throw new Error("Invalid login");
          items.push({ id: item.id, name: data.name || "Sin título", username: data.username, password: data.password, url: data.url });
        } catch { skipped++; }
      }
      current();
      this.#items = items;
      this.#expiresAt = Date.now() + LOCK_AFTER_MS;
      // The token and key are not persisted, nor retained after this snapshot loads.
      return { skipped };
    } catch (error) {
      if (generation === this.#generation) this.lock();
      throw error;
    }
  }
}
