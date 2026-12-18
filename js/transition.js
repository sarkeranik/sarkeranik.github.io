// Moving between pages. Where the browser has cross-document view transitions, the styles in home.css
// run them (the old page lifts away, the new one rises in, the top bar stays put). Elsewhere: a short
// fade out on leaving and a fade in on arriving. Nothing moves for visitors who ask for reduced motion.
(() => {
  const html = document.documentElement;
  // settles once this page is on screen and any transition into it has finished: a glide started
  // before then would run while nothing is drawn, and be over before the visitor sees it
  window.__revealed = new Promise((done) => {
    addEventListener('pagereveal', (e) => { if (e.viewTransition) e.viewTransition.finished.then(done, done); else done(); }, { once: true });
    if (!('PageRevealEvent' in window)) done();
  });
  // arriving on the home page to go to a section (a case study's back button or top bar): the page stays
  // hidden until home.js has moved it near the spot, so the visitor never sees the top flash by first
  let arriving = false;
  try { arriving = /(^|\/)(index\.html)?$/.test(location.pathname) && (/[?&]to=/.test(location.search) || sessionStorage.getItem('cs-back') !== null); } catch { /* storage off */ }
  // the timer only matters if the page's script never runs: the page is never left hidden
  if (arriving) { html.classList.add('arriving'); setTimeout(() => html.classList.remove('arriving'), 8000); }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || 'PageRevealEvent' in window) return;
  html.classList.add('pt');
  // another page of this site (not a hash on this one, not the résumé download, not mail)
  const isPage = (u) => u.origin === location.origin && /(\/|\.html)$/.test(u.pathname) && u.pathname !== location.pathname;
  addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
    const u = new URL(a.href, location.href);
    if (!isPage(u)) return;
    e.preventDefault();
    html.classList.add('pt-out');
    setTimeout(() => { location.href = u.href; }, 200);
  });
  // coming back through the browser's history restores a faded page: show it again
  addEventListener('pageshow', (e) => { if (e.persisted) html.classList.remove('pt-out'); });
})();
