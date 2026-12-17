import { $, esc, icon, popup, modal, toast, pop, reduce } from "./ui.js";
import { catNames } from "./capacity.js";
import { avatar } from "./avatars.js";
import { moods, frames, hats, inks, colors } from "./stickers.js";
import { request } from "./account.js";
import { cue } from "./feel.js";

const categories = ["Cat", "Mood", "Glasses", "Hats", "Ink"];
const sets = [catNames, moods, frames, hats, inks];
const bases = [
  1, 2, 7, 10, 17, 20, 4, 12, 16, 13, 3, 5, 6, 8, 9, 11, 14, 15, 18, 19, 21, 22, 23, 0,
];
const buttons = (selector, root) => Array.from(root.querySelectorAll(selector));

export function editProfile(who, back) {
  const original = [who.cat, ...(who.look ?? [0, 0, 0, 0])];
  let design = original.slice(),
    tab = 0;
  const suggested = who.handle || who.name.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  popup(
    "Daily profile",
    `<form id="costume">
    <div class="press">
      <div class="cat-preview"></div>
      <button type="button" class="undo" aria-label="Undo cat changes" title="Reset cat">${icon("undo", 21)}</button>
      <button type="button" class="surprise" aria-label="Randomize cat" title="Randomize cat">${icon("dice", 24)}</button>
      <span role="status" class="style-tag"></span>
    </div>
    <div class="parts" role="group" aria-label="Customize your cat">
      ${categories.map((name, i) => `<button type="button" data-part="${i}">${name}</button>`).join("")}
    </div>
    <div class="looks" role="group"></div>
    <div class="public-fields">
      <label>Display name<input name="nickname" maxlength="20" required autocomplete="nickname" value="${esc(who.name)}"></label>
      <label>Handle<span class="at"><input name="handle" maxlength="16" required autocorrect="off" autocapitalize="none" spellcheck="false" autocomplete="off" value="${esc(suggested)}"></span></label>
    </div>
    <small>Public on the Daily leaderboard.</small>
    <div class="error" role="alert"></div>
    <button class="btn primary" type="submit">Save profile ${icon("check")}</button>
    ${who.handle ? '<button type="button" class="remove-profile text">Use original profile</button>' : ""}
  </form>`,
    "daily-sheet profile-sheet",
    back,
  );
  const form = $("#costume"),
    grid = $(".looks", form),
    picture = $(".cat-preview", form);
  const undo = $(".undo", form);
  function portrait(bounce = false) {
    picture.innerHTML = avatar(design[0], design.slice(1), true);
    if (bounce && !reduce.matches) pop(picture, 0.78);
    $(".style-tag", form).textContent = sets[tab][design[tab]];
    undo.disabled = design.every((v, i) => v === original[i]);
    buttons("[data-pick]", grid).forEach((b) =>
      b.setAttribute("aria-pressed", Number(b.dataset.pick) === design[tab]),
    );
  }
  function show() {
    buttons("[data-part]", form).forEach((b) =>
      b.setAttribute("aria-pressed", Number(b.dataset.part) === tab),
    );
    const group = sets[tab];
    grid.dataset.group = tab;
    grid.setAttribute("aria-label", categories[tab]);
    grid.innerHTML = (tab === 0 ? bases : group.map((_, i) => i))
      .map((i) => {
        const option = design.slice();
        option[tab] = i;
        // Keep the eyes readable when comparing expressions under solid lenses.
        if (tab === 1) option[2] = 0;
        const art =
          tab === 4
            ? `<span class="swatch" style="background:${colors[i]}"></span>`
            : tab === 0
              ? avatar(i)
              : avatar(option[0], option.slice(1));
        return `<button type="button" data-pick="${i}" title="${group[i]}" aria-label="${group[i]}">${art}${tab ? `<span class="choice-label">${group[i]}</span>` : ""}</button>`;
      })
      .join("");
    portrait();
  }
  show();
  form.addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if (!button || button.type === "submit") return;
    if (button.hasAttribute("data-part")) {
      tab = Number(button.dataset.part);
      show();
      cue("tap");
    } else if (button.hasAttribute("data-pick")) {
      design[tab] = Number(button.dataset.pick);
      portrait(true);
      cue("tile", tab + 1);
    } else if (button === undo || button.classList.contains("surprise")) {
      design =
        button === undo
          ? original.slice()
          : sets.map((items, i) =>
              i === 0
                ? bases[Math.floor(Math.random() * 8)]
                : Math.floor(Math.random() * items.length),
            );
      show();
      if (!reduce.matches)
        picture.animate(
          [
            { transform: "rotate(-12deg) scale(.75)" },
            { transform: "rotate(5deg) scale(1.12)", offset: 0.68 },
            { transform: "none" },
          ],
          { duration: 320 },
        );
      cue(button === undo ? "back" : "join");
    } else if (button.classList.contains("remove-profile")) {
      if (button.dataset.confirm) save(true);
      else {
        button.textContent = "Release @" + who.handle + " and reset?";
        button.dataset.confirm = "1";
      }
    }
  });
  async function save(reset = false) {
    if (form.hasAttribute("aria-busy")) return;
    const error = $(".error", form);
    error.textContent = "";
    form.setAttribute("aria-busy", "true");
    try {
      const fields = new FormData(form);
      await request(reset ? "resetProfile" : "profile", {
        name: fields.get("nickname"),
        handle: fields.get("handle"),
        cat: design[0],
        look: design.slice(1),
      });
      if (!form.isConnected || !modal.open) return;
      cue("success", 6);
      await back();
      toast(reset ? "Original profile restored" : "Daily profile saved");
    } catch (err) {
      if (!form.isConnected) return;
      error.textContent =
        err instanceof TypeError ? "Check your connection and try again." : err.message;
      if (/handle/i.test(err.message)) form.elements.handle.focus();
      error.scrollIntoView({ block: "nearest" });
      cue("miss");
    } finally {
      form.removeAttribute("aria-busy");
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    save();
  };
}
