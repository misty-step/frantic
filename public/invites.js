import qr from "./qr/qrcode.mjs";
import { $, esc, btn, icon, modal, popup, toast, pop } from "./ui.js";
import { avatar } from "./avatars.js";
import { request } from "./account.js";
import { copy } from "./scorecard.js";
import { cue } from "./feel.js";

const identity = (who) =>
  `${avatar(who.cat, who.look, true)}<div><strong>${esc(who.name)}</strong><small>@${esc(who.handle)}</small></div>`;

export function showCode({ who, link }) {
  const url = location.origin + "/i/" + link;
  const code = qr(0, "M");
  code.addData(url);
  code.make();
  const native = navigator.share && (!navigator.canShare || navigator.canShare({ url }));
  popup(
    "Invite friends",
    `
    <section class="invite-print">
      <div class="invite-by">${identity(who)}</div>
      <div class="friend-code" role="img" aria-label="Scan to add @${esc(who.handle)}">${code.createSvgTag({ scalable: true })}</div>
      <b>Scan to add me</b>
    </section>
    <p>Anyone with this link can send you a request. You choose who to accept.</p>
    ${native ? btn("daily-send-invite", icon("share") + "Share invite", "btn primary") : ""}
    <div class="daily-links">${btn("daily-friends", icon("back", 17) + "Friends", "text")}${btn("daily-copy-invite", icon("copy", 18) + "Copy link", native ? "text" : "btn primary")}</div>
    <details class="reset-invite"><summary>Reset invite link</summary>
      <p>Your old link and QR code will stop working. Past scores will still open without the friend button.</p>
      <button type="button" class="text">Reset link and QR code</button>
      <div class="error" role="alert"></div>
    </details>`,
    "daily-sheet invite-sheet",
  );
  const copyLink = () => copy(url, "Invite link copied");
  $("[data-action=daily-copy-invite]", modal).onclick = copyLink;
  if (native)
    $("[data-action=daily-send-invite]", modal).onclick = async () => {
      try {
        await navigator.share({ url });
      } catch (e) {
        if (e.name !== "AbortError") await copyLink();
      }
    };
  const reset = $(".reset-invite button", modal);
  reset.onclick = async () => {
    reset.disabled = true;
    try {
      const next = await request("rotateLink", { link });
      if (!modal.open || !reset.isConnected) return;
      showCode(next);
      toast("New invite ready");
    } catch (e) {
      $(".error", reset.parentElement).textContent = e.denied
        ? e.message
        : "Couldn’t reset your link. Try again.";
    } finally {
      reset.disabled = false;
    }
  };
}

// A score carries only its ticket ID. The server resolves both forms of invite
// again on submission so stale tabs cannot send a request to a reclaimed handle.
export function invitePanel(person, compact = false) {
  const label = {
    open: "Add friend",
    incoming: "Accept request",
    friend: "Friends",
    outgoing: "Request sent",
    self: "Your invite",
  }[person.state];
  const iconName = {
    open: "group",
    incoming: "check",
    friend: "check",
    outgoing: "check",
    self: "share",
  }[person.state];
  return `<section class="invite-target ${compact ? "compact" : ""}">
    <div class="invite-by">${identity(person)}</div>
    <button type="button" class="btn ${compact ? "" : "primary"}">${icon(iconName, 19)}${label}</button>
    <div role="alert" class="error"></div>
  </section>`;
}

export function connect(person, fields, setup, friends, refresh) {
  const section = $(".invite-target", modal);
  const button = $("button", section);
  button.onclick = async () => {
    if (["friend", "outgoing"].includes(person.state)) return friends();
    if (person.state === "self") return showCode({ who: person, link: fields.link });
    if (setup) return setup();
    button.disabled = true;
    const accept = person.state === "incoming";
    try {
      await (accept ? request("accept", { id: person.id }) : request("invite", fields));
      if (!section.isConnected || !modal.open) return;
      cue(accept ? "join" : "tap");
      await refresh();
      const badge = $(".invite-target", modal);
      if (badge && modal.open) pop(badge, 0.92);
    } catch (e) {
      $(".error", section).textContent = e.denied ? e.message : "Couldn’t connect. Try again.";
      button.disabled = false;
    }
  };
}
