import { $, modal, popup } from "./ui.js";

export function openFilm({ title, wide, vertical: portrait, track }, sound) {
  // Choose once per viewing. Rotating the phone must not restart the film.
  const vertical = matchMedia(
    "(max-width: 810px), (pointer: coarse) and (max-height: 540px)",
  ).matches;
  const src = vertical ? portrait : wide;
  popup(title, "<video controls playsinline></video>", vertical ? "trailer vertical" : "trailer");
  const video = $("video", modal);
  video.setAttribute("aria-label", "Frantic " + title);
  video.muted = !sound;
  const captions = document.createElement("track");
  captions.kind = "captions";
  captions.label = "English";
  captions.srclang = "en";
  captions.src = track;
  video.append(captions);
  video.onerror = () => {
    const message = document.createElement("p");
    message.textContent = "Couldn’t load the film. Close and try again.";
    video.replaceWith(message);
  };
  modal.addEventListener(
    "close",
    () => {
      video.onerror = null;
      video.pause();
      video.removeAttribute("src");
      video.load();
    },
    { once: true },
  );
  video.src = src;
  // Native controls remain available if the browser requires another play gesture.
  video.play().catch(() => {});
}
