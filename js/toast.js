(function () {

const TOAST_MS = 1800;
const TOAST_UNDO_MS = 4000; // longer when there is a button to reach

let toastEl = null;
let toastTimer;

function init(el) {
  toastEl = el;
}

// action: { onClick, label = '取り消し' } adds a button to the notice.
function show(msg, action = null) {
  toastEl.innerHTML = '';
  const text = document.createElement('span');
  text.textContent = msg;
  toastEl.appendChild(text);
  if (action) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = action.label || '取り消し';
    btn.addEventListener('click', () => {
      toastEl.classList.remove('show');
      action.onClick();
    });
    toastEl.appendChild(btn);
  }
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), action ? TOAST_UNDO_MS : TOAST_MS);
}

window.App = window.App || {};
window.App.Toast = { init, show };

})();
