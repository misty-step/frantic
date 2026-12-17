import { $, modal, save, toast, get } from "./ui.js";
import { accountKey, flush, isMember } from "./account.js";
import { post } from "./api.js";

export const supported = () => !!(window.PublicKeyCredential && navigator.credentials);

// Convert the binary fields explicitly for browsers without the WebAuthn JSON helpers.
function bytes(value) {
  return Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
    c.charCodeAt(0),
  );
}
function encode(data) {
  return btoa(String.fromCharCode(...new Uint8Array(data)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
function serialize(key) {
  if (key.toJSON) return key.toJSON();
  const response = {};
  for (const name of [
    "attestationObject",
    "clientDataJSON",
    "authenticatorData",
    "signature",
    "userHandle",
  ]) {
    if (key.response[name]) response[name] = encode(key.response[name]);
  }
  return {
    id: key.id,
    type: key.type,
    rawId: encode(key.rawId),
    response,
    clientExtensionResults: key.getClientExtensionResults(),
  };
}

export async function authenticate(type, button, games) {
  const key = accountKey();
  const send = (type, fields = {}) => post({ type, key, ...fields }, "/api/auth");
  const form = button.closest("dialog");
  const status = $(".auth-status", form);
  if (form.hasAttribute("aria-busy")) return;
  form.setAttribute("aria-busy", "true");
  const abort = new AbortController();
  const stop = () => abort.abort();
  modal.addEventListener("close", stop);
  try {
    if (type === "logout") {
      await send(type, { device: get("pushDevice") });
      if (get("pushDevice") && navigator.serviceWorker) {
        navigator.serviceWorker
          .getRegistration()
          .then((reg) => reg?.pushManager?.getSubscription())
          .then((sub) => sub?.unsubscribe())
          .catch(() => {});
      }
      if (!isMember()) save("account", "");
      save("member", "");
      if (modal.open && button.isConnected) await games();
      toast("Playing as a guest");
      return;
    }
    const create = type === "register";
    status.textContent = "Waiting for your device…";
    if (create && !key.startsWith("member.") && !(await flush()))
      throw new Error("Let your games finish syncing, then try again.");
    const options = await send(type);
    if (!modal.open || !button.isConnected) return;
    options.challenge = bytes(options.challenge);
    if (create) {
      options.user.id = bytes(options.user.id);
      for (const item of options.excludeCredentials || []) item.id = bytes(item.id);
    }
    const params = { publicKey: options, signal: abort.signal };
    const credential = create
      ? await navigator.credentials.create(params)
      : await navigator.credentials.get(params);
    if (!credential || key !== accountKey() || !button.isConnected || !modal.open) return;
    const result = await send("verify", { response: serialize(credential) });
    if (create && !key.startsWith("member.") && get("account") === key) save("account", "");
    save("member", result.handle);
    if (get("member") !== result.handle)
      throw new Error("Allow site storage, then sign in with your passkey.");
    if (button.isConnected && modal.open) {
      await games();
      toast(
        create
          ? key.startsWith("member.")
            ? "Passkey added"
            : "Account created"
          : "Welcome back, " + result.who.name,
      );
    }
  } catch (e) {
    if (status.isConnected && modal.open)
      status.textContent =
        e.name === "NotAllowedError" || e.name === "AbortError"
          ? "Passkey request canceled. You can try again."
          : e.name === "SecurityError"
            ? "Open Frantic in your browser to use a passkey."
            : e.name === "InvalidStateError"
              ? key.startsWith("member.")
                ? "This passkey is already saved. Choose another device or password manager."
                : "This passkey is already saved. Try signing in."
              : e.name === "NotSupportedError"
                ? "This device can’t save a passkey. Try another browser."
                : e instanceof TypeError
                  ? "Couldn’t connect. Please try again."
                  : e.message;
  } finally {
    form.removeAttribute("aria-busy");
    modal.removeEventListener("close", stop);
  }
}
