// Words drawn in dots, like a station display. The dots are sampled from the page's own font, so Bangla works as well.
import { calm, h } from './dom.js';

const ink = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
const LIT = 0.45;
function sample(text, px) {
  const font = `600 ${px}px Anek, sans-serif`;
  ink.font = font;
  const cols = Math.ceil(ink.measureText(text).width) + 2, tall = Math.ceil(px * 2);
  Object.assign(ink.canvas, { width: cols, height: tall });
  ink.font = font;
  ink.fillText(text, 1, Math.round(px * 1.35));
  const { data } = ink.getImageData(0, 0, cols, tall), at = (x, y) => data[(y * cols + x) * 4 + 3] / 255;
  let top = tall, bottom = 0, left = cols, right = 0;
  for (let y = 0; y < tall; y++) for (let x = 0; x < cols; x++) if (at(x, y) > LIT) top = Math.min(top, y), bottom = y, left = Math.min(left, x), right = Math.max(right, x);
  return { cols: right - left + 1, rows: bottom - top + 1, lit: (x, y) => at(x + left, y + top) > LIT };
}
/** Two lines when one is too long: broken at the space nearest the middle. */
function broken(text) {
  const spaces = [...text.matchAll(/ /g)].map((m) => m.index).sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2));
  return spaces.length ? [text.slice(0, spaces[0]), text.slice(spaces[0] + 1)] : [text];
}

/** The text for screen readers and the same text in dots. px: font size in dots, by default the smallest that reads well; dot: largest distance between dots.
    A name that would need dots too small to read stays ordinary text. */
export function dotted(text, { px = /[\u0980-\u09ff]/.test(text) ? 22 : 17, dot = 0, least = 2, sweep = true } = {}) {
  const plain = h('span.sr', text), canvas = h('canvas'), board = h('span.dots', { 'aria-hidden': 'true' }, canvas);
  let drawn = 0;
  async function draw() {
    await document.fonts.load(`600 ${px}px Anek`, text).catch(() => {});
    const width = board.clientWidth;
    if (!width || width === drawn) return;
    drawn = width;
    let lines = [sample(text, px)];
    const most = dot || (px > 20 ? 3 : 4) + (width > 480), fewest = dot ? least : Math.max(least, 3 / (devicePixelRatio || 1));  // below three pixels a dot is a smudge
    const pitch = () => Math.min(most, width / Math.max(...lines.map((l) => l.cols)));
    if (pitch() < fewest * 1.2) lines = broken(text).map((l) => sample(l, px));
    const sharp = devicePixelRatio || 1, p = Math.floor(pitch() * sharp) / sharp;  // whole pixels, or the dots blur
    if (p < fewest) return void (board.remove(), plain.classList.remove('sr'));
    const gap = 5, cols = Math.max(...lines.map((l) => l.cols)), rows = lines.reduce((a, l) => a + l.rows, gap * (lines.length - 1));
    Object.assign(canvas, { width: Math.ceil(cols * p * sharp), height: Math.ceil(rows * p * sharp) });
    Object.assign(canvas.style, { width: `${cols * p}px`, height: `${rows * p}px` });
    const g = canvas.getContext('2d');
    g.scale(sharp, sharp);
    g.fillStyle = getComputedStyle(board).color;
    const column = (x) => {
      let y0 = 0;
      for (const l of lines) {
        for (let y = 0; x < l.cols && y < l.rows; y++) {
          if (!l.lit(x, y)) continue;
          if (p * sharp < 3) { g.fillRect(x * p, (y0 + y) * p, p, p); continue; }
          g.beginPath();
          g.arc((x + 0.5) * p, (y0 + y + 0.5) * p, p * 0.45, 0, 7);
          g.fill();
        }
        y0 += l.rows + gap;
      }
    };
    let x = 0;
    const start = performance.now(), step = (now) => {
      const to = sweep && !calm.matches ? Math.min(cols, Math.ceil(((now - start) / 420) * cols)) : cols;
      for (; x < to; x++) column(x);
      if (x < cols && drawn === width) requestAnimationFrame(step);
    };
    sweep = sweep && document.visibilityState === 'visible';
    step(start);
  }
  new ResizeObserver(draw).observe(board);
  return [plain, board];
}
