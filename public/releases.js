import { openFilm } from "./film.js";
import { get, toast, modal } from "./ui.js";
import { createTheme } from "./manaburn/src/theme.mjs";
import { syncThemeChrome } from "./theme-icons.js";

const theme = createTheme();
const sync = () => syncThemeChrome(theme);
theme.subscribe(sync);
sync();
for (const link of document.querySelectorAll(".screen")) {
  link.onclick = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openFilm({ ...link.dataset, wide: link.href }, get("sound", "on") === "on");
  };
}
modal.onclick = (event) => {
  if (event.target.closest("[data-action=close]")) modal.close();
  else if (event.target === modal) {
    const box = modal.getBoundingClientRect();
    if (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    )
      modal.close();
  }
};
for (const button of document.querySelectorAll(".share-note")) {
  button.hidden = false;
  const url = location.origin + button.dataset.link;
  const native =
    window.matchMedia("(pointer:coarse)").matches &&
    navigator.share &&
    (!navigator.canShare || navigator.canShare({ url }));
  if (!native) button.lastChild.textContent = "Copy link";
  button.onclick = async () => {
    if (native) {
      try {
        await navigator.share({ url });
        return;
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast("Release link copied");
    } catch {
      const field = document.createElement("input");
      field.readOnly = true;
      field.value = url;
      field.setAttribute("aria-label", "Copy release link");
      button.replaceWith(field);
      field.select();
    }
  };
}
