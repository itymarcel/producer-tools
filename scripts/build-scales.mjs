// Builds /scales/: one page per key and mode (12 × 7 = 84), a hub page and a sitemap.
// Run from the repo root: node scripts/build-scales.mjs
// Everything in /scales/ is generated, so edit this script rather than the pages.

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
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
    label: 'major', title: 'Major', also: 'Ionian',
    family: 'major',
    about: 'The major scale is the home of most pop, dance and film music. It sounds bright and settled, because every chord in it pulls back towards the root.',
    degree: 6, why: 'the 7th, a half step below the root, is what pulls a melody home',
    vamp: [0, 4, 5, 3]
  },
  {
    label: 'minor', title: 'Minor', also: 'natural minor, Aeolian',
    family: 'minor',
    about: 'The natural minor scale is the default for sad, dark or serious music: most minor-key pop, trap, drum and bass and cinematic writing starts here.',
    degree: 5, why: 'the minor 6th gives minor its heavy, falling sound',
    vamp: [0, 5, 6]
  },
  {
    label: 'Dorian', title: 'Dorian', also: null,
    family: 'minor',
    about: 'Dorian is a minor mode with a major 6th. That one raised note takes the gloom out of minor and makes it soulful rather than sad, which is why it turns up in funk, jazz, house, lo-fi and neo-soul.',
    degree: 5, why: 'the major 6th over a minor chord is the Dorian sound',
    vamp: [0, 3]
  },
  {
    label: 'Phrygian', title: 'Phrygian', also: null,
    family: 'minor',
    about: 'Phrygian is a minor mode with a flat 2nd, a half step above the root. It sounds dark and tense, and is the sound of flamenco, a lot of metal riffs, and menacing drill and trap melodies.',
    degree: 1, why: 'the flat 2nd, rubbing a half step against the root, is the Phrygian sound',
    vamp: [1, 0]
  },
  {
    label: 'Lydian', title: 'Lydian', also: null,
    family: 'major',
    about: 'Lydian is a major mode with a sharp 4th. It floats instead of landing, which makes it a favourite for dreamy, wide-eyed film and game music, and for ambient pads.',
    degree: 3, why: 'the sharp 4th is what makes Lydian sound weightless',
    vamp: [0, 1]
  },
  {
    label: 'Mixolydian', title: 'Mixolydian', also: null,
    family: 'major',
    about: 'Mixolydian is a major mode with a flat 7th. It keeps the brightness of major but loses its sweetness, giving the bluesy, laid-back sound of a lot of rock, funk and Afrobeats.',
    degree: 6, why: 'the flat 7th is what makes Mixolydian sound bluesy rather than sweet',
    vamp: [6, 3, 0]
  },
  {
    label: 'Locrian', title: 'Locrian', also: null,
    family: 'diminished',
    about: 'Locrian has a flat 2nd and a flat 5th, so its root chord is diminished and never feels at rest. It is rarely a home key, but it is the scale to reach for over a half-diminished chord, and for unsettling, horror-like tension.',
    degree: 4, why: 'the flat 5th makes the root chord diminished, which is why Locrian never settles',
    vamp: [0, 1]
  }
];
// MODES runs Major, Dorian, Phrygian, Lydian, Mixolydian, Minor, Locrian; MODE_INFO is in reading order.
const INFO_FOR = [0, 2, 3, 4, 5, 1, 6];
const READING_ORDER = [0, 5, 1, 2, 3, 4, 6]; // mode indexes in the order the hub lists them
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
      seventh: note.name + seventh,
      quality: triad
    };
  });
}

/** The six other modes that use exactly the same notes. */
function relatives(scale) {
  return scale.mode.steps.map((step, i) => {
    if (i === 0) return null;
    const modeIndex = mod(scale.modeIndex + i, 7);
    return scaleOf(mod(scale.root.pitch + step, 12), modeIndex);
  }).filter(Boolean)
    // Major and minor first: they're what people know.
    .sort((a, b) => READING_ORDER.indexOf(a.modeIndex) - READING_ORDER.indexOf(b.modeIndex));
}

/* ---------- HTML ---------- */

const esc = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nameOf = scale => `${scale.root.name} ${info(scale.modeIndex).label}`;
const asciiName = scale => `${ascii(scale.root.name)} ${info(scale.modeIndex).title}`;
const link = scale => `<a href="../${scale.slug}/">${esc(nameOf(scale))}</a>`;
const list = items => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

const WHITE_KEYS = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23];
const BLACK_KEYS = [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6], [13, 8], [15, 9], [18, 11], [20, 12], [22, 13]];

/** A two-octave keyboard from C, with the scale from its root up to the root an octave higher. */
function keyboard(scale) {
  const W = 50, H = 190, BW = 30, BH = 118;
  const keys = [...scale.mode.steps.map(step => scale.root.pitch + step), scale.root.pitch + 12];
  const names = new Map(keys.map((key, i) => [key, scale.notes[i % 7].name]));
  const roots = new Set([scale.root.pitch, scale.root.pitch + 12]);
  const fill = (key, base) => (names.has(key) ? 'var(--accent)' : base);
  const xOf = key => {
    const white = WHITE_KEYS.indexOf(key);
    if (white >= 0) return white * W + W / 2;
    const [, gap] = BLACK_KEYS.find(([pitch]) => pitch === key);
    return gap * W;
  };
  const whites = WHITE_KEYS.map((key, i) =>
    `<rect x="${i * W + 0.5}" y="0.5" width="${W}" height="${H}" fill="${fill(key, '#FFF')}" stroke="#000"/>`).join('');
  const blacks = BLACK_KEYS.map(([key, gap]) =>
    `<rect x="${gap * W - BW / 2 + 0.5}" y="0.5" width="${BW}" height="${BH}" fill="${fill(key, '#000')}" stroke="#000"/>`).join('');
  const labels = keys.map(key =>
    `<text x="${xOf(key) + 0.5}" y="${H + 32}" text-anchor="middle"${roots.has(key) ? ' font-weight="800"' : ''}>${esc(names.get(key))}</text>`).join('');
  const label = `${nameOf(scale)} on a piano keyboard: ${scale.notes.map(n => n.name).join(', ')}`;
  return `<svg class="keyboard" viewBox="0 0 ${WHITE_KEYS.length * W + 1} ${H + 44}" role="img" aria-label="${esc(label)}">${whites}${blacks}<g font-size="22" fill="currentColor">${labels}</g></svg>`;
}

function page({ path, title, description, crumbs, body }) {
  const url = `${SITE}/${path}`;
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}/${href}` }))
  };
  const trail = crumbs.map(([name, href], i) =>
    i === crumbs.length - 1 ? `<span>${esc(name)}</span>` : `<a href="/${href}">${esc(name)}</a>`).join(' / ');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#DEDEDE">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Producer Tools">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}/piano-scales.png">
<meta name="twitter:card" content="summary">
<script type="application/ld+json">${JSON.stringify(breadcrumb)}</script>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'%3E%3Crect width='1' height='1'/%3E%3C/svg%3E">
<link rel="stylesheet" href="/scales/scales.css">
<script defer src="https://umami-production-aa024b01.up.railway.app/script.js" data-website-id="fd4f8a60-4096-4915-bf96-c1b09a29ab88" data-domains="producertools.hypersuper.uk"></script>
</head>
<body>
<nav class="wrap crumbs" aria-label="Breadcrumb">${trail}</nav>
${body}
<footer class="wrap footer">
  <a href="/">Producer Tools</a>
  <a href="/scales/">All scales</a>
  <a href="https://github.com/itymarcel/piano-scales" target="_blank" rel="noopener">Source</a>
  <a href="https://buymeacoffee.com/mcut3000" target="_blank" rel="noopener">Buy me a coffee</a>
  <span>&copy; finji / mcut3000</span>
</footer>
</body>
</html>
`;
}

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

  // The lead sentence: what the notes are, and the scale most people already know with the same notes.
  const sameAs = scale.modeIndex === 0 ? `Its relative minor is ${link(relMinor)}, which uses the same notes.`
    : scale.modeIndex === 5 ? `Its relative major is ${link(parent)}, which uses the same notes.`
    : `It uses the same notes as ${link(parent)}, starting from ${esc(scale.root.name)}.`;

  const steps = scale.mode.steps.map((step, i) => ((scale.mode.steps[i + 1] ?? 12) - step === 1 ? 'H' : 'W'));

  const body = `
<header class="wrap">
  <h1 class="title">${esc(name)} scale</h1>
  <p class="large">${esc(name)} is ${esc(list(notes))}. ${sameAs}</p>
</header>

<main class="wrap">
  <section class="tool">
    ${keyboard(scale)}
    <p class="cta"><a class="button" data-umami-event="scale-open-app" href="${APP}#${scale.slug}">Open ${esc(name)} in Piano Scales</a></p>
    <p class="note">Hear it, step through every key and mode, and add it to your phone's home screen to use offline. Free, no account.</p>
  </section>

  <section class="tool grid text">
    <div>
      <h2>Notes</h2>
      <table>
        <tr><th scope="row">Degree</th>${scale.degreeLabels.map(d => `<td>${esc(d)}</td>`).join('')}</tr>
        <tr><th scope="row">Note</th>${notes.map(n => `<td>${esc(n)}</td>`).join('')}</tr>
      </table>
      <p>Steps: ${steps.join(' ')} (W is a whole step, H a half step)</p>
      ${enharmonic ? `<p>On a keyboard this is the same as ${esc(enharmonic.name)} ${esc(mode.label)}, but it is almost always written as ${esc(name)} because that spelling needs fewer sharps and flats.</p>` : ''}
    </div>
    <div>
      <h2>The ${esc(mode.title === 'Major' || mode.title === 'Minor' ? mode.label : mode.title)} sound</h2>
      <p>${esc(mode.about)}</p>
      <p>In ${esc(name)}, listen for <b>${esc(special)}</b>: ${esc(mode.why)}.</p>
    </div>
  </section>

  <section class="tool grid text">
    <div>
      <h2>Chords in ${esc(name)}</h2>
      <table class="chords">
        <tr><th scope="col"></th><th scope="col">Triad</th><th scope="col">7th chord</th></tr>
        ${chords.map(c => `<tr><th scope="row">${esc(c.numeral)}</th><td>${esc(c.triad)}</td><td>${esc(c.seventh)}</td></tr>`).join('\n        ')}
      </table>
    </div>
    <div>
      <h2>Try this</h2>
      <p>Loop ${esc(vamp.map(c => c.triad).join(' – '))} (${esc(vamp.map(c => c.numeral).join(' – '))}) and play ${esc(name)} over it.</p>
    </div>
  </section>

  <section class="tool grid text">
    <div>
      <h2>Same notes, different home</h2>
      <p>${list(rels.map(link))} all use the same seven notes as ${esc(name)}. Only the root changes, and with it the mood.</p>
    </div>
    <div>
      <h2>Other modes on ${esc(rootLabel(ROOTS[scale.rootIndex]))}</h2>
      <p>${READING_ORDER.filter(m => m !== scale.modeIndex).map(m => link(scaleOf(scale.rootIndex, m))).join('<br>')}</p>
    </div>
  </section>

  <section class="tool text">
    <h2>${esc(mode.title)} in every key</h2>
    <p class="keys">${ROOTS.map((_, r) => {
      const other = scaleOf(r, scale.modeIndex);
      return r === scale.rootIndex ? `<span>${esc(nameOf(other))}</span>` : link(other);
    }).join(' ')}</p>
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

/** 'C♯ / D♭' for black keys, which the pages spell either way depending on the mode. */
const rootLabel = root => (root.alternate ? `${root.alternate.name} / ${root.name}` : root.name);

function hubPage() {
  const rows = ROOTS.map((root, r) => `<tr><th scope="row">${esc(rootLabel(root))}</th>${
    READING_ORDER.map(m => `<td><a href="${scaleOf(r, m).slug}/">${esc(nameOf(scaleOf(r, m)))}</a></td>`).join('')}</tr>`).join('\n      ');
  const modes = READING_ORDER.map(m => {
    const c = scaleOf(0, m);
    return `<p><b>${esc(info(m).title)}</b>. ${esc(info(m).about)} <a href="${c.slug}/">${esc(nameOf(c))}</a></p>`;
  }).join('\n    ');
  const body = `
<header class="wrap">
  <h1 class="title">Piano scales and modes</h1>
  <p class="large">Every major and minor scale, and all seven modes, in all twelve keys. Each page shows the notes on a keyboard, the chords that go with them, and the note that gives the mode its sound.</p>
</header>

<main class="wrap">
  <section class="tool">
    <table class="hub">
      <tr><th scope="col">Key</th>${READING_ORDER.map(m => `<th scope="col">${esc(info(m).title)}</th>`).join('')}</tr>
      ${rows}
    </table>
    <p class="cta"><a class="button" data-umami-event="scales-hub-open-app" href="${APP}">Open the Piano Scales app</a></p>
  </section>

  <section class="tool text modes">
    <h2>The seven modes</h2>
    ${modes}
  </section>
</main>`;
  return page({
    path: 'scales/',
    title: 'Piano Scales and Modes in Every Key: Notes, Chords and Keyboard Charts',
    description: 'Every major and minor scale and all seven modes (Dorian, Phrygian, Lydian, Mixolydian, Locrian) in all 12 keys, shown on a piano keyboard with their chords. Free.',
    crumbs: [['Producer Tools', ''], ['Scales', 'scales/']],
    body
  });
}

const CSS = `*, *::before, *::after { box-sizing: border-box; }
:root { --accent: #FF5A00; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  font: 400 clamp(20px, 1.25vw, 30px)/1.1875 "Neue Montreal", "Helvetica Neue", Helvetica, Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  color: #000;
  background: #DEDEDE;
}
h1, h2, p { margin: 0; font-weight: 400; font-size: inherit; }
h2, b { font-weight: 800; }
a { color: inherit; text-decoration: none; border-bottom: 1px solid currentcolor; }
a:hover { border-bottom-color: transparent; }

.wrap { width: calc(100% - 40px); margin: 0 auto; }
.crumbs { padding-top: 20px; font-size: 16px; }
.title { padding-top: 20px; font-size: clamp(48px, 7.03vw, 160px); line-height: 0.9; }
.large { margin-top: clamp(16px, 1.68vw, 43px); max-width: 30em; font: 400 clamp(28px, 2.81vw, 72px)/1 "Times Now", "Times New Roman", Times, serif; }
.large a { border-bottom-width: 2px; }

main.wrap { margin-top: 60px; }
.tool { padding: 60px 0; border: solid currentcolor; border-width: 1px 0; }
.tool + .tool { border-top: 0; }
.grid { display: grid; grid-template-columns: 1fr 1fr; column-gap: 20px; }
.text h2 { margin-bottom: 0.6em; }
.text p + p, .text table + p { margin-top: 1.1875em; }

.keyboard { display: block; width: 100%; max-width: 1100px; height: auto; }
.cta { margin-top: 40px; }
.button { display: inline-block; padding: 14px 22px; border: 0; border-radius: 999px; color: #FFF; background: #000; }
.button:hover { background: var(--accent); }
.note { margin-top: 12px; font-size: 16px; max-width: 40em; }

table { border-collapse: collapse; }
th, td { padding: 6px 18px 6px 0; text-align: left; font-weight: 400; border-bottom: 1px solid #BDBDBD; }
th[scope="row"], thead th, th[scope="col"] { font-weight: 800; }
.hub { width: 100%; font-size: 18px; }
.hub td, .hub th { padding: 8px 12px 8px 0; }
.keys { line-height: 1.6; }
.keys a, .keys span { margin-right: 1ch; white-space: nowrap; }
.keys span { font-weight: 800; }
.modes p { max-width: 40em; }

.footer { display: flex; flex-wrap: wrap; gap: 10px 2ch; padding-top: 20px; padding-bottom: 20px; }
.footer span { margin-left: auto; }

@media (max-width: 767px) {
  .wrap { width: calc(100% - 20px); }
  .crumbs { padding-top: 12px; }
  .title { padding-top: 12px; font-size: 48px; }
  .large { margin-top: 24px; font-size: 28px; }
  .tool { padding: 40px 0; }
  .grid { grid-template-columns: 1fr; }
  .grid > * + * { margin-top: 40px; }
  .hub { display: block; overflow-x: auto; }
  .footer span { width: 100%; margin-left: 0; }
}
`;

/* ---------- Write ---------- */

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
writeFileSync(`${OUT}/scales.css`, CSS);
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
