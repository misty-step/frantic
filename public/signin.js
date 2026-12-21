// Sign-in ceremonies against Better Auth: emailed links and passkeys.
import { $, btn, esc, get, icon, modal, popup, save, toast } from "./ui.js";
import { adopt, flush, isMember, leave } from "./account.js";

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

async function api(path, body) {
  const response = await fetch("/api/auth/" + path, {
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
    signal: AbortSignal.timeout(8500),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(
      response.status === 429
        ? "Too many tries. Wait a minute, then try again."
        : data?.message || "Couldn’t sign in. Please try again.",
    );
    error.code = data?.code;
    throw error;
  }
  return data;
}

async function createPasskey(signal) {
  const options = await api("passkey/generate-register-options");
  options.challenge = bytes(options.challenge);
  options.user.id = bytes(options.user.id);
  for (const item of options.excludeCredentials || []) item.id = bytes(item.id);
  const credential = await navigator.credentials.create({ publicKey: options, signal });
  if (!credential) return false;
  await api("passkey/verify-registration", {
    response: serialize(credential),
    createSession: !isMember(),
  });
  return true;
}

async function usePasskey(signal) {
  const options = await api("passkey/generate-authenticate-options");
  options.challenge = bytes(options.challenge);
  for (const item of options.allowCredentials || []) item.id = bytes(item.id);
  const credential = await navigator.credentials.get({ publicKey: options, signal });
  if (!credential) return false;
  await api("passkey/verify-authentication", { response: serialize(credential) });
  return true;
}

// Remember which browser asked, so an emailed link can't silently pull this
// device's games into an account somebody else chose.
const asked = () => Date.now() - Number(get("signinAsked", "0")) < 15 * 60000;

export async function sendLink(email) {
  await api("sign-in/magic-link", {
    email,
    callbackURL: "/?signed-in=1",
    errorCallbackURL: "/?sign-in-error=1",
  });
  save("signinAsked", String(Date.now()));
}

function passkeyMessage(e, adding) {
  if (e.name === "NotAllowedError" || e.name === "AbortError")
    return "Passkey request canceled. You can try again.";
  if (e.name === "SecurityError") return "Open Frantic in your browser to use a passkey.";
  if (e.name === "InvalidStateError")
    return adding
      ? "This passkey is already saved. Choose another device or password manager."
      : "This passkey is already saved. Try signing in.";
  if (e.name === "NotSupportedError")
    return "This device can’t save a passkey. Try another browser.";
  if (e instanceof TypeError || e.name === "TimeoutError")
    return "Couldn’t connect. Please try again.";
  if (e.code === "PASSKEY_NOT_FOUND") return "That passkey isn’t saved on Frantic.";
  return e.message;
}

export async function authenticate(type, button, after) {
  const sheet = button.closest("dialog");
  const status = $(".auth-status", sheet);
  if (sheet.hasAttribute("aria-busy")) return;
  sheet.setAttribute("aria-busy", "true");
  const abort = new AbortController();
  const stop = () => abort.abort();
  modal.addEventListener("close", stop);
  const adding = type === "register" && isMember();
  try {
    if (type === "logout") {
      await leave(get("pushDevice"));
      if (get("pushDevice") && navigator.serviceWorker) {
        navigator.serviceWorker
          .getRegistration()
          .then((reg) => reg?.pushManager?.getSubscription())
          .then((sub) => sub?.unsubscribe())
          .catch(() => {});
      }
      if (modal.open && button.isConnected) await after();
      toast("Signed out. Playing as a guest");
      return;
    }
    status.textContent = "Waiting for your device…";
    if (type === "register" && !isMember() && !(await flush()))
      throw new Error("Let your games finish syncing, then try again.");
    const done =
      type === "register" ? await createPasskey(abort.signal) : await usePasskey(abort.signal);
    if (!done) return;
    const { who } = await adopt();
    if (button.isConnected && modal.open) {
      await after();
      toast(
        adding ? "Passkey added" : type === "register" ? "Account created" : "Signed in as " + who.name,
      );
    }
  } catch (e) {
    if (status.isConnected && modal.open) status.textContent = passkeyMessage(e, adding);
  } finally {
    sheet.removeAttribute("aria-busy");
    modal.removeEventListener("close", stop);
  }
}

export const emailForm = (primary = true) =>
  '<form class="email-signin">' +
  '<label class="field">Email<input type="email" name="email" autocomplete="email" inputmode="email" placeholder="you@example.com" required maxlength="254"></label>' +
  '<button class="btn' +
  (primary ? " primary" : "") +
  '">' +
  icon("arrow", 18) +
  "Email me a sign-in link</button></form>";

export function wireEmail(sheet) {
  const form = $(".email-signin", sheet);
  if (!form) return;
  form.onsubmit = async (event) => {
    event.preventDefault();
    event.stopPropagation(); // Room entry handles every other form.
    const button = $("button", form);
    const status = $(".auth-status", sheet);
    const email = $("input", form).value.trim();
    button.disabled = true;
    status.textContent = "Sending…";
    try {
      await sendLink(email);
      if (!status.isConnected) return;
      form.innerHTML =
        '<p class="sent" role="status">' +
        icon("check", 20) +
        "<span><b>Check your email.</b> We sent a link to " +
        esc(email) +
        ". Open it in this browser within ten minutes.</span></p>";
      status.textContent = "";
    } catch (e) {
      button.disabled = false;
      status.textContent = passkeyMessage(e);
    }
  };
}

/** Finish an emailed link. Runs once on arrival. */
export async function arrive(params, openAccount) {
  const url = new URL(location.href);
  url.searchParams.delete("signed-in");
  url.searchParams.delete("sign-in-error");
  url.searchParams.delete("error");
  history.replaceState(null, "", url);
  const failed = () => {
    openAccount();
    toast("That sign-in link expired. Ask for a new one.");
  };
  if (params.has("sign-in-error")) return failed();
  const session = await api("get-session");
  if (!session?.user) return failed();
  const finish = async () => {
    const { who } = await adopt();
    save("signinAsked", "");
    modal.close();
    toast("Signed in as " + who.name);
  };
  if (asked() || isMember() || !get("account")) return finish();
  popup(
    "Finish signing in",
    "<p>You’re signing in as <b>" +
      esc(session.user.email) +
      "</b>. Games played on this device will be added to that account.</p>" +
      "<p><small>Not your email? Don’t continue.</small></p>" +
      '<button type="button" class="btn primary adopt">Add my games and sign in</button>' +
      '<button type="button" class="btn decline">Don’t sign in</button>' +
      '<small class="auth-status" role="status"></small>',
    "daily-sheet account-sheet",
  );
  const status = $(".auth-status", modal);
  let settled = false;
  const decline = () => {
    if (settled) return;
    settled = true;
    api("sign-out", {}).catch(() => {});
  };
  $(".adopt", modal).onclick = async () => {
    try {
      settled = true;
      await finish();
    } catch (e) {
      settled = false;
      status.textContent = passkeyMessage(e);
    }
  };
  $(".decline", modal).onclick = () => {
    decline();
    modal.close();
  };
  modal.addEventListener("close", decline, { once: true });
}
