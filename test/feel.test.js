import assert from "node:assert/strict";
import test from "node:test";
import { wireBoard } from "../public/board.js";

// Feed the real gesture handlers sparse pointer samples. A dense stream of
// synthetic moves would hide dropped letters on a fast swipe.
function fixture(t, size = 4) {
  const grid = new EventTarget();
  const focus = [];
  const tiles = Array.from({ length: size * size }, (_, i) => ({
    dataset: { i: String(i) },
    closest() {
      return this;
    },
    focus() {
      focus.push(i);
    },
    getBoundingClientRect() {
      return { left: (i % size) * 80, top: Math.floor(i / size) * 80, width: 70, height: 70 };
    },
  }));
  grid.querySelectorAll = () => tiles;
  globalThis.window = new EventTarget();
  globalThis.document = new EventTarget();
  const submissions = [],
    changes = [];
  const board = wireBoard(grid, {
    onChange: (path) => changes.push(path),
    onSubmit: (path) => submissions.push(path),
  });
  t.after(() => {
    board.destroy();
    delete globalThis.window;
    delete globalThis.document;
  });
  function send(type, i, props = {}) {
    const rect = tiles[i].getBoundingClientRect();
    const e = Object.assign(new Event(type, { cancelable: true }), {
      clientX: rect.left + 35,
      clientY: rect.top + 35,
      pointerId: 1,
      button: 0,
      ...props,
    });
    Object.defineProperty(e, "target", { value: tiles[i] });
    const target = ["pointermove", "pointerup", "pointercancel"].includes(type) ? window : grid;
    target.dispatchEvent(e);
    return e.defaultPrevented;
  }
  function tap(i) {
    send("pointerdown", i);
    send("pointerup", i);
  }
  return { board, send, tap, changes, submissions, tiles, focus };
}

test("a fast 5×5 diagonal crosses the intended tiles only, even on release", (t) => {
  const { send, submissions } = fixture(t, 5);
  send("pointerdown", 0);
  send("pointermove", 12, { clientX: 218 }); // off the diagonal by a third of a tile
  send("pointerup", 24);
  assert.deepEqual(submissions, [[0, 6, 12, 18, 24]]);
});

test("swept retracing unwinds the trail and can branch without lifting", (t) => {
  const { send, submissions, changes } = fixture(t);
  send("pointerdown", 0);
  send("pointermove", 3);
  send("pointermove", 1);
  assert.deepEqual(changes.at(-1), [0, 1]);
  send("pointerup", 13);
  assert.deepEqual(submissions, [[0, 1, 5, 9, 13]]);
});

test("cancel and destroy abandon the gesture, repeated taps submit once", (t) => {
  const { board, tap, send, submissions } = fixture(t);
  send("pointerdown", 2);
  send("pointermove", 10);
  send("pointercancel", 10);
  tap(1);
  tap(2);
  tap(6);
  tap(1); // already in use, not the preceding tile
  tap(6);
  board.destroy();
  send("pointerdown", 0);
  send("pointerup", 3);
  assert.deepEqual(submissions, [[1, 2, 6]]);
});

test("Space handles selection without another native click on release", (t) => {
  const { send, submissions } = fixture(t);
  for (const i of [0, 1, 6]) {
    assert.equal(send("keydown", i, { key: " " }), true);
    assert.equal(send("keyup", i, { key: " " }), true);
  }
  send("keydown", 6, { key: "Enter" });
  assert.deepEqual(submissions, [[0, 1, 6]]);
});

test("arrows follow the visible grid when the player rotates it", (t) => {
  const { send, tiles, focus } = fixture(t);
  send("keydown", 0, { key: "ArrowRight" });
  for (const [i, tile] of tiles.entries()) {
    tile.getBoundingClientRect = () => ({
      left: (3 - Math.floor(i / 4)) * 80,
      top: (i % 4) * 80,
      width: 70,
      height: 70,
    });
  }
  send("keydown", 0, { key: "ArrowLeft" });
  send("keydown", 0, { key: "ArrowDown" });
  send("keydown", 0, { key: "ArrowRight" }); // already at the edge
  assert.deepEqual(focus, [1, 4, 1]);
});
