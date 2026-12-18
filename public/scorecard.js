import { track } from "./metrics.js";
import { $, btn, icon, modal, popup, toast } from "./ui.js";
import { request } from "./account.js";

export async function copy(text, success) {
  try {
    await navigator.clipboard.writeText(text);
    toast(success);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.readOnly = true;
    field.value = text;
    field.setAttribute("aria-label", "Select and copy");
    modal.append(field);
    field.select();
  }
}

export async function share(room) {
  popup(
    "Share score",
    '<div id="card" role="status">Making your card…</div>',
    "daily-sheet score-sheet",
  );
  const card = $("#card");
  let ticket;
  try {
    ticket = await request("share", { day: room.day });
  } catch {
    if (card.isConnected)
      card.replaceChildren("Couldn’t load your score. Check your connection and try again.");
    if (card.isConnected)
      card.insertAdjacentHTML("afterend", btn("daily-share", "Try again", "btn primary"));
    return;
  }
  if (!card.isConnected || !modal.open) return;
  const url = location.origin + "/s/" + ticket.id;
  const image = document.createElement("img");
  const player = room.players[0];
  image.alt = `Frantic Daily · ${room.day} · ${player.points} points · ${player.count} words · Longest ${Math.max(0, ...room.words.map((w) => w.word.length))} letters · ${room.streak} day streak`;
  image.width = 1200;
  image.height = 630;
  image.onload = () => {
    if (card.isConnected) $("#download", modal).hidden = false;
  };
  image.onerror = () => {
    card.textContent = image.alt;
  };
  image.src = url + ".png";
  card.replaceChildren(image);
  const native = navigator.share && (!navigator.canShare || navigator.canShare({ url }));
  card.insertAdjacentHTML(
    "afterend",
    (ticket.social
      ? "<small>Anyone with this link can play and send you a friend request.</small>"
      : "<small>Friends can tap your score to play today’s puzzle.</small>") +
      (native
        ? btn("daily-send", icon("share") + "Share score", "btn primary")
        : btn("daily-copy", icon("copy") + "Copy score link", "btn primary")) +
      '<div class="daily-links">' +
      (native ? btn("daily-copy", icon("copy", 18) + "Copy link", "text") : "") +
      `<a id="download" class="text" download="frantic-${room.day}.png" href="${image.src}" hidden>${icon("download", 18)}Save image</a></div>`,
  );
  const shared = () => track("score_shared", { mode: "daily", size: room.settings.size });
  const copyLink = async () => {
    if (await copy(url, "Score link copied")) shared();
  };
  $("[data-action=daily-copy]", modal).onclick = copyLink;
  if (native)
    $("[data-action=daily-send]", modal).onclick = async () => {
      // One URL, without text or files. Messages builds the card from Open Graph.
      try {
        await navigator.share({ url });
        shared();
      } catch (e) {
        if (e.name !== "AbortError") await copyLink();
      }
    };
}
