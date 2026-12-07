// Serialized by chrome.scripting.executeScript: this function must be self-contained.
export function fillLogin(expectedOrigin, username, password, inspect = false) {
  if (window.top !== window || location.origin !== expectedOrigin) return { ok: false, reason: "origin" };
  const visible = (input) => !input.disabled && !input.readOnly && input.getClientRects().length > 0 &&
    getComputedStyle(input).visibility === "visible" && getComputedStyle(input).opacity !== "0";
  const passwords = [...document.querySelectorAll('input[type="password"]')].filter(visible);
  if (passwords.length !== 1 || passwords[0].autocomplete === "new-password") return { ok: false, reason: "form" };
  const pass = passwords[0];
  const form = pass.form;
  // Do not fill a form that advertises a different destination or an insecure action.
  if (form && new URL(form.action || location.href, location.href).origin !== expectedOrigin) return { ok: false, reason: "action" };
  if (form && [...form.elements].some((element) => element.hasAttribute("formaction") &&
    new URL(element.getAttribute("formaction"), location.href).origin !== expectedOrigin)) return { ok: false, reason: "action" };
  const inputs = [...(form ? form.elements : document.querySelectorAll("input"))]
    .filter((input) => input instanceof HTMLInputElement && visible(input) && ["email", "text", "tel"].includes(input.type));
  const preferred = inputs.filter((input) => input.autocomplete === "username" || input.type === "email");
  const user = preferred.length === 1 ? preferred[0] : inputs.length === 1 ? inputs[0] : null;
  if (inputs.length > 0 && !user) return { ok: false, reason: "form" };
  if (inspect) return { ok: true, user, pass };
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  const set = (input, value) => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  if (user) set(user, username);
  set(pass, password);
  pass.focus();
  return { ok: true };
}
