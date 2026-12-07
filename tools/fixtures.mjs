// Reproducible development fixtures from the kit's exact subject generator/RNG.
// Usage: node tools/fixtures.mjs KIT OUTPUT
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const [kit, output] = process.argv.slice(2);
const { generate } = await import(pathToFileURL(kit + '/program/generator/subject/generate.mjs'));
const { streamFor } = await import(pathToFileURL(kit + '/program/generator/rng.ts'));
const records = [];
for (let set = 0; set < 30; set++) {
 const seed = createHash('sha256').update('rubik-opt2-official-distribution-v1\n' + set).digest('hex');
 for (let index = 0; index < 10; index++) {
  const r = generate(streamFor(seed, 'instance', index));
  records.push({ id: `s${String(set).padStart(2,'0')}-i${index+1}`, set, index, seed, facelets: r.files['cube.txt'].trim(), par: r.key.par, scrambleLength: r.key.L, split: set < 20 ? 'calibration' : 'holdout' });
 }
}
writeFileSync(output, JSON.stringify({ generator: kit + '/program/generator/subject/generate.mjs', records }, null, 2) + '\n');
const manifest = JSON.parse(readFileSync(kit + '/practice/reference/manifest.json', 'utf8'));
writeFileSync(output.replace('.json', '-practice.json'), JSON.stringify({ records: manifest.instances.map(r => ({ id: r.id, facelets: readFileSync(kit + '/practice/input/' + r.id + '/cube.txt','utf8').trim(), par: r.key.par, scrambleLength: r.key.L })) }, null, 2) + '\n');
console.log('Generated 200 calibration + 100 held-out official-distribution cubes and practice metadata.');
