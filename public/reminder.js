import { $, popup, modal, icon, esc, get, save, toast } from "./ui.js";
import { avatar } from "./avatars.js";
import { isMember, request } from "./account.js";
import { cue } from "./feel.js";

function bytes(key) {
  return Uint8Array.from(atob(key.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
    c.charCodeAt(0),
  );
}

const denied =
  "Notifications are blocked. Allow them in your browser or device settings, then reopen this screen.";

// Keep the same registration scope and subscription, but explicitly upgrade
// older workers so Daily alerts renotify cleanly and decode encrypted payloads.
const workerUrl = new URL("/daily-worker.js?v=3", location.origin).href;

// Repair older daily-only subscriptions and upgrade the worker on visit.
// Reads only an existing grant: no permission prompt, new subscription or schedule change.
async function restoreKeys() {
  const device = get("pushDevice");
  if (!device || !isMember()) return;
  let reg = await navigator.serviceWorker?.getRegistration();
  if (!reg) return;
  if (reg.active?.scriptURL && reg.active.scriptURL !== workerUrl) {
    reg = await navigator.serviceWorker.register(workerUrl);
  }
  const sub = await reg.pushManager?.getSubscription();
  if (!sub) return;
  const subKeys = sub.toJSON().keys;
  const stamp = device + ":" + (subKeys?.auth || "");
  if (get("pushKeysSaved") === stamp) return;
  const { enabled, needsReconnect } = await request("reminder", {
    device,
    endpoint: sub.endpoint,
    keys: subKeys,
  });
  if (enabled && !needsReconnect) save("pushKeysSaved", stamp);
}
restoreKeys().catch(() => {}); // Retry on a later visit if offline.

function wireTest(panel, device, sub, reg) {
  const button = $(".test-push", panel);
  const status = $(".test-status", panel);
  let listening;
  button.onclick = async () => {
    if (button.disabled || panel.hasAttribute("aria-busy")) return;
    button.disabled = true;
    const testId = crypto.randomUUID();
    listening?.abort();
    const controller = (listening = new AbortController());
    const stop = () => controller.abort();
    status.textContent = "Sending test…";
    status.classList.remove("received", "failed");
    navigator.serviceWorker.addEventListener(
      "message",
      (event) => {
        if (event.data?.testId !== testId) return;
        stop();
        status.classList.add("received");
        status.textContent = "Received on this device. Check your notifications.";
        if (panel.isConnected && modal.open) cue("success");
      },
      { signal: controller.signal },
    );
    modal.addEventListener("close", stop, { once: true, signal: controller.signal });
    try {
      for (let i = 0; reg.active?.scriptURL !== workerUrl; i++) {
        if (i === 50) {
          status.classList.add("failed");
          status.textContent = "Notifications are still updating. Reopen Settings and try again.";
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
        if (!panel.isConnected || controller.signal.aborted) return;
      }
      await request("testPush", {
        device,
        endpoint: sub.endpoint,
        keys: sub.toJSON().keys,
        testId,
      });
      if (!controller.signal.aborted) {
        status.textContent = "Sent. Waiting for this device…";
        setTimeout(() => {
          if (!controller.signal.aborted)
            status.textContent = "No receipt yet. Check notification permissions and Focus mode.";
        }, 10000);
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        status.classList.add("failed");
        status.textContent = e.denied
          ? e.message
          : "Couldn’t confirm the test. Check your connection.";
      }
    } finally {
      setTimeout(stop, 60000);
      setTimeout(() => {
        button.disabled = false;
      }, 15000);
    }
  };
}

export async function reminders(back) {
  popup(
    "Notifications",
    `<div class="reminder-art">${avatar(1, null, true)}${icon("bell", 48)}
      <strong>Stay in<br>the race.</strong></div>

    <div class="reminder-controls"><small role="status">Checking this device…</small></div>`,
    "daily-sheet reminder-sheet",
    back,
  );
  const panel = $(".reminder-controls");
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  const explain = (message) => {
    panel.innerHTML = "<p>" + esc(message) + "</p>";
  };
  if (ios && !installed)
    return explain(
      "On iPhone or iPad, open Frantic in Safari. Tap Share → Add to Home Screen. Open the new icon, sign in and go to Settings → Notifications.",
    );
  if (!("Notification" in window && "PushManager" in window && "serviceWorker" in navigator))
    return explain(
      "This browser doesn’t support push notifications. Try a browser with Web Push on your phone or computer.",
    );
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const device = get("pushDevice") || crypto.randomUUID();
  save("pushDevice", device);
  if (get("pushDevice") !== device)
    return explain("Allow site storage on this device to use reminders.");
  try {
    const reg = await navigator.serviceWorker
      .register(workerUrl)
      .then(() => navigator.serviceWorker.ready);
    const sub = await reg.pushManager.getSubscription();
    const subKeys = sub?.toJSON().keys;
    const state = await request(
      "reminder",
      sub && subKeys ? { device, endpoint: sub.endpoint, keys: subKeys } : { device },
    );
    if (!panel.isConnected || !modal.open) return;
    const blocked = Notification.permission === "denied";
    const enabled = state.enabled && !!sub && !blocked && !state.needsReconnect;
    if (enabled && subKeys?.auth) save("pushKeysSaved", device + ":" + subKeys.auth);
    const label = enabled
      ? "Save changes"
      : state.enabled
        ? "Reconnect notifications"
        : "Turn on notifications";
    panel.innerHTML = `
    <label class="toggle push-setting"><span>Daily reminder<small>Only if you haven’t started today’s puzzle.</small></span><input id="daily-alert" type="checkbox" ${state.daily ? "checked" : ""}></label>
    <div class="time-setting"><div class="reminder-time"><label for="notify-at">Remind me at</label>
      <input type="time" required id="notify-at" value="${state.time || "09:00"}"></div>
    <small>${esc(zone.replaceAll("_", " "))}</small>
    ${state.zone && state.zone !== zone ? "<small>Previously set for " + esc(state.zone) + ". Save to switch time zones.</small>" : ""}
    </div><label class="toggle push-setting"><span>Friend beats my score<small>When a friend finishes the same Daily with more points than you.</small></span><input id="score-alert" type="checkbox" ${state.scores ? "checked" : ""}></label>
    <small>${state.synced ? "Filled in from your other devices. Turn notifications on to use them here." : "These choices apply to all your devices."}</small>
    <small role="status"></small><p class="error" role="alert">${blocked ? denied : ""}</p>
    ${blocked ? "" : '<button type="button" class="btn primary">' + icon("bell", 20) + label + "</button>"}
    ${
      enabled
        ? `<button type="button" class="test-push">${icon("bell", 18)} Send test notification</button>
      <small class="test-status" role="status"></small>`
        : blocked
          ? ""
          : '<small class="test-hint">Enable an alert on this device to send a test.</small>'
    }
    ${state.enabled ? '<button type="button" class="text disable-reminder">Turn off notifications</button>' : ""}`;
    if (enabled) wireTest(panel, device, sub, reg);
    const time = $("#notify-at", panel),
      daily = $("#daily-alert", panel),
      scores = $("#score-alert", panel);
    const submit = $(".primary", panel);
    function reflect() {
      $(".time-setting", panel).hidden = !daily.checked;
      time.disabled = !daily.checked;
      if (submit) submit.disabled = !state.enabled && !daily.checked && !scores.checked;
    }
    panel.onchange = (e) => {
      e.stopPropagation();
      reflect();
    };
    reflect();
    const error = $(".error", panel);
    async function update(on) {
      if (panel.hasAttribute("aria-busy") || (on && !time.reportValidity())) return;
      panel.setAttribute("aria-busy", "true");
      const status = $('small[role="status"]', panel);
      error.textContent = "";
      status.textContent = on ? "Connecting…" : "Turning off…";
      try {
        if (on) {
          // This call stays directly in the user gesture, including on Safari.
          const next =
            sub ||
            (await reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: bytes(state.publicKey),
            }));
          if (!panel.isConnected || !modal.open) {
            if (!sub) await next.unsubscribe().catch(() => {});
            return;
          }
          const nextKeys = next.toJSON().keys;
          await request("setReminder", {
            device,
            time: time.value || "09:00",
            zone,
            endpoint: next.endpoint,
            daily: daily.checked,
            scores: scores.checked,
            keys: nextKeys,
          });
          save("pushKeysSaved", device + ":" + (nextKeys?.auth || ""));
        } else {
          await request("disableReminder", { device });
          await sub?.unsubscribe().catch(() => {});
        }
        if (!panel.isConnected || !modal.open) return;
        cue("success");
        await back();
        toast(on ? "Notifications saved" : "Notifications turned off");
      } catch (e) {
        error.textContent =
          Notification.permission === "denied"
            ? denied
            : e.name === "NotAllowedError"
              ? "Allow notifications to turn this on."
              : e.name === "AbortError"
                ? "Push isn’t available here. Try a regular browser window."
                : e.denied
                  ? e.message
                  : "Couldn’t update this reminder. Check your connection and try again.";
      } finally {
        status.textContent = "";
        panel.removeAttribute("aria-busy");
      }
    }
    if (submit) submit.onclick = () => update(daily.checked || scores.checked);
    if (state.enabled) $(".disable-reminder", panel).onclick = () => update(false);
  } catch (e) {
    explain(
      e.denied
        ? e.message
        : "Can’t reach notifications right now. Check your connection and try again.",
    );
  }
}
