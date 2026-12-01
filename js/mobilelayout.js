(function () {

// The two sidebars. Below the wide breakpoint they slide in from their own
// side: opened by the button on that side; closed by the backdrop, ×, Escape
// or a swipe back toward their edge (no edge swipe to open -- it would fight
// the browser's back gesture). At the wide breakpoint they stay docked.
function init({ sidebar }) {
  const left = document.querySelector('.menu-left');
  const right = document.querySelector('.menu-right');
  const backdrop = document.querySelector('#drawer-backdrop');
  const docked = window.matchMedia('(min-width: 1100px)');
  const SWIPE_PX = 60;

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
