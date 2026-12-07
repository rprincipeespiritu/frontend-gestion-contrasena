import { prepareRegister, encryptJson } from "../dist/crypto.js";

export async function fixture({ siteUrl = "http://localhost:43119/login" } = {}) {
  const password = "Solo-pruebas-locales-2026!";
  const registered = await prepareRegister("prueba@example.test", password);
  const records = [
    { id: "local", name: "Acceso local", username: "usuario-local", password: "clave-local-ficticia", url: siteUrl },
    { id: "other", name: "Otro sitio", username: "usuario-otro", password: "clave-otro-ficticia", url: "https://example.test" },
    { id: "html", name: "<img src=x onerror=alert(1)>", username: "<script>alert(1)</script>", password: "clave-html", url: "https://safe.example.test" },
  ];
  const items = await Promise.all(records.map(async (data) => ({
    id: data.id, type: "login", cipherBlob: await encryptJson(data, registered.vaultKey), deletedAt: null,
  })));
  items.push({ id: "deleted", type: "login", cipherBlob: items[0].cipherBlob, deletedAt: "2026-01-01" });
  items.push({ id: "note", type: "note", cipherBlob: await encryptJson({ title: "Nota" }, registered.vaultKey), deletedAt: null });
  items.push({ id: "broken", type: "login", cipherBlob: "not-ciphertext", deletedAt: null });
  return {
    password, registered, records,
    response(path, body = {}, authorization) {
      if (path === "/api/auth/prelogin") return { kdfSalt: registered.kdfSalt, kdfIterations: registered.kdfIterations };
      if (path === "/api/auth/login") {
        if (body.authHash !== registered.authHash) return null;
        return { token: "fixture-token", protectedVaultKey: registered.protectedVaultKey };
      }
      if (path === "/api/items" && authorization === "Bearer fixture-token") return { items };
      return null;
    },
  };
}
