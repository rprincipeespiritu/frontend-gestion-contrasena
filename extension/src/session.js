import { LOCK_AFTER_MS } from "./vault.js";

// Only trusted extension contexts may access this ephemeral, memory-backed store.
// No master password, vault key or API token is stored here.
export class SessionStore {
  constructor(storage, alarms, now = Date.now) {
    this.storage = storage;
    this.alarms = alarms;
    this.now = now;
  }
  async read(touch = false) {
    const { vaultSession } = await this.storage.get("vaultSession");
    if (!vaultSession || vaultSession.expiresAt <= this.now()) {
      await this.lock();
      return null;
    }
    if (touch) return this.save(vaultSession.items);
    return vaultSession;
  }
  async save(items) {
    const state = { items, expiresAt: this.now() + LOCK_AFTER_MS };
    await this.storage.set({ vaultSession: state });
    await this.alarms.create("vault-lock", { when: state.expiresAt });
    return state;
  }
  async lock() {
    await this.storage.remove("vaultSession");
    await this.alarms.clear("vault-lock");
  }
}
