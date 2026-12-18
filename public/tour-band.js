// Only move the portraits during a drag. Commit the new order on release so
// an interrupted gesture never changes a score or a saved band.
export function wireBand(lineup, onMove, onTick) {
  const cats = [...lineup.querySelectorAll(".band-cat")];
  if (cats.length < 2) return;
  lineup.classList.add("sortable");
  let drag,
    suppressClick = false;
  lineup.ondragstart = (event) => event.preventDefault();
  lineup.onclick = (event) => {
    if (suppressClick && event.detail) {
      event.preventDefault();
      event.stopPropagation();
    }
    suppressClick = false;
  };
  lineup.onpointerdown = (event) => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    const cat = event.target.closest(".band-cat");
    if (!cat) return;
    const from = cats.indexOf(cat);
    cat.setPointerCapture(event.pointerId);
    drag = {
      cat,
      from,
      to: from,
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      pitch: cats[1].offsetLeft - cats[0].offsetLeft,
    };
  };
  lineup.onpointermove = (event) => {
    if (drag?.id !== event.pointerId) return;
    const { cat, from, x, y, pitch } = drag;
    const dx = event.clientX - x;
    const dy = event.clientY - y;
    if (!suppressClick && Math.hypot(dx, dy) < 7) return;
    suppressClick = true;
    cat.classList.add("lifted");
    const bounds = lineup.getBoundingClientRect();
    const inside =
      event.clientY >= bounds.top - 30 &&
      event.clientY <= bounds.bottom + 30 &&
      event.clientX >= bounds.left - 10 &&
      event.clientX <= bounds.right + 10;
    const to = inside
      ? Math.max(0, Math.min(cats.length - 1, from + Math.round(dx / pitch)))
      : from;
    cat.style.translate = `${Math.max(-from * pitch, Math.min((cats.length - 1 - from) * pitch, dx))}px -7px`;
    if (drag.to === to) return;
    drag.to = to;
    cats.forEach((c, i) => {
      if (i === from) return;
      const step = i > from && i <= to ? -1 : i < from && i >= to ? 1 : 0;
      c.style.translate = step * pitch + "px";
    });
    onTick();
  };
  function finish(event) {
    if (drag?.id !== event.pointerId) return;
    const { cat, from, to } = drag;
    drag = null;
    cat.classList.remove("lifted");
    for (const c of cats) c.style.translate = "";
    if (event.type !== "pointerup" || from === to || !onMove(from, to)) return;
    // Keep the same nodes and focus, including when a word is partially traced.
    lineup.insertBefore(cat, to < from ? cats[to] : cats[to].nextElementSibling);
    cats.splice(to, 0, ...cats.splice(from, 1));
    cats.forEach((c, i) => (c.dataset.value = i));
  }
  lineup.onpointerup = lineup.onpointercancel = lineup.onlostpointercapture = finish;
}
