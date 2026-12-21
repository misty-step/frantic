// Keep document night class, theme-color meta, and browser-tab favicons synced with Manaburn theme.
export function syncThemeChrome(theme, doc = document) {
  const dark = theme.resolved === "dark";
  doc.documentElement.classList.toggle("night", dark);
  const meta = doc.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = dark ? "#19181b" : "#d0fb37";
  const pref = theme.preference;
  for (const link of doc.querySelectorAll("link[data-theme-icon]")) {
    const kind = link.dataset.themeIcon;
    if (pref === "system") {
      link.rel = "icon";
      link.media = `(prefers-color-scheme: ${kind})`;
    } else {
      const match = kind === theme.resolved;
      link.rel = match ? "icon" : "alternate icon";
      link.media = match ? "all" : "not all";
    }
  }
}
