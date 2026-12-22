import { showCode } from "./invites.js";
import { $, esc, icon, btn, modal, popup, toast, pop } from "./ui.js";
import { avatar } from "./avatars.js";
import { cue } from "./feel.js";
import { request } from "./account.js";

function contact(row) {
  const action = (kind, label) =>
    `<button type="button" data-contact="${kind}" data-id="${row.id}" aria-label="${label} ${esc(row.handle ? "@" + row.handle : row.name)}">${label}</button>`;
  return `<li>${avatar(row.cat, row.look)}<div><strong>${esc(row.name)}</strong>${row.handle ? "<small>@" + esc(row.handle) + "</small>" : ""}</div>
 <span>${row.state === "incoming" ? action("accept", "Accept") + action("decline", "Decline") : row.state === "outgoing" ? action("cancelInvite", "Cancel") : action("removeFriend", "Remove")}</span></li>`;
}

export function showFriends({ who, contacts, day, link }, edit) {
  const group = (state, title) => {
    const rows = contacts.filter((r) => r.state === state);
    return rows.length
      ? `<section><h3>${title} <b>${rows.length}</b></h3><ul>${rows.map(contact).join("")}</ul></section>`
      : "";
  };
  const other = contacts.find((c) => c.state === "friend") ||
    contacts[0] || { cat: who.cat === 1 ? 7 : 1, look: [1, 1, 4, 2] };
  popup(
    "Friends",
    `<div class="duo" aria-hidden="true">${avatar(who.cat, who.look, true)}${icon("bolt", 52)}${avatar(other.cat, other.look, true)}</div>
 ${
   who.handle
     ? `<div class="my-handle"><span>You’re <b>@${esc(who.handle)}</b></span>${btn("daily-copy-handle", icon("copy", 15) + "Copy", "text")}</div>
 <button type="button" class="invite-open">${icon("qr", 22)} Invite by link or QR code ${icon("arrow", 18)}</button>
 <form id="new-friend"><label for="find-handle">Add a friend</label><div><input id="find-handle" aria-label="Friend’s handle" placeholder="@handle" required maxlength="17" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false">
 <button type="submit">Send request</button></div></form>`
     : `<p>Pick a public handle so friends can find you.</p><button class="btn primary pick-handle">Choose a handle ${icon("arrow", 18)}</button>`
 }
 <div class="error" role="alert"></div>
 ${group("incoming", "Requests")}${group("friend", "My friends")}${group("outgoing", "Sent")}
 ${contacts.length ? "" : "<p>Once a friend accepts, you’ll see each other on the Friends leaderboard.</p>"}
 ${btn("daily-circle", icon("trophy", 19) + "Friends leaderboard", "btn primary friends-board", 'data-day="' + day + '"')}
 <div class="daily-links">${btn("games", icon("back", 16) + "My games", "text")}${btn("daily-reminder", icon("bell", 17) + "Score alerts", "text")}</div>`,
    "daily-sheet friends",
  );
  const marker = $(".duo", modal),
    error = $(".error", modal);
  const form = $("#new-friend");
  // Two players can leave this sheet open while exchanging requests.
  // Never replace a draft, a focused control or a removal confirmation.
  const available = () => marker.isConnected && modal.open;
  const idle = () =>
    available() &&
    !document.hidden &&
    !marker.dataset.busy &&
    !$("#find-handle")?.value &&
    !form?.contains(document.activeElement) &&
    !$("[data-contact]:focus", modal) &&
    !$("[data-confirm]", modal);
  async function refresh() {
    if (!available()) return;
    if (idle()) {
      try {
        const next = await request("friends");
        if (
          idle() &&
          (next.link !== link ||
            next.day !== day ||
            JSON.stringify(next.contacts) !== JSON.stringify(contacts))
        ) {
          showFriends(next, edit);
          return;
        }
      } catch {
        /* Keep the existing list usable while offline. */
      }
    }
    if (available()) setTimeout(refresh, 8000);
  }
  setTimeout(refresh, 8000);
  const messages = {
    invite: "Request sent",
    accept: "You’re friends!",
    removeFriend: "Friend removed",
    cancelInvite: "Request canceled",
    decline: "Request declined",
  };
  async function update(type, fields) {
    if (marker.dataset.busy) return;
    marker.dataset.busy = "1";
    error.textContent = "";
    try {
      const data = await request(type, fields);
      if (!marker.isConnected || !modal.open) return;
      showFriends(data, edit);
      if (type === "accept") pop($(".duo", modal), 0.88);
      cue(type === "accept" ? "join" : "tap");
      toast(messages[type]);
    } catch (e) {
      error.textContent = e.denied
        ? e.message
        : "Couldn’t update friends. Reopen Friends and try again.";
      error.scrollIntoView({ block: "nearest" });
      cue("miss");
    } finally {
      delete marker.dataset.busy;
    }
  }
  if (form) {
    $(".invite-open", modal).onclick = () => showCode({ who, link });
    form.onsubmit = (e) => {
      e.preventDefault();
      e.stopPropagation();
      update("invite", { handle: $("#find-handle").value });
    };
  } else $(".pick-handle", modal).onclick = () => edit(who);
  modal.querySelectorAll("[data-contact]").forEach(
    (button) =>
      (button.onclick = () => {
        const { contact, id } = button.dataset;
        if (contact === "removeFriend" && !button.dataset.confirm) {
          button.dataset.confirm = "1";
          button.textContent = "Confirm?";
          button.setAttribute("aria-label", "Confirm removal");
          button.onblur = () => {
            delete button.dataset.confirm;
            button.textContent = "Remove";
            button.setAttribute("aria-label", "Remove friend");
          };
          return;
        }
        update(contact, { id });
      }),
  );
}
