(function () {

// Slide-in drawers for the left (settings) and right (block picker) menu
// zones, shown only on narrow screens (see the max-width:768px media query).
// Opening one closes the other; a backdrop, the close buttons, and Escape all
// dismiss whichever is open.
function setupMobileDrawers(onOpenRight) {
  const left = document.querySelector('.menu-left');
  const right = document.querySelector('.menu-right');
  const backdrop = document.querySelector('#drawer-backdrop');

  const close = () => {
    left.classList.remove('open');
    right.classList.remove('open');
    backdrop.classList.remove('open');
  };
  const open = (drawer) => {
    close();
    drawer.classList.add('open');
    backdrop.classList.add('open');
  };

  document.querySelector('#menu-left-toggle').addEventListener('click', () => open(left));
  // Registration order matters: this listener (opening the drawer) must be
  // registered before the "scroll to current block" one below, so that the
  // drawer is already open by the time onOpenRight runs.
  document.querySelector('#menu-right-toggle').addEventListener('click', () => open(right));
  backdrop.addEventListener('click', close);
  for (const btn of document.querySelectorAll('.drawer-close'))
    btn.addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  // Once the right drawer is open, scroll its block list to whatever's
  // currently displayed in the 符号表 grid -- same shortcut as the
  // sidebar's own 現在地 button, just automatic on open. Registered after
  // the 'open(right)' listener above (registration order) so it fires once
  // the drawer is actually opening.
  if (onOpenRight) {
    document.querySelector('#menu-right-toggle').addEventListener('click', () => {
      requestAnimationFrame(onOpenRight);
    });
  }

  return close;
}

// Relocates the #count node (文字数/コードポイント数) between its normal
// spot in .output-bar and a slot in the mobile top bar, since that's blank
// space on narrow screens where .output-bar has none to spare.
function setupResponsiveCount() {
  const count = document.querySelector('#count');
  const mobileSlot = document.querySelector('#mobile-bar-count-slot');
  const outputBar = document.querySelector('.output-bar');
  const mq = window.matchMedia('(max-width: 768px)');
  const apply = () => (mq.matches ? mobileSlot : outputBar).appendChild(count);
  mq.addEventListener('change', apply);
  apply();
}

function init({ onOpenRight }) {
  const close = setupMobileDrawers(onOpenRight);
  setupResponsiveCount();
  return { close };
}

window.App = window.App || {};
window.App.MobileLayout = { init };

})();
