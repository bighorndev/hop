// Fade up: things rise into place as they come into view. Entrances ease out. theme.js puts `rise` on <html> before the
// first paint (unless the visitor asks for less motion), so nothing shows and then hides again.
const HERO = ['.mast-row', '.stage', '.intro h1', '.intro p', '.window', '.tally'];
const SCROLL = ['.trip', '.passport', '.mind', '.diary', '.trace', '.reading .lead', '.reading .row', '.reading .side', '.reading .facts', '.reading .head', 'footer.end'];
let io = null;

function show(entries) {
  const now = entries.filter((e) => e.isIntersecting).map((e) => e.target)
    .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  now.forEach((el, i) => { el.style.setProperty('--d', `${Math.min(i, 6) * 80}ms`); el.classList.add('in'); io.unobserve(el); });
}

export function reveal() {
  const root = document.documentElement;
  if (!root.classList.contains('rise')) return;
  if (!('IntersectionObserver' in window)) { root.classList.remove('rise'); return; }
  const hero = HERO.flatMap((s) => [...document.querySelectorAll(s)]), rest = SCROLL.flatMap((s) => [...document.querySelectorAll(s)]);
  hero.forEach((el, i) => { el.dataset.hero = ''; el.style.setProperty('--d', `${80 + i * 90}ms`); });
  io = new IntersectionObserver(show, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
  rest.forEach((el) => io.observe(el));
  requestAnimationFrame(() => setTimeout(() => hero.forEach((el) => el.classList.add('in')), 0));
}

/** A page that was hidden is shown: let its parts rise again. */
export function replay(root) {
  if (!io) return;
  SCROLL.flatMap((s) => [...root.querySelectorAll(s)]).forEach((el) => { el.classList.remove('in'); io.observe(el); });
}
