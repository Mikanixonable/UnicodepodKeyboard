(function () {

const TOAST_MS = 1800;

let toastEl = null;
let toastTimer;

function init(el) {
  toastEl = el;
}

function show(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), TOAST_MS);
}

window.App = window.App || {};
window.App.Toast = { init, show };

})();
