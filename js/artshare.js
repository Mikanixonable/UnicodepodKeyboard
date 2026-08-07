(function () {

const UrlState = window.App.UrlState;

// Builds a self-contained shareable URL: #mode=art&art=<text>, so opening it
// lands directly on the Unicode Art tab with the shared text ready to view
// (see the "art" URL param handling in consume()). URLSearchParams handles the
// percent-encoding (including astral/surrogate-pair characters) itself.
function buildUrl(text) {
  const params = new URLSearchParams();
  params.set('mode', 'art');
  params.set('art', text);
  return `${location.origin}${location.pathname}${location.search}#${params.toString()}`;
}

// Shared Unicode Art link (see buildUrl): load the shared text into the
// output area and land on the Art tab, then strip the `art` param so a later
// reload/back-navigation doesn't re-insert it again. It's shown, not
// auto-saved -- the recipient decides whether to keep it via the normal
// "＋ 現在の出力部を保存" button, same as any other output.
function consume({ onReceive }) {
  const sharedArt = UrlState.get('art');
  if (sharedArt) {
    onReceive(sharedArt);
    UrlState.set('art', null);
  }
}

window.App = window.App || {};
window.App.ArtShare = { buildUrl, consume };

})();
