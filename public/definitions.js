// Definitions are independent of scoring. Load just the requested initial
// on first inspection. A network failure must not break the path replay.
const pages = new Map();

export async function definition(word) {
  if (typeof word !== "string" || !/^[a-z]{3,26}$/i.test(word)) return "";
  const key = word.toUpperCase(),
    initial = key[0];
  if (!pages.has(initial)) {
    const url = new URL("./glossary/" + initial + ".json", import.meta.url);
    pages.set(
      initial,
      fetch(url)
        .then((response) => {
          if (!response.ok) throw new Error("Glossary unavailable");
          return response.json();
        })
        .catch(() => {
          pages.delete(initial);
          return {};
        }),
    );
  }
  return (await pages.get(initial))[key] ?? "";
}
