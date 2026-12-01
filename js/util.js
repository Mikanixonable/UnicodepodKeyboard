// Small shared helpers with no dependency on any other App module -- kept
// first in load order (before data.js) so everything else can use it.

(function () {

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

// localStorage helpers: every module reads/writes with a try/catch (storage
// disabled / full / quota errors are swallowed, matching prior per-file
// behavior) and either raw strings or JSON. Callers choose the raw or JSON
// variant depending on what they stored -- these do not change the on-disk
// format, just where the try/catch lives.
function storageGet(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v;
  } catch {
    return fallback;
  }
}

function storageSet(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage disabled / full */ }
}

function storageGetJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function storageSetJson(key, value) {
  storageSet(key, JSON.stringify(value));
}

// Touch browsers (iOS Safari in particular) don't reliably fire contextmenu
// on long-press, so every tappable board implements the same fallback: a
// non-mouse pointerdown starts a timer that opens the context menu and
// suppresses the click that follows the release; moving >10px (the touch
// turned into a scroll) or releasing early cancels it as a normal tap.
// Desktop right-click goes through the plain contextmenu event.
const LONG_PRESS_MS = 450;
const LONG_PRESS_MOVE_PX = 10;

// Wires tap + long-press/right-click menu on `root` (may be a container with
// event delegation -- `resolve(e.target)` maps the event target to an id, or
// null/undefined for "not a tappable element").
//   onTap(id)          -- normal click/tap
//   onMenu(id, x, y)   -- long-press or right-click
//   suppressOnCancel   -- also swallow the next click after pointercancel
//   stopSuppressedClick-- stopImmediatePropagation() on the swallowed click
//   onPressStart(e) / onPressEnd() -- optional visual press-feedback hooks
function bindLongPressMenu(root, opts) {
  const {
    resolve, onTap, onMenu, delay = LONG_PRESS_MS,
    suppressOnCancel = false, stopSuppressedClick = false,
    onPressStart = null, onPressEnd = null,
  } = opts;
  let timer = null, suppress = false, xy = null;
  const clearTimer = () => { clearTimeout(timer); timer = null; };

  root.addEventListener('pointerdown', (e) => {
    const id = resolve(e.target);
    if (id == null) return;
    suppress = false;
    xy = { x: e.clientX, y: e.clientY };
    if (e.pointerType !== 'mouse') {
      if (onPressStart) onPressStart(e);
      clearTimer();
      timer = setTimeout(() => {
        suppress = true;
        onMenu(id, xy.x, xy.y);
      }, delay);
    }
  });
  root.addEventListener('pointermove', (e) => {
    if (xy && Math.hypot(e.clientX - xy.x, e.clientY - xy.y) > LONG_PRESS_MOVE_PX) {
      clearTimer();
      if (onPressEnd) onPressEnd();
    }
  });
  root.addEventListener('pointerup', () => { clearTimer(); if (onPressEnd) onPressEnd(); });
  root.addEventListener('pointercancel', () => {
    clearTimer();
    if (onPressEnd) onPressEnd();
    if (suppressOnCancel) suppress = true;
  });
  root.addEventListener('click', (e) => {
    const id = resolve(e.target);
    if (id == null) return;
    if (suppress) {
      suppress = false;
      if (stopSuppressedClick) e.stopImmediatePropagation();
      return;
    }
    onTap(id);
  });
  root.addEventListener('contextmenu', (e) => {
    const id = resolve(e.target);
    if (id == null) return;
    e.preventDefault();
    onMenu(id, e.clientX, e.clientY);
  });
}

// Unique codepoints in a string, in order of first appearance.
function distinctCodepoints(str) {
  const seen = new Set();
  const list = [];
  for (const ch of str) {
    const cp = ch.codePointAt(0);
    if (!seen.has(cp)) { seen.add(cp); list.push(cp); }
  }
  return list;
}

// Same copy-with-fallback approach as OutputArea.copy() (Clipboard API,
// falling back to a hidden textarea + execCommand for browsers/contexts
// without clipboard permission).
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      return true;
    } catch {
      return false;
    }
  }
}

// Lowest unused "<prefix> N" (N starting at 1), checked against actual
// existing names -- not list count, which counts the built-in お気に入り
// too and drifts out of sync with the numbering as soon as any list is
// renamed or deleted, producing suggestions like "マイリスト 2" repeatedly
// or "マイリスト 2 2" once createList()'s own collision suffix kicks in.
function nextListName(lists, prefix = 'マイリスト') {
  const existing = new Set(lists.map((l) => l.name));
  let n = 1;
  while (existing.has(`${prefix} ${n}`)) n++;
  return `${prefix} ${n}`;
}

// Icon from the SVG sprite in index.html.
function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

// Two-step delete, used by every destructive control in place of confirm
// dialogs: the first press turns the button red, a second press while it is
// red runs `run`. Disarms by itself after ARM_MS. With `label`, the armed
// button also shows that text.
const ARM_MS = 2000;
function armPress(btn, run, label = '') {
  if (btn.classList.contains('armed')) {
    disarm(btn);
    run();
    return;
  }
  btn.armedHtml = btn.innerHTML;
  btn.classList.add('armed');
  btn.innerHTML = icon('trash') + (label ? `<span>${label}</span>` : '');
  btn.armTimer = setTimeout(() => disarm(btn), ARM_MS);
}

function disarm(btn) {
  if (!btn.classList.contains('armed')) return;
  clearTimeout(btn.armTimer);
  btn.classList.remove('armed');
  btn.innerHTML = btn.armedHtml;
}

// Press once to run; keep holding to repeat (delete, caret keys, undo/redo).
const REPEAT_DELAY_MS = 420;
const REPEAT_INTERVAL_MS = 90;
function bindRepeat(btn, fn) {
  let delay = null, interval = null, repeated = false;
  const stop = () => { clearTimeout(delay); clearInterval(interval); };
  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    stop();
    repeated = false;
    delay = setTimeout(() => {
      repeated = true;
      interval = setInterval(() => { if (btn.disabled) stop(); else fn(); }, REPEAT_INTERVAL_MS);
    }, REPEAT_DELAY_MS);
  });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(type, stop);
  window.addEventListener('blur', stop);
  btn.addEventListener('click', (e) => {
    // keyboard activation (detail 0) always runs once
    if (repeated && e.detail !== 0) { repeated = false; return; }
    fn();
  });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

// Segmented controls: slides a "lens" under whichever button has .active.
// Watches the class changes, so callers only toggle .active.
function bindSlidingLens(root) {
  const lens = document.createElement('i');
  lens.className = 'seg-lens';
  lens.setAttribute('aria-hidden', 'true');
  root.prepend(lens);
  const place = () => {
    const active = root.querySelector(':scope > .active');
    if (!active || !active.offsetWidth) return;
    lens.style.width = `${active.offsetWidth}px`;
    lens.style.transform = `translateX(${active.offsetLeft}px)`;
    for (const b of root.querySelectorAll(':scope > button'))
      b.setAttribute('aria-selected', String(b === active));
  };
  new MutationObserver(place).observe(root, { subtree: true, attributes: true, attributeFilter: ['class'] });
  if (window.ResizeObserver) {
    const resize = new ResizeObserver(place);
    resize.observe(root);
    for (const b of root.querySelectorAll(':scope > button')) resize.observe(b);
  }
  place();
}

window.App = window.App || {};
window.App.Util = {
  icon, armPress, bindRepeat, bindSlidingLens,
  escapeHtml,
  storage: { get: storageGet, set: storageSet, getJson: storageGetJson, setJson: storageSetJson },
  bindLongPressMenu,
  distinctCodepoints,
  copyText,
  nextListName,
};

})();
