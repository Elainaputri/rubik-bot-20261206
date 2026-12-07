// Parent audit of saved child evidence: no solver execution or benchmark load.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Cube,parseMoves} from '/root/.openclaw/workspace/rubiks-bounty/rubiks-cube-solver-01-run-20261206-kit/program/scorer/checker/cube.mjs';
const load=n=>JSON.parse(readFileSync(`evidence/${n}.json`));
const sha=createHash('sha256').update(readFileSync('main.ts')).digest('hex');
assert.equal(sha,'ee37032d78404092f0ec88a8994fda001018513d8155296957f76ae821904822');
const fixtures=JSON.parse(readFileSync('/tmp/opt2-fixtures.json')).records;
const ca=load('opt2-a-calibration'), cb=load('opt2-b-calibration'),ha=load('opt2-a-holdout'),hb=load('opt2-b-holdout'),ab=load('opt2-ablation');
let verified=0;
const audit=d=>{for(const r of d.records){const f=fixtures.find(f=>f.id===r.id);assert.equal(r.facelets,f.facelets);assert.equal(r.par,f.par);const m=parseMoves(r.moves);assert.equal(m.length,r.length);assert(Cube.fromFacelets(r.facelets).apply(m).isSolved());assert(Math.abs(r.points-(200+800*Math.min(1,r.par/r.length)**2))<1e-9);verified++;}assert(Math.abs(d.meanPoints-d.records.reduce((s,r)=>s+r.points,0)/d.records.length)<1e-9);};
for(const d of [cb,hb,ha,ab.uniform]){assert(d.sourceSha256===sha||d===ha);audit(d);}
const paired=(a,b)=>{const result={improve:0,tie:0,regress:0};for(let i=0;i<a.records.length;i++){assert.equal(a.records[i].facelets,b.records[i].facelets);const delta=b.records[i].length-a.records[i].length;result[delta<0?'improve':delta>0?'regress':'tie']++;}assert.equal(result.regress,0);return result;};
for(const d of [cb,hb])for(let i=0;i<d.records.length;i+=10){const part=d.records.slice(i,i+10),sum=part.reduce((n,r)=>n+r.nodes,0);assert(sum>=200000000&&sum<=200004095);assert.equal(sum,part[0].batchNodes);for(const r of part)assert.equal(r.nodes,r.initialNodes+r.optimizationNodes);}
const uniform=paired(cb.records.length===50?cb:{records:cb.records.slice(0,50)},ab.uniform);assert.equal(uniform.tie,50);
const result={sourceSha256:sha,independentlyVerified:verified,calibration:paired(ca,cb),holdout:paired(ha,hb),uniformComparison:uniform,nodeAccountingVerified:true,conclusion:'Gains against submitted baseline; adaptive versus uniform ties on all 50 sampled lengths.'};
writeFileSync('evidence/opt2-parent-audit.json',JSON.stringify(result,null,2)+'\n');
const slowest=hb.perSet.toSorted((a,b)=>(b.solveSeconds??b.seconds)-(a.solveSeconds??a.seconds))[0];
console.log(JSON.stringify({result,holdoutPerSet:hb.perSet}));
