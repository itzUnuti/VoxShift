/**
 * Recomputes the population statistics in src/perception/references.ts from the raw data of
 * Hillenbrand, Getty, Clark & Wheeler (1995), as archived from the author's site.
 * Run with `npm run references`, or `npm run references -- path/to/vowdata.dat` for a local copy.
 * The data file is not redistributed with this project.
 */
import { readFile } from 'node:fs/promises';

const URL = 'https://web.archive.org/web/2020id_/https://homepages.wmich.edu/~hillenbr/voweldata/vowdata.dat';
const WEIGHTS = [0.089, 0.102, 0.121, 0.669];

async function download() {
  const response = await fetch(URL);
  if (!response.ok) throw new Error(`The archive answered ${response.status}. Download ${URL} in a browser and pass its path.`);
  return response.text();
}
const text = process.argv[2] ? await readFile(process.argv[2], 'utf8') : await download();
const speakers = new Map();
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([mw]\d\d)(\w\w)\s+(.*)$/);
  if (!m) continue;
  const [, f0, ...f] = m[3].trim().split(/\s+/).map(Number);
  if (!speakers.has(m[1])) speakers.set(m[1], []);
  speakers.get(m[1]).push({ f0, f: f.slice(0, 4) });
}
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const sd = (v) => Math.sqrt(v.reduce((s, x) => s + (x - mean(v)) ** 2, 0) / (v.length - 1));
// Zero means "not measurable" in the source file.
const geo = (v) => Math.exp(mean(v.filter((x) => x > 0).map(Math.log)));
const phi = (f) => f.reduce((s, x, i) => s + (WEIGHTS[i] * x) / (2 * i + 1), 0) / WEIGHTS.reduce((a, b) => a + b);

for (const [key, name] of [['m', 'men'], ['w', 'women']]) {
  const group = [...speakers].filter(([id]) => id[0] === key).map(([, rows]) => rows);
  const f0 = group.map((rows) => geo(rows.map((r) => r.f0)));
  const scale = group.map((rows) => mean(rows.filter((r) => r.f.every((x) => x > 0)).map((r) => phi(r.f)))).filter(Number.isFinite);
  console.log(name, {
    speakers: group.length,
    f0: mean(f0).toFixed(1),
    f0SdSemitones: sd(f0.map((x) => 12 * Math.log2(x))).toFixed(2),
    phi: mean(scale).toFixed(1),
    phiSd: sd(scale).toFixed(1),
    formants: [0, 1, 2, 3].map((i) => Math.round(mean(group.map((rows) => geo(rows.map((r) => r.f[i])))))),
  });
}
