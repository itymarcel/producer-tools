// Builds /scales/: one page per key and mode (12 × 7 = 84), a hub page and a sitemap.
// Run from the repo root: node scripts/build-scales.mjs
// Everything in /scales/ is generated, so edit this script rather than the pages.
// The look follows the Piano Scales app (github.com/itymarcel/piano-scales, styles.css).

import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { ROOTS, MODES, spellScale, preferredRoot, scaleSlug } from './music.js';

const SITE = 'https://producertools.hypersuper.uk';
const APP = 'https://piano-scales-production.up.railway.app/';
const OUT = 'scales';
const TODAY = new Date().toISOString().slice(0, 10);

const MAJOR_STEPS = MODES[0].steps;
const mod = (value, base) => ((value % base) + base) % base;

/* ---------- Words for each mode, written once ---------- */

// degree: the scale degree (0-based) that sets the mode apart; vamp: degrees of a progression to try.
const MODE_INFO = [
  {
    label: 'major', title: 'Major', kind: 'Major scale',
    about: 'The major scale is the home of most pop, dance and film music. It sounds bright and settled, because every chord in it pulls back towards the root.',
    degree: 6, why: 'the 7th, a half step below the root, is what pulls a melody home',
    vamp: [0, 4, 5, 3]
  },
  {
    label: 'minor', title: 'Minor', kind: 'Natural minor · Aeolian',
    about: 'The natural minor scale is the default for sad, dark or serious music: most minor-key pop, trap, drum and bass and cinematic writing starts here.',
    degree: 5, why: 'the minor 6th gives minor its heavy, falling sound',
    vamp: [0, 5, 6]
  },
  {
    label: 'Dorian', title: 'Dorian', kind: 'Minor mode',
    about: 'Dorian is a minor mode with a major 6th. That one raised note takes the gloom out of minor and makes it soulful rather than sad, which is why it turns up in funk, jazz, house, lo-fi and neo-soul.',
    degree: 5, why: 'the major 6th over a minor chord is the Dorian sound',
    vamp: [0, 3]
  },
  {
    label: 'Phrygian', title: 'Phrygian', kind: 'Minor mode',
    about: 'Phrygian is a minor mode with a flat 2nd, a half step above the root. It sounds dark and tense, and is the sound of flamenco, a lot of metal riffs, and menacing drill and trap melodies.',
    degree: 1, why: 'the flat 2nd, rubbing a half step against the root, is the Phrygian sound',
    vamp: [1, 0]
  },
  {
    label: 'Lydian', title: 'Lydian', kind: 'Major mode',
    about: 'Lydian is a major mode with a sharp 4th. It floats instead of landing, which makes it a favourite for dreamy, wide-eyed film and game music, and for ambient pads.',
    degree: 3, why: 'the sharp 4th is what makes Lydian sound weightless',
    vamp: [0, 1]
  },
  {
    label: 'Mixolydian', title: 'Mixolydian', kind: 'Major mode',
    about: 'Mixolydian is a major mode with a flat 7th. It keeps the brightness of major but loses its sweetness, giving the bluesy, laid-back sound of a lot of rock, funk and Afrobeats.',
    degree: 6, why: 'the flat 7th is what makes Mixolydian sound bluesy rather than sweet',
    vamp: [6, 3, 0]
  },
  {
    label: 'Locrian', title: 'Locrian', kind: 'Diminished mode',
    about: 'Locrian has a flat 2nd and a flat 5th, so its root chord is diminished and never feels at rest. It is rarely a home key, but it is the scale to reach for over a half-diminished chord, and for unsettling, horror-like tension.',
    degree: 4, why: 'the flat 5th makes the root chord diminished, which is why Locrian never settles',
    vamp: [0, 1]
  }
];
// MODES runs Major, Dorian, Phrygian, Lydian, Mixolydian, Minor, Locrian; MODE_INFO is in reading order.
const INFO_FOR = [0, 2, 3, 4, 5, 1, 6];
const READING_ORDER = [0, 5, 1, 2, 3, 4, 6]; // mode indexes in the order the pages list them
const info = modeIndex => MODE_INFO[INFO_FOR[modeIndex]];

/* ---------- Theory ---------- */

const ascii = name => name.replace('♯', '#').replace('♭', 'b');

function scaleOf(rootIndex, modeIndex) {
  const mode = MODES[modeIndex];
  const root = preferredRoot(ROOTS[rootIndex], mode);
  const notes = spellScale(root, mode);
  const degreeLabels = mode.steps.map((step, i) => {
    const diff = step - MAJOR_STEPS[i];
    return (diff < 0 ? '♭' : diff > 0 ? '♯' : '') + (i + 1);
  });
  return { rootIndex, modeIndex, mode, root, notes, degreeLabels, slug: scaleSlug(ROOTS[rootIndex], modeIndex) };
}

const TRIADS = { '4,7': 'maj', '3,7': 'min', '3,6': 'dim' };
const SEVENTHS = { '4,7,11': 'maj7', '4,7,10': '7', '3,7,10': 'm7', '3,6,10': 'm7♭5' };
const TRIAD_SYMBOL = { maj: '', min: 'm', dim: 'dim' };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

function chordsOf(scale) {
  return scale.notes.map((note, degree) => {
    const interval = i => mod(scale.notes[(degree + i * 2) % 7].pitch - note.pitch, 12);
    const triad = TRIADS[[interval(1), interval(2)]];
    const seventh = SEVENTHS[[interval(1), interval(2), interval(3)]];
    const accidental = scale.degreeLabels[degree].replace(/\d/, '');
    const numeral = triad === 'maj' ? ROMAN[degree] : ROMAN[degree].toLowerCase();
    return {
      numeral: accidental + numeral + (triad === 'dim' ? '°' : ''),
      triad: note.name + TRIAD_SYMBOL[triad],
      seventh: note.name + seventh
    };
  });
}

/** The six other modes that use exactly the same notes. */
function relatives(scale) {
  return scale.mode.steps.map((step, i) => {
    if (i === 0) return null;
    return scaleOf(mod(scale.root.pitch + step, 12), mod(scale.modeIndex + i, 7));
  }).filter(Boolean)
    // Major and minor first: they're what people know.
    .sort((a, b) => READING_ORDER.indexOf(a.modeIndex) - READING_ORDER.indexOf(b.modeIndex));
}

/* ---------- HTML pieces ---------- */

const esc = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nameOf = scale => `${scale.root.name} ${info(scale.modeIndex).label}`;
const asciiName = scale => `${ascii(scale.root.name)} ${info(scale.modeIndex).title}`;
const isHighlight = modeIndex => Boolean(MODES[modeIndex].highlight);
const list = items => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
/** 'C♯ / D♭' for black keys, which the pages spell either way depending on the mode. */
const rootLabel = root => (root.alternate ? `${root.alternate.name} / ${root.name}` : root.name);

const SPEAKER = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect width="16" height="20" x="4" y="2" rx="2"/><path d="M12 6h.01"/><circle cx="12" cy="14" r="4"/><path d="M12 14h.01"/></svg>';

/** A pill link to another scale page; `short` shows only the root, keeping the mode for screen readers and search. */
function chip(scale, { short = false, current = false } = {}) {
  const mode = info(scale.modeIndex).label;
  const text = short ? `${esc(scale.root.name)}<span class="vh"> ${esc(mode)}</span>` : esc(nameOf(scale));
  const cls = `chip${isHighlight(scale.modeIndex) && !short ? ' is-highlight' : ''}`;
  return current
    ? `<span class="${cls} is-current" aria-current="page">${text}</span>`
    : `<a class="${cls}" href="/scales/${scale.slug}/">${text}</a>`;
}

const WHITE_KEYS = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23];
const BLACK_KEYS = [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6], [13, 8], [15, 9], [18, 11], [20, 12], [22, 13]];

/** The app's two-octave keyboard from C, built from the same markup and classes. */
function keyboard(scale) {
  const keys = scale.mode.steps.map(step => scale.root.pitch + step);
  const active = new Set(keys);
  const on = key => (active.has(key) ? ' is-active' : '');
  const whites = WHITE_KEYS.map(key => `<i class="key-white${on(key)}"></i>`).join('');
  const blacks = BLACK_KEYS.map(([key, gap]) => `<i class="key-black${on(key)}" style="--i:${gap}"></i>`).join('');
  const labels = keys.map((key, i) => {
    const white = WHITE_KEYS.indexOf(key);
    const index = white >= 0 ? white : BLACK_KEYS.find(([pitch]) => pitch === key)[1];
    const cls = `key-label${white >= 0 ? '' : ' on-black'}${i === 0 ? ' is-root' : ''}`;
    return `<span class="${cls}" style="--i:${index}">${esc(scale.notes[i].name)}</span>`;
  }).join('');
  const label = `${nameOf(scale)} on a piano keyboard: ${scale.notes.map(n => n.name).join(', ')}`;
  return `<div class="chord-keys" role="img" aria-label="${esc(label)}">
      <div class="keyboard"><div class="keyboard-whites">${whites}</div>${blacks}</div>
      <div class="key-labels" aria-hidden="true">${labels}</div>
    </div>`;
}

/** The app's step dots: a small root dot, then filled for a whole step and hollow for a half step. */
function steps(scale) {
  const intervals = scale.mode.steps.map((step, i) => (scale.mode.steps[i + 1] ?? 12) - step);
  const words = intervals.map(i => (i === 1 ? 'half' : 'whole')).join(', ');
  return `<div class="steps" role="img" aria-label="Step pattern: ${words}"><span class="step is-root"></span>${
    intervals.map(i => `<span class="step is-${i === 1 ? 'half' : 'full'}"></span>`).join('')}</div>`;
}

function page({ path, title, description, crumbs, body }) {
  const url = `${SITE}/${path}`;
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}/${href}` }))
  };
  const back = crumbs.at(-2);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#111316">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Producer Tools">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}/piano-scales.png">
<meta name="twitter:card" content="summary">
<script type="application/ld+json">${JSON.stringify(breadcrumb)}</script>
<link rel="icon" href="/piano-scales.png" type="image/png">
<link rel="preload" href="/scales/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/scales/scales.css">
<script defer src="https://umami-production-aa024b01.up.railway.app/script.js" data-website-id="fd4f8a60-4096-4915-bf96-c1b09a29ab88" data-domains="producertools.hypersuper.uk"></script>
</head>
<body>
<nav class="top" aria-label="Breadcrumb">
  <a class="back" href="/${back[1]}"><svg width="18" height="17" viewBox="0 0 18 17" aria-hidden="true"><path d="M16.75 8.5H2.25M8.5 2.25L2.25 8.5l6.25 6.25"/></svg>${esc(back[0])}</a>
  ${back[1] ? '<a href="/">Producer Tools</a>' : ''}
</nav>
${body}
<footer class="foot">
  <nav><a href="/scales/">All scales</a><a href="/">Producer Tools</a><a href="https://github.com/itymarcel/piano-scales" target="_blank" rel="noopener">Source</a><a href="https://buymeacoffee.com/mcut3000" target="_blank" rel="noopener">Buy me a coffee</a></nav>
  <p>&copy; finji / mcut3000</p>
</footer>
</body>
</html>
`;
}

const openApp = (href, text, event) =>
  `<a class="open" data-umami-event="${event}" href="${href}">${SPEAKER}<span>${esc(text)}</span></a>`;

/* ---------- Pages ---------- */

function scalePage(scale) {
  const mode = info(scale.modeIndex);
  const name = nameOf(scale);
  const notes = scale.notes.map(n => n.name);
  const chords = chordsOf(scale);
  const rels = relatives(scale);
  const parent = rels.find(r => r.modeIndex === 0);
  const relMinor = rels.find(r => r.modeIndex === 5);
  const special = scale.notes[mode.degree].name;
  const vamp = mode.vamp.map(d => chords[d]);
  const enharmonic = ROOTS[scale.rootIndex].alternate
    ? [ROOTS[scale.rootIndex], ROOTS[scale.rootIndex].alternate].find(r => r.name !== scale.root.name)
    : null;
  const pageLink = s => `<a href="/scales/${s.slug}/">${esc(nameOf(s))}</a>`;

  // The one sentence under the keyboard: the scale most people already know with these notes.
  const sameAs = scale.modeIndex === 0 ? `Its relative minor, ${pageLink(relMinor)}, uses the same notes.`
    : scale.modeIndex === 5 ? `Its relative major, ${pageLink(parent)}, uses the same notes.`
    : `The same notes as ${pageLink(parent)}, starting from ${esc(scale.root.name)}.`;

  const body = `
<header class="hero">
  <p class="kind">${esc(mode.kind)}</p>
  <h1><span class="root">${esc(scale.root.name)}</span> <span class="mode${isHighlight(scale.modeIndex) ? ' is-highlight' : ''}">${esc(mode.title)}</span><span class="vh"> scale</span></h1>
  ${keyboard(scale)}
  ${steps(scale)}
  <p class="lead">${esc(list(notes))}. ${sameAs}</p>
  ${openApp(`${APP}#${scale.slug}`, `Play ${name} in Piano Scales`, 'scale-open-app')}
</header>

<main class="cards">
  <section class="card">
    <h2 class="label">Notes</h2>
    <ol class="notes">${scale.notes.map((n, i) =>
      `<li${i === 0 ? ' class="is-root"' : ''}><b>${esc(n.name)}</b><span>${esc(scale.degreeLabels[i])}</span></li>`).join('')}</ol>
    ${enharmonic ? `<p class="small">Same keys as ${esc(enharmonic.name)} ${esc(mode.label)}, which is almost always written as ${esc(name)} because it needs fewer sharps and flats.</p>` : ''}
  </section>

  <section class="card">
    <h2 class="label">The ${esc(mode.label)} sound</h2>
    <p>${esc(mode.about)}</p>
    <p class="listen"><b>${esc(special)}</b><span>Listen for ${esc(special)} in ${esc(name)}: ${esc(mode.why)}.</span></p>
  </section>

  <section class="card">
    <h2 class="label">Chords in ${esc(name)}</h2>
    <table class="chords">
      <thead><tr><th scope="col"><span class="vh">Degree</span></th><th scope="col">Triad</th><th scope="col">7th</th></tr></thead>
      <tbody>
        ${chords.map(c => `<tr><th scope="row">${esc(c.numeral)}</th><td>${esc(c.triad)}</td><td>${esc(c.seventh)}</td></tr>`).join('\n        ')}
      </tbody>
    </table>
    <h3 class="label">Try this loop</h3>
    <p class="loop">${vamp.map(c => `<span><b>${esc(c.triad)}</b><small>${esc(c.numeral)}</small></span>`).join('<i aria-hidden="true">→</i>')}</p>
  </section>

  <section class="card">
    <h2 class="label">Same notes, different root</h2>
    <p class="chips">${rels.map(r => chip(r)).join('')}</p>
  </section>

  <section class="card">
    <h2 class="label">Other modes on ${esc(rootLabel(ROOTS[scale.rootIndex]))}</h2>
    <p class="chips">${READING_ORDER.filter(m => m !== scale.modeIndex).map(m => chip(scaleOf(scale.rootIndex, m))).join('')}</p>
  </section>

  <section class="card">
    <h2 class="label">${esc(mode.title)} in every key</h2>
    <p class="chips keys">${ROOTS.map((_, r) => chip(scaleOf(r, scale.modeIndex), { short: true, current: r === scale.rootIndex })).join('')}</p>
  </section>
</main>`;

  const kind = mode.title === 'Major' || mode.title === 'Minor' ? 'scale' : 'mode';
  return page({
    path: `scales/${scale.slug}/`,
    title: `${asciiName(scale)} Scale on Piano: Notes, Chords and Keyboard Chart`,
    description: `The ${ascii(name)} ${kind} is ${notes.map(ascii).join(' ')}. See it on a piano keyboard, with the chords in ${ascii(name)} (${chords.slice(0, 4).map(c => ascii(c.seventh)).join(', ')}…) and the note that gives it its sound.`,
    crumbs: [['Producer Tools', ''], ['Scales', 'scales/'], [name, `scales/${scale.slug}/`]],
    body
  });
}

function hubPage() {
  const cards = READING_ORDER.map(m => `
  <section class="card">
    <h2 class="label${isHighlight(m) ? ' is-highlight' : ''}">${esc(info(m).title)}</h2>
    <p>${esc(info(m).about)}</p>
    <p class="chips keys">${ROOTS.map((_, r) => chip(scaleOf(r, m), { short: true })).join('')}</p>
  </section>`).join('');
  const body = `
<header class="hero">
  <p class="kind">Every key, every mode</p>
  <h1><span class="mode">Piano scales</span></h1>
  <p class="lead">Every major and minor scale and all seven modes in all twelve keys, with the notes on a keyboard, the chords in the key, and the note that gives each mode its sound.</p>
  ${openApp(APP, 'Open the Piano Scales app', 'scales-hub-open-app')}
</header>

<main class="cards">${cards}
</main>`;
  return page({
    path: 'scales/',
    title: 'Piano Scales and Modes in Every Key: Notes, Chords and Keyboard Charts',
    description: 'Every major and minor scale and all seven modes (Dorian, Phrygian, Lydian, Mixolydian, Locrian) in all 12 keys, shown on a piano keyboard with their chords. Free.',
    crumbs: [['Producer Tools', ''], ['Scales', 'scales/']],
    body
  });
}

/* ---------- Styles: tokens and keyboard taken from the app's styles.css ---------- */

const CSS = `@font-face {
  font-family: "Inter";
  font-style: normal;
  font-weight: 400 700;
  font-display: swap;
  src: url("/scales/inter-latin.woff2") format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}

:root {
  color-scheme: dark;
  font-family: "Inter", ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-synthesis: none;
  -webkit-font-smoothing: antialiased;

  --u: 5px;
  --hairline: 1px;
  --nudge: 2px;
  --content: min(calc(var(--u) * 128), 100% - var(--u) * 8);  /* 640px column */
  --radius-s: calc(var(--u) * 2);
  --radius-l: calc(var(--u) * 4);
  --inset: calc(var(--u) * 5);

  /* Keyboard: the app's sizes, scaled by --k (5px in the app, larger here on wide screens) */
  --k: 5px;
  --key-w: calc(var(--k) * 4);
  --key-gap: var(--nudge);
  --key-pitch: calc(var(--key-w) + var(--key-gap));
  --keyboard-w: calc(var(--key-pitch) * 14 - var(--key-gap));
  --black-outline: var(--nudge);
  --black-w: calc(var(--k) * 2.4 + var(--black-outline) * 2);
  --black-h: calc(var(--k) * 8.8 + var(--black-outline) * 2);
  --black-rise: calc(var(--k) + 1px);
  --white-h: calc(var(--k) * 13.4);
  --keyboard-h: calc(var(--white-h) + var(--black-rise));

  --fs-xs: 11px;
  --fs-s: 12px;
  --fs-body: 15px;

  --bg: #111316;
  --surface: #1a1c1f;
  --line: #25272a;
  --pill: #25272a;
  --pill-thumb: #494b4d;
  --key-black: #292b2d;

  --text: #e8ece8;
  --text-strong: #fff;
  --text-soft: #c5c6c7;
  --text-muted: #929394;
  --text-faint: #585a5c;

  --accent: #ff5a00;
  --mode-highlight: #febb8f;
  --ease-out: cubic-bezier(.16, 1, .3, 1);

  background: var(--bg);
  color: var(--text);
}

@media (min-width: 700px) {
  :root { --k: 8px; --fs-body: 16px; }
}

* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; font-size: var(--fs-body); line-height: 1.55; }
h1, h2, h3, p, ol { margin: 0; padding: 0; }
a { color: inherit; }
svg { display: block; fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; }
a:focus-visible { outline: var(--nudge) solid var(--accent); outline-offset: var(--nudge); border-radius: var(--radius-s); }
.vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

/* Small bold capitals, as on the app's switch and How to card */
.top, .kind, .label, .open, .foot, .chords thead th {
  font-size: var(--fs-xs);
  font-weight: 700;
  letter-spacing: .02em;
  text-transform: uppercase;
}

/* ---------- Top bar ---------- */

.top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: var(--content);
  margin: 0 auto;
  padding: calc(env(safe-area-inset-top, 0px) + var(--u) * 4) 0 0;
}
.top a { color: var(--text-muted); text-decoration: none; transition: color .2s; }
.top a:hover { color: var(--text-strong); }
.back { display: flex; align-items: center; gap: calc(var(--u) * 1.6); }
.back svg { width: 14px; height: 13px; stroke-width: 2; }

/* ---------- Hero: the app's scale view ---------- */

.hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: var(--content);
  margin: 0 auto;
  padding: calc(var(--u) * 16) 0 calc(var(--u) * 14);
  text-align: center;
}
.kind { color: var(--text-muted); }
h1 {
  margin: calc(var(--u) * 3) 0 calc(var(--u) * 10);
  font-size: clamp(38px, 7vw, 56px);
  line-height: 1;
  letter-spacing: -.03em;
}
h1 .root { font-weight: 400; }
h1 .mode { font-weight: 600; letter-spacing: -.04em; }
.is-highlight { color: var(--mode-highlight); }

.chord-keys { width: var(--keyboard-w); }
.keyboard { position: relative; height: var(--keyboard-h); }
.keyboard-whites {
  position: absolute;
  inset: var(--black-rise) 0 0;
  display: grid;
  grid-template-columns: repeat(14, var(--key-w));
  column-gap: var(--key-gap);
}
.key-white { border-radius: var(--radius-s); background: #fff; }
.key-white.is-active { background: var(--accent); }
.key-black {
  position: absolute;
  top: 0;
  left: calc(var(--i) * var(--key-pitch) - var(--key-gap) / 2 - var(--black-w) / 2);
  width: var(--black-w);
  height: var(--black-h);
  padding: var(--black-outline);
  border-radius: calc(var(--black-w) / 2);
  background: var(--bg);
}
.key-black::before {
  content: "";
  display: block;
  height: 100%;
  border-radius: calc(var(--black-w) / 2 - var(--black-outline));
  background: var(--key-black);
}
.key-black.is-active::before { background: var(--accent); }
.key-labels {
  position: relative;
  height: calc(var(--k) * 2.4);
  margin-top: calc(var(--k) - 1px);
  color: var(--accent);
  font-size: calc(var(--k) * 2.2);
  font-weight: 700;
  line-height: calc(var(--k) * 2.4);
}
.key-label {
  position: absolute;
  top: 0;
  left: calc(var(--i) * var(--key-pitch) + var(--key-w) / 2);
  transform: translateX(-50%);
  white-space: nowrap;
}
.key-label.on-black { left: calc(var(--i) * var(--key-pitch) - var(--key-gap) / 2); }
.key-label.is-root { text-decoration: underline var(--nudge); text-underline-offset: 1px; }

.steps { display: flex; align-items: center; gap: calc(var(--u) * 1.4); margin-top: calc(var(--u) * 8); }
.step { width: calc(var(--u) * 1.4); height: calc(var(--u) * 1.4); border: var(--hairline) solid currentColor; border-radius: 50%; }
.step.is-full { background: currentColor; }
.step.is-root { width: calc(var(--u) * .6); height: calc(var(--u) * .6); border: 0; background: currentColor; opacity: .35; }

h1 + .lead { margin-top: 0; }
.lead { max-width: 30em; margin-top: calc(var(--u) * 8); color: var(--text-soft); }
.lead a, .card p a:not(.chip) { color: var(--text-strong); text-decoration: underline var(--hairline); text-underline-offset: 3px; }

/* The app's pill, in the accent: the one thing to press */
.open {
  display: inline-flex;
  align-items: center;
  gap: calc(var(--u) * 1.6);
  height: calc(var(--u) * 10);
  margin-top: calc(var(--u) * 8);
  padding: 0 calc(var(--u) * 5) var(--nudge);
  border-radius: calc(var(--u) * 5);
  background: var(--accent);
  color: var(--bg);
  text-decoration: none;
  transition: transform .2s var(--ease-out), background .2s;
}
.open svg { stroke-width: 2.2; margin-top: var(--nudge); }
.open:hover { background: #ff7a33; }
.open:active { transform: scale(.97); }

/* ---------- Cards ---------- */

.cards { display: grid; gap: var(--u); width: var(--content); margin: 0 auto; }
.card { padding: var(--inset); border-radius: var(--radius-l); background: var(--surface); color: var(--text-soft); }
.label { margin-bottom: calc(var(--u) * 3); color: var(--text-muted); }
.label.is-highlight { color: var(--mode-highlight); }
.card p + p { margin-top: calc(var(--u) * 3); }
.small { margin-top: calc(var(--u) * 4); color: var(--text-muted); font-size: 13px; }

.notes { display: grid; grid-template-columns: repeat(7, 1fr); gap: var(--nudge); list-style: none; }
.notes li { display: flex; flex-direction: column; align-items: center; gap: var(--u); padding: calc(var(--u) * 2.4) 0 calc(var(--u) * 2); border-radius: var(--radius-s); background: var(--pill); }
.notes b { color: var(--text-strong); font-size: 20px; font-weight: 600; line-height: 1; letter-spacing: -.02em; }
.notes span { color: var(--text-muted); font-size: var(--fs-s); font-weight: 600; line-height: 1; }
.notes .is-root b { color: var(--accent); text-decoration: underline var(--nudge); text-underline-offset: 3px; }

.listen { display: flex; align-items: center; gap: calc(var(--u) * 4); padding: calc(var(--u) * 3) calc(var(--u) * 4); border-radius: var(--radius-s); background: var(--pill); }
.listen b { flex: none; color: var(--accent); font-size: 32px; font-weight: 600; line-height: 1; letter-spacing: -.02em; }
.listen span { color: var(--text); }

.chords { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.chords th, .chords td { padding: calc(var(--u) * 2) 0; text-align: left; border-bottom: var(--hairline) solid var(--line); }
.chords thead th { padding-top: 0; color: var(--text-faint); }
.chords tbody th { width: 22%; color: var(--text-muted); font-weight: 600; }
.chords td { color: var(--text-strong); font-weight: 600; }
.chords td + td { color: var(--text-soft); font-weight: 400; }
.chords tbody tr:last-child > * { border-bottom: 0; }
.chords + .label { margin-top: calc(var(--u) * 6); }

.loop { display: flex; flex-wrap: wrap; align-items: center; gap: calc(var(--u) * 2); }
.loop span { display: flex; flex-direction: column; align-items: center; gap: var(--u); min-width: calc(var(--u) * 14); padding: calc(var(--u) * 2.4) calc(var(--u) * 3) calc(var(--u) * 2); border-radius: var(--radius-s); background: var(--pill); }
.loop b { color: var(--text-strong); font-size: 18px; font-weight: 600; line-height: 1; }
.loop small { color: var(--text-muted); font-size: var(--fs-s); font-weight: 600; line-height: 1; }
.loop i { color: var(--text-faint); font-style: normal; }

.chips { display: flex; flex-wrap: wrap; gap: calc(var(--u) * 1.6); }
.card p.chips { margin-top: 0; }
.card p + p.chips { margin-top: calc(var(--u) * 4); }
.chip {
  display: inline-flex;
  align-items: center;
  height: calc(var(--u) * 7.2);
  padding: 0 calc(var(--u) * 3.2);
  border-radius: calc(var(--u) * 3.6);
  background: var(--pill);
  color: var(--text);
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  transition: background .2s;
}
a.chip:hover { background: var(--pill-thumb); color: var(--text-strong); }
.chip.is-highlight { color: var(--mode-highlight); }
.chip.is-current { background: var(--accent); color: var(--bg); }
.keys { display: grid; grid-template-columns: repeat(6, 1fr); }
.keys .chip { justify-content: center; padding: 0; }

/* ---------- Footer ---------- */

.foot {
  width: var(--content);
  margin: 0 auto;
  padding: calc(var(--u) * 14) 0 calc(env(safe-area-inset-bottom, 0px) + var(--u) * 10);
  color: var(--text-faint);
  text-align: center;
}
.foot nav { display: flex; flex-wrap: wrap; justify-content: center; gap: calc(var(--u) * 2) calc(var(--u) * 5); margin-bottom: calc(var(--u) * 3); }
.foot a { color: var(--text-muted); text-decoration: none; }
.foot a:hover { color: var(--text-strong); }

@media (max-width: 520px) {
  .hero { padding-top: calc(var(--u) * 12); }
  .keys { grid-template-columns: repeat(4, 1fr); }
  .notes b { font-size: 17px; }
  .listen { gap: calc(var(--u) * 3); padding: calc(var(--u) * 3); }
}
`;

/* ---------- Write ---------- */

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
writeFileSync(`${OUT}/scales.css`, CSS);
copyFileSync('scripts/assets/inter-latin.woff2', `${OUT}/inter-latin.woff2`);
writeFileSync(`${OUT}/index.html`, hubPage());

const urls = [`${SITE}/scales/`];
ROOTS.forEach((_, r) => MODES.forEach((_, m) => {
  const scale = scaleOf(r, m);
  mkdirSync(`${OUT}/${scale.slug}`);
  writeFileSync(`${OUT}/${scale.slug}/index.html`, scalePage(scale));
  urls.push(`${SITE}/scales/${scale.slug}/`);
}));

writeFileSync(`${OUT}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${u}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}
</urlset>
`);

console.log(`Wrote ${urls.length} pages to /${OUT}/`);
