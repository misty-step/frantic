import { createTheme } from "./manaburn/src/theme.mjs";

const theme = createTheme();
const order = ["system", "light", "dark"];
const labels = { system: "System", light: "Light", dark: "Dark" };
const icons = {
  system:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor" stroke="none"/></svg>',
  light:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M4.9 4.9l2.1 2.1m10 10 2.1 2.1M2 12h3m14 0h3M4.9 19.1 7 17m10-10 2.1-2.1"/></svg>',
  dark:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/></svg>',
};

const button = document.getElementById("theme-cycle");

function render() {
  document.documentElement.classList.toggle("night", theme.resolved === "dark");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme.resolved === "light" ? "#d0fb37" : "#19181b";
  if (!button) return;
  const current = order.includes(theme.preference) ? theme.preference : "system";
  const next = order[(order.indexOf(current) + 1) % order.length];
  button.innerHTML = icons[current];
  const label = `Theme: ${labels[current]}. Switch to ${labels[next]}`;
  button.setAttribute("aria-label", label);
  button.title = label;
}

theme.subscribe(render);
render();

if (button) {
  button.addEventListener("click", () => {
    const current = order.includes(theme.preference) ? theme.preference : "system";
    const next = order[(order.indexOf(current) + 1) % order.length];
    theme.set(next);
  });
}
