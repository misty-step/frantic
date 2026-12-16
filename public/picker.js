import { MAX_SEATS } from "./capacity.js";
import { avatar } from "./avatars.js";
import { cue } from "./feel.js";

const names = [
  "Star",
  "Gasp",
  "Fuzz",
  "Crown",
  "Patch",
  "Specs",
  "Chef",
  "Blep",
  "DJ",
  "Top hat",
  "Grump",
  "Party",
  "Bolt",
  "Bow",
  "Pirate",
  "Hearts",
  "Punk",
  "Sphinx",
  "Cap",
  "Sheriff",
  "Sleepy",
  "Halo",
  "Pilot",
  "Beret",
];
const all = Array.from({ length: MAX_SEATS }, (_, i) => i);
const random = (list) => list[Math.floor(Math.random() * list.length)];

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
    revision = 0;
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
    let status;
    try {
      status = await lookup(room);
    } catch {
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
  draw(false);
  refresh();
  return { choice: () => ({ cat, automatic }), refresh };
}
