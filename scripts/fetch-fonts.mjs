// One-off helper: downloads Cairo woff2 files (arabic + latin subsets) for self-hosting.
// Run with network access: node scripts/fetch-fonts.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const URL =
  'https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap';
const outDir = path.resolve('public/fonts');

const css = await (await fetch(URL, { headers: { 'User-Agent': UA } })).text();

const blocks = css.split('@font-face').slice(1);
const wanted = [];
let currentSubset = '';
for (const block of blocks) {
  const subsetMatch = block.match(/\/\*\s*([a-z-]+)\s*\*\//);
  // The subset comment appears *before* @font-face in the CSS, so track it from the raw text.
  if (subsetMatch) currentSubset = subsetMatch[1] ?? currentSubset;
  const weight = block.match(/font-weight:\s*(\d+)/)?.[1];
  const src = block.match(/url\((https:[^)]+\.woff2)\)/)?.[1];
  const subset = block.match(/\/\*\s*([a-z-]+)\s*\*\//)?.[1] ?? currentSubset;
  if (weight && src) wanted.push({ weight, src, subset });
}

// Re-parse properly: walk the CSS as (comment, font-face) pairs.
const pairs = [];
const re = /\/\*\s*([a-z-]+)\s*\*\/\s*@font-face\s*{([^}]*)}/g;
let m;
while ((m = re.exec(css))) {
  const subset = m[1];
  const body = m[2] ?? '';
  const weight = body.match(/font-weight:\s*(\d+)/)?.[1];
  const src = body.match(/url\((https:[^)]+\.woff2)\)/)?.[1];
  if (subset && weight && src) pairs.push({ subset, weight, src });
}

const keep = pairs.filter((p) => p.subset === 'arabic' || p.subset === 'latin');
await mkdir(outDir, { recursive: true });

const manifest = [];
for (const { subset, weight, src } of keep) {
  const buf = Buffer.from(await (await fetch(src, { headers: { 'User-Agent': UA } })).arrayBuffer());
  const file = `cairo-${weight}-${subset}.woff2`;
  await writeFile(path.join(outDir, file), buf);
  manifest.push({ file, weight, subset, bytes: buf.length });
  console.log('saved', file, buf.length);
}
console.log(JSON.stringify(manifest, null, 2));
