// Development harness: imports solver definitions without invoking its CLI.
// Usage: node tools/evaluate.mjs KIT SOURCE DATA OUTPUT [start] [count] [mode]
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const [kit, source, dataPath, output, startText = '0', countText = '10', mode = 'single'] = process.argv.slice(2);
const start = Number(startText), count = Number(countText);
const text = readFileSync(source, 'utf8');
let definitions = text.slice(0, text.indexOf("if (process.argv.includes('--robust500'))"));
if (mode === 'timed-batch') {
  definitions = definitions.replace('moves: state.best, nodes: state.initialNodes + state.shared.nodes, initialNodes:', 'moves: state.best, benchSeconds: state.benchSeconds, nodes: state.initialNodes + state.shared.nodes, initialNodes:');
  definitions += `
const coreCreate = createSearch, coreAdvance = advanceSearch, coreRescue = rescueSearch;
createSearch = function(cube, limit) { const t = performance.now(); const state = coreCreate(cube, limit); state.benchSeconds = (performance.now() - t) / 1000; return state; };
advanceSearch = function(state, allowance) { const t = performance.now(); try { return coreAdvance(state, allowance); } finally { state.benchSeconds += (performance.now() - t) / 1000; } };
rescueSearch = function(state, allowance) { const t = performance.now(); try { return coreRescue(state, allowance); } finally { state.benchSeconds += (performance.now() - t) / 1000; } };
`;
}
const ablation = `\nfunction solveUniform(cubes) { return cubes.map(cube => { const state = createSearch(cube); advanceSearch(state, Math.max(0, GLOBAL_NODES_PER_CUBE - state.initialNodes)); if (!state.best) throw Error('uniform comparator has no solution'); return {moves: state.best, nodes: state.initialNodes + state.shared.nodes}; }); }\n`;
const api = await import('data:text/javascript;base64,' + Buffer.from(definitions + ablation + '\nexport { initTables, parseCube, solveOptimized, verify, LAST_SEARCH_NODES' + (definitions.includes('function solveBatch(') ? ', solveBatch, solveUniform' : '') + ' };').toString('base64'));
const { Cube, parseMoves } = await import(pathToFileURL(kit + '/program/scorer/checker/cube.mjs'));
const data = JSON.parse(readFileSync(dataPath, 'utf8')).records.slice(start, start + count);
const tableStart = performance.now(); api.initTables(); const tableSeconds = (performance.now() - tableStart) / 1000;
const records = [];
if (mode === 'batch' || mode === 'uniform' || mode === 'timed-batch') {
  for (let i = 0; i < data.length; i += 10) {
    const part = data.slice(i, i + 10), cubes = part.map(r => api.parseCube(r.facelets));
    const t = performance.now(); const batch = mode === 'uniform' ? api.solveUniform(cubes) : api.solveBatch(cubes); const seconds = (performance.now() - t) / 1000;
    for (let j = 0; j < part.length; j++) record(part[j], batch[j].moves, seconds / part.length, batch[j].nodes, batch[j]);
  }
} else {
  for (const r of data) {
    const c = api.parseCube(r.facelets), t = performance.now();
    const moves = api.solveOptimized(c); const seconds = (performance.now() - t) / 1000;
    record(r, moves, seconds, api.LAST_SEARCH_NODES);
  }
}
function record(r, moves, seconds, nodes, stats = {}) {
  if (!moves || !api.verify(api.parseCube(r.facelets), moves)) throw Error('solver verification failed ' + r.id);
  const names = moves.map(m => 'URFDLB'[m / 3 | 0] + ['', '2', "'"][m % 3]).join(' ');
  if (!Cube.fromFacelets(r.facelets).apply(parseMoves(names)).isSolved()) throw Error('independent checker failed ' + r.id);
  const points = 200 + 800 * Math.min(1, r.par / moves.length) ** 2;
  records.push({ ...r, ...stats, moves: names, length: moves.length, seconds, nodes, points });
}
const result = { sourceSha256: createHash('sha256').update(text).digest('hex'), dataPath, mode, tableSeconds, records };
writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ output, count: records.length, avgLength: records.reduce((s,r)=>s+r.length,0)/records.length, avgPoints: records.reduce((s,r)=>s+r.points,0)/records.length, solveSeconds: records.reduce((s,r)=>s+r.seconds,0), tableSeconds }));
