// Where a ladybug may crawl: the top edges of the windows on the screen, only
// the parts nothing in front covers. Pure, so it can be tested (and moves with
// the windows as they are dragged about).
export const EDGE_PAD = 14; // kept off a window's corners
export const MIN_LEN = 70;  // a stretch shorter than this is not worth walking

// `windows` are front to back: { id, x, y, w, h }. A window's top edge is hidden
// where a window in front of it reaches over it. Returns { id, y, x0, x1 }.
export function edges(windows) {
  const out = [];
  windows.forEach((win, i) => {
    let spans = [[win.x + EDGE_PAD, win.x + win.w - EDGE_PAD]];
    for (const front of windows.slice(0, i)) {
      if (win.y < front.y || win.y > front.y + front.h) continue;
      const cut = [front.x, front.x + front.w];
      spans = spans.flatMap(([a, b]) => (cut[1] <= a || cut[0] >= b ? [[a, b]] : [[a, Math.min(b, cut[0])], [Math.max(a, cut[1]), b]].filter(([p, q]) => q > p)));
    }
    for (const [x0, x1] of spans) if (x1 - x0 >= MIN_LEN) out.push({ id: win.id, y: win.y, x0, x1 });
  });
  return out;
}

// Is a spot (x, a ladybug's width wide) still on a visible stretch of that window's edge?
export function stillOn(windows, id, x, width = 24) {
  return edges(windows).some((e) => e.id === id && x >= e.x0 - 2 && x + width <= e.x1 + 2);
}
