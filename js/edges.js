// Sideways scrollers fade out at an edge that has more to show, so a cut-off chip or column reads as
// "scroll for more", not as a bug; the fade goes once that edge is reached. Styles: .edges in home.css.
(() => {
  const SEL = '.cs-subnav__in, .cs-table, .cs-flow:not(.cs-flow--list), .mx-scroll';
  const update = (s) => {
    const max = s.scrollWidth - s.clientWidth;
    s.classList.toggle('edges', max > 1);
    s.style.setProperty('--fl', s.scrollLeft > 1 ? 'var(--fade)' : '0px');
    s.style.setProperty('--fr', s.scrollLeft < max - 1 ? 'var(--fade)' : '0px');
  };
  const scan = () => document.querySelectorAll(SEL).forEach(update);
  // scroll does not bubble; capturing it here also covers scrollers a page draws later
  document.addEventListener('scroll', (e) => { if (e.target.matches && e.target.matches(SEL)) update(e.target); }, { capture: true, passive: true });
  addEventListener('resize', scan, { passive: true });
  addEventListener('load', scan);
  window.__edges = scan;   // case.js calls it after drawing a case study
})();
