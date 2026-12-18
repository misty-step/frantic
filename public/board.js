// A stroke can travel several tiles between pointer events. Intersect its
// line segment with circular targets, visiting them in travel order. The
// empty corners are deliberate: diagonals shouldn't clip an adjacent letter.
function crossed(centers, from, to) {
  const dx = to.clientX - from.clientX,
    dy = to.clientY - from.clientY;
  const length2 = dx * dx + dy * dy;
  if (!length2) return [];
  const hits = [];
  for (const { i, x, y, radius } of centers) {
    const a = x - from.clientX,
      b = y - from.clientY;
    const t = Math.max(0, Math.min(1, (a * dx + b * dy) / length2));
    const ex = a - t * dx,
      ey = b - t * dy;
    if (ex * ex + ey * ey <= radius * radius) hits.push({ i, t });
  }
  return hits.sort((a, b) => a.t - b.t);
}

export function wireBoard(el, { onChange, onSubmit, onCancel }) {
  const tiles = [...el.querySelectorAll("button[data-i]")].sort(
    (a, b) => +a.dataset.i - +b.dataset.i,
  );
  const size = Math.sqrt(tiles.length);
  const path = [];
  const off = [];
  let stroke = null,
    destroyed = false;

  function listen(target, event, fn) {
    target.addEventListener(event, fn, { passive: false });
    off.push(() => target.removeEventListener(event, fn));
  }

  function adjacent(i, j) {
    return (
      Math.abs((i % size) - (j % size)) <= 1 &&
      Math.abs(Math.floor(i / size) - Math.floor(j / size)) <= 1
    );
  }

  function visit(i) {
    if (destroyed || !tiles[i] || tiles[i].disabled) return false;
    if (path.length && !adjacent(path.at(-1), i)) return false;
    if (path.at(-2) === i) path.pop();
    else if (path.includes(i)) return false;
    else path.push(i);
    onChange([...path]);
    return true;
  }

  function release() {
    if (!stroke) return;
    const id = stroke.id;
    stroke = null;
    if (el.hasPointerCapture?.(id)) el.releasePointerCapture(id);
  }

  function reset() {
    release();
    if (destroyed || !path.length) return;
    path.length = 0;
    onChange([]);
  }

  function cancel() {
    if (destroyed || (!stroke && !path.length)) return;
    reset();
    onCancel?.();
  }

  function submit() {
    release();
    if (destroyed || !path.length) return false;
    const word = path.splice(0);
    onSubmit(word);
    if (!destroyed) onChange([]);
    return true;
  }

  function back() {
    release();
    if (destroyed || !path.length) return false;
    path.pop();
    onChange([...path]);
    return true;
  }

  function focusTile(tile, focus) {
    for (const t of tiles) t.tabIndex = t === tile ? 0 : -1;
    if (focus) tile.focus({ preventScroll: true });
  }

  function begin(e) {
    if (e.isPrimary === false || stroke || e.button !== 0) return;
    const tile = e.target.closest("button[data-i]");
    if (!tile || tile.disabled) return;
    e.preventDefault();
    focusTile(tile, e.pointerType === "mouse");
    // Freeze hit geometry before the first press animates a tile.
    const centers = tiles.map((t, i) => {
      const r = t.getBoundingClientRect();
      return {
        i,
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        radius: Math.min(r.width, r.height) * 0.43,
      };
    });
    const i = +tile.dataset.i;
    stroke = { id: e.pointerId, centers, prev: e, retap: path.at(-1) === i, dragged: false };
    // The window listeners also carry the stroke on browsers without capture.
    try {
      el.setPointerCapture?.(e.pointerId);
    } catch {}
    visit(i);
  }

  function move(e) {
    const s = stroke;
    if (!s || s.id !== e.pointerId) return;
    if (e.cancelable) e.preventDefault();
    function sample(point) {
      for (const { i } of crossed(s.centers, s.prev, point)) {
        if (stroke !== s) return;
        if (visit(i)) s.dragged = true;
      }
      s.prev = point;
    }
    if (e.getCoalescedEvents) {
      for (const point of e.getCoalescedEvents()) sample(point);
    }
    sample(e);
  }

  function end(e) {
    if (!stroke || e.pointerId !== stroke.id) return;
    move(e);
    if (!stroke) return;
    const { dragged, retap } = stroke;
    release();
    if (dragged && path.length === 1) cancel();
    else if (dragged || retap) submit();
  }

  function tap(i) {
    if (path.at(-1) === i) submit();
    else visit(i);
  }

  // Rotation is local to each phone. Infer its quarter-turn from the first
  // row, keeping arrows aligned with the grid the player actually sees.
  function neighbor(i, key) {
    const first = tiles[0].getBoundingClientRect(),
      second = tiles[1].getBoundingClientRect();
    const angle = Math.atan2(second.top - first.top, second.left - first.left);
    const turns = Math.round(angle / (Math.PI / 2));
    const dir = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].indexOf(key);
    const j = i + [1, size, -1, -size][(dir - turns + 4) % 4];
    return tiles[j] && adjacent(i, j) ? j : i;
  }

  function keydown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || stroke) return;
    const i = tiles.indexOf(e.target.closest("button[data-i]"));
    if (i < 0) return;
    switch (e.key) {
      case "ArrowLeft":
      case "ArrowRight":
      case "ArrowUp":
      case "ArrowDown": {
        const next = neighbor(i, e.key);
        if (next !== i) focusTile(tiles[next], true);
        break;
      }
      case " ":
        if (!e.repeat) tap(i);
        break;
      case "Enter":
        if (!e.repeat) path.length ? submit() : visit(i);
        break;
      case "Backspace":
        back();
        break;
      case "Escape":
        cancel();
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  focusTile(tiles[0], false);
  listen(el, "pointerdown", begin);
  listen(window, "pointermove", move);
  listen(window, "pointerup", end);
  listen(window, "pointercancel", (e) => {
    if (stroke?.id === e.pointerId) cancel();
  });
  listen(el, "lostpointercapture", (e) => {
    if (e.target === el && stroke?.id === e.pointerId) cancel();
  });
  listen(window, "blur", cancel);
  listen(document, "visibilitychange", () => {
    if (document.hidden) cancel();
  });
  listen(el, "contextmenu", (e) => e.preventDefault());
  listen(el, "dragstart", (e) => e.preventDefault());
  listen(el, "keydown", keydown);
  // A newly focused button can still activate on Space release in Chromium.
  listen(el, "keyup", (e) => {
    if (e.key === " ") e.preventDefault();
  });
  listen(el, "click", (e) => {
    // Assistive technology can activate a button without any pointer events.
    const tile = e.target.closest("button[data-i]");
    if (tile && !e.detail && !stroke) tap(+tile.dataset.i);
  });

  return {
    submit,
    refresh() {
      if (!destroyed && path.length) onChange(path);
    },
    reset,
    back,
    destroy() {
      destroyed = true;
      release();
      for (const remove of off) remove();
    },
  };
}
