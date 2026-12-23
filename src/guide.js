// The guide at /help: both languages are in the page and html[lang] shows one.
const KEY = 'lowpoly64-lang';
const button = document.getElementById('guide-lang');
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

function show(lang) {
  document.documentElement.lang = lang;
  document.title = lang === 'es' ? 'Guía de Retrovisor' : 'Retrovisor guide';
  button.textContent = lang === 'es' ? 'English' : 'Español';
  button.lang = lang === 'es' ? 'en' : 'es';
  for (const video of document.querySelectorAll('.hero video')) {
    if (video.closest('[lang]').lang === lang && !matchMedia('(prefers-reduced-motion: reduce)').matches) void video.play().catch(() => {});
    else video.pause();
  }
}

function choose(lang) {
  try { localStorage.setItem(KEY, lang); } catch { /* private window */ }
  const url = new URL(location.href);
  url.searchParams.delete('lang');
  history.replaceState(null, '', url);
  show(lang);
}

const asked = new URLSearchParams(location.search).get('lang');
const known = [asked, read(), navigator.language?.slice(0, 2)].find(lang => lang === 'es' || lang === 'en') ?? 'en';
if (asked === known) choose(known);
else show(known);
button.onclick = () => choose(document.documentElement.lang === 'es' ? 'en' : 'es');

for (const sound of document.querySelectorAll('.sound')) {
  const video = sound.parentElement.querySelector('video');
  sound.onclick = () => {
    video.muted = !video.muted;
    if (!video.muted) { video.currentTime = 0; void video.play().catch(() => { video.muted = true; }); }
    sound.textContent = video.muted ? sound.dataset.on : sound.dataset.off;
  };
}

// The contents start folded on a phone, and mark the section being read.
const toc = document.querySelector('.toc'), narrow = matchMedia('(max-width: 900px)');
const fold = () => { toc.open = !narrow.matches; };
fold();
narrow.addEventListener('change', fold);
toc.addEventListener('click', event => { if (narrow.matches && event.target.closest('a')) toc.open = false; });
const links = new Map([...toc.querySelectorAll('a')].map(link => [link.hash.slice(1), link]));
const seen = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) if (isIntersecting) {
    for (const link of links.values()) link.removeAttribute('aria-current');
    links.get(target.id)?.setAttribute('aria-current', 'true');
  }
}, { rootMargin: '-15% 0px -75%' });
for (const section of document.querySelectorAll('main section')) seen.observe(section);

// Hiding one language changes the height above, so land on the section again.
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
