// Whether cells show list marks (the "リスト印" switch). On by default; a
// previously saved choice is kept. Persisted + subscribable, same pattern as
// ColorMode.

(function () {

const KEY = 'unicode-app:fav-highlight:v1';

function load() {
  return window.App.Util.storage.get(KEY, null) !== '0';
}

class FavHighlight {
  constructor() {
    this.enabled = load();
    this.subs = new Set();
  }

  get() { return this.enabled; }

  set(enabled) {
    enabled = !!enabled;
    if (enabled === this.enabled) return;
    this.enabled = enabled;
    window.App.Util.storage.set(KEY, enabled ? '1' : '0');
    this.emit();
  }

  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  emit() { this.subs.forEach((fn) => fn(this.enabled)); }
}

window.App = window.App || {};
window.App.FavHighlight = { FavHighlight };

})();
