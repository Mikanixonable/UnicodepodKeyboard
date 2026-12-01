(function () {

// The two sidebars. Below the wide breakpoint they slide in from their own
// side: opened by the button on that side or by an inward swipe from that
// screen edge; closed by the backdrop, ×, Escape or a swipe back toward their
// edge. At the wide breakpoint they stay docked.
function init({ sidebar }) {
  const left = document.querySelector('.menu-left');
  const right = document.querySelector('.menu-right');
  const backdrop = document.querySelector('#drawer-backdrop');
  const docked = window.matchMedia('(min-width: 1100px)');
  const SWIPE_PX = 60;
  const EDGE_PX = 24;
  const EDGE_CLAIM_PX = 12;

  const close = () => {
    left.classList.remove('open');
    right.classList.remove('open');
    backdrop.classList.remove('open');
  };
  const open = (drawer) => {
    close();
    if (docked.matches) return;
    drawer.classList.add('open');
    backdrop.classList.add('open');
  };
  const openRight = (focusSearch = false) => {
    open(right);
    sidebar.scrollToCurrentBlock();
    // synchronously, inside the tap: iOS only raises the keyboard then
    if (focusSearch) sidebar.focusSearch();
  };

  document.querySelector('#menu-left-toggle').addEventListener('click', () => open(left));
  document.querySelector('#menu-right-toggle').addEventListener('click', () => openRight());
  backdrop.addEventListener('click', close);
  for (const btn of document.querySelectorAll('.drawer-close'))
    btn.addEventListener('click', close);
  document.addEventListener('keydown', (e) => {
    // an open menu takes Escape first
    if (e.key === 'Escape' && !e.defaultPrevented) close();
  });
  docked.addEventListener('change', close);

  // Edge swipe to open. The gesture is claimed only after it is clearly
  // horizontal, so normal vertical scrolling near the edge still works.
  let edgeStart = null;
  const overlayOpen = () => document.querySelector('.modal:not([hidden]), .ctx-menu:not([hidden])');
  const edgeSide = (x) => {
    if (x <= EDGE_PX) return 'left';
    if (x >= window.innerWidth - EDGE_PX) return 'right';
    return null;
  };

  const endEdgeGesture = () => {
    edgeStart = null;
    document.removeEventListener('touchmove', onEdgeMove);
  };
  function onEdgeMove(e) {
    if (!edgeStart || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - edgeStart.x;
    const dy = t.clientY - edgeStart.y;
    const inward = edgeStart.side === 'left' ? dx : -dx;
    if (!edgeStart.claimed && inward > EDGE_CLAIM_PX && Math.abs(dx) > Math.abs(dy) * 1.2) {
      edgeStart.claimed = true;
    }
    if (!edgeStart.claimed) return;
    e.preventDefault();
    if (inward >= SWIPE_PX) {
      const side = edgeStart.side;
      endEdgeGesture();
      if (side === 'left') open(left);
      else openRight();
    }
  }

  document.addEventListener('touchstart', (e) => {
    endEdgeGesture();
    if (docked.matches || e.touches.length !== 1) return;
    if (left.classList.contains('open') || right.classList.contains('open') || overlayOpen()) return;
    const t = e.touches[0];
    const side = edgeSide(t.clientX);
    if (!side) return;
    edgeStart = { side, x: t.clientX, y: t.clientY, claimed: false };
    // The non-passive move listener exists only during a possible edge gesture,
    // so normal scrolling elsewhere is not forced through the main thread.
    document.addEventListener('touchmove', onEdgeMove, { passive: false });
  }, { passive: true });

  for (const type of ['touchend', 'touchcancel']) {
    document.addEventListener(type, endEdgeGesture, { passive: true });
  }

  for (const [drawer, direction] of [[left, -1], [right, 1]]) {
    let start = null;
    drawer.addEventListener('touchstart', (e) => {
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    drawer.addEventListener('touchend', (e) => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      if (dx * direction > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) close();
      start = null;
    }, { passive: true });
  }
  return { close, openRight };
}

window.App = window.App || {};
window.App.MobileLayout = { init };

})();
