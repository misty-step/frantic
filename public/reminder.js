import { $, popup, modal, btn, icon, esc, get, save, toast } from "./ui.js";
import { avatar } from "./avatars.js";
import { request } from "./account.js";
import { cue } from "./feel.js";

function bytes(key) {
  return Uint8Array.from(atob(key.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
    c.charCodeAt(0),
  );
}

const denied =
  "Notifications are blocked. Allow them in your browser or device settings, then reopen this screen.";

export async function reminders(back) {
  popup(
    "Notifications",
    `<div class="reminder-art">${avatar(1)}${icon("bell", 48)}
      <strong>Stay in<br>the race.</strong></div>

    <div class="reminder-controls"><small role="status">Checking this device…</small></div>`,
    "daily-sheet reminder-sheet",
  );
  const panel = $(".reminder-controls");
  const closeButton = btn("games", icon("back", 18) + "My games", "text");
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  const explain = (message) => {
    panel.innerHTML = "<p>" + esc(message) + "</p>" + closeButton;
  };
  if (ios && !installed)
    return explain(
      "On iPhone or iPad, open Frantic in Safari. Tap Share → Add to Home Screen. Open the new icon, sign in and open Notifications.",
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
    const [state, reg] = await Promise.all([
      request("reminder", { device }),
      navigator.serviceWorker
        .register("/daily-worker.js")
        .then(() => navigator.serviceWorker.ready),
    ]);
    const sub = await reg.pushManager.getSubscription();
    if (!panel.isConnected || !modal.open) return;
    const blocked = Notification.permission === "denied";
    const enabled = state.enabled && !!sub && !blocked;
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
    <small role="status"></small><p class="error" role="alert">${blocked ? denied : ""}</p>
    ${blocked ? "" : '<button type="button" class="btn primary">' + icon("bell", 20) + label + "</button>"}
    ${state.enabled ? '<button type="button" class="text disable-reminder">Turn off notifications</button>' : ""}
    ${closeButton}`;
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
      const status = $('[role="status"]', panel);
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
          await request("setReminder", {
            device,
            time: time.value || "09:00",
            zone,
            endpoint: next.endpoint,
            daily: daily.checked,
            scores: scores.checked,
            keys: scores.checked ? next.toJSON().keys : undefined,
          });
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
