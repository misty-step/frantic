import { MAX_SEATS, catNames as names } from "./capacity.js";
import { avatar } from "./avatars.js";
import { cue } from "./feel.js";

const all = Array.from({ length: MAX_SEATS }, (_, i) => i);
const random = (list) => list[Math.floor(Math.random() * list.length)];
export const noRoom = "No open room with that code.";

export function chooseCat(form, lookup) {
  const code = form.elements.code;
  const grid = form.querySelector("#cats");
  const error = form.querySelector(".error");
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.setAttribute("aria-controls", "cats");
  form.querySelector("#portrait").append(trigger);
  let cat = random(all),
    automatic = true,
    taken = [],
    mine = null,
    revision = 0,
    pending = null,
    closed = null; // { room, error }: a code the server has already refused
  function draw(open) {
    trigger.innerHTML = avatar(cat) + "<span>" + (mine !== null ? "Yours" : "Change") + "</span>";
    trigger.disabled = mine !== null;
    trigger.setAttribute(
      "aria-label",
      (trigger.disabled ? "Your cat, " : "Change cat, ") + names[cat],
    );
    grid.hidden = !open || trigger.disabled;
    trigger.setAttribute("aria-expanded", String(!grid.hidden));
    if (!grid.hidden) {
      grid.innerHTML = all
        .map((i) => {
          const claimed = taken.includes(i);
          return (
            '<button type="button" aria-label="' +
            names[i] +
            (claimed ? ", taken" : "") +
            '" aria-pressed="' +
            (cat === i) +
            '" data-cat="' +
            i +
            '" ' +
            (claimed ? "disabled" : "") +
            ">" +
            avatar(i) +
            "</button>"
          );
        })
        .join("");
    }
  }
  async function refresh() {
    const ticket = ++revision;
    const room = code?.value.trim().toUpperCase();
    if (!room || room.length !== 4) return;
    if (closed?.room === room) {
      error.textContent = closed.error.message;
      return;
    }
    let status;
    try {
      const request = lookup(room);
      pending = { room, request };
      status = await request;
    } catch (err) {
      if (err.message !== noRoom) return;
      closed = { room, error: err };
      if (ticket === revision && form.isConnected) error.textContent = err.message;
      return;
    }
    if (ticket !== revision || !form.isConnected || !form.closest("dialog").open) return;
    ({ taken, mine } = status);
    const free = all.filter((i) => !taken.includes(i));
    let open = !grid.hidden;
    if (mine !== null) cat = mine;
    else if (!free.length) error.textContent = "This room is full.";
    else if (taken.includes(cat)) {
      if (!automatic) {
        error.textContent = "That cat was taken. Pick another or keep this suggestion.";
        open = true;
      }
      automatic = true;
      cat = random(free);
    }
    draw(open);
  }
  code?.addEventListener("input", () => {
    if (mine !== null) automatic = true;
    mine = null;
    taken = [];
    error.textContent = "";
    draw(!grid.hidden);
    refresh();
  });
  trigger.onclick = () => {
    cue("tap");
    draw(grid.hidden);
    if (!grid.hidden) refresh();
  };
  grid.onclick = (e) => {
    const button = e.target.closest("button[data-cat]");
    if (!button || button.disabled) return;
    cat = Number(button.dataset.cat);
    automatic = false;
    error.textContent = "";
    cue("join");
    draw(false);
    trigger.focus({ preventScroll: true });
  };
  // Enter in the code field answers the code first. A refused one keeps its message
  // in view, without the browser's name prompt covering it.
  code?.addEventListener("keydown", async (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const room = code.value.trim().toUpperCase();
    if (!(await refusal(room)) && form.isConnected && code.value.trim().toUpperCase() === room)
      form.requestSubmit();
  });
  // Joining reuses the lookup's answer, so a bad code is only sent once.
  async function refusal(room) {
    if (pending?.room === room) await pending.request.catch(() => {});
    await null;
    return closed?.room === room ? closed.error : null;
  }
  draw(false);
  refresh();
  return {
    choice: () => ({ cat, automatic }),
    refresh,
    refusal,
    refuse(room, error) {
      closed = { room, error };
    },
  };
}
