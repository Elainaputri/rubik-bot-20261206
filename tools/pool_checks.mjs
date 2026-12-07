// Focused scheduler tests using the real scheduler functions and controlled work streams.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const source=readFileSync(new URL('../main.ts',import.meta.url),'utf8');
function body(name,next) {const start=source.indexOf('function '+name+'(');return source.slice(start,source.indexOf('function '+next+'(',start));}
const advanceFactory=new Function('NODE_SLICE','inverseMoves','mapMoveFace','verify',body('advanceSearch','solveOptimized')+';return advanceSearch;');
const advance=advanceFactory(4096,x=>x,x=>x,()=>true);
function state(done=false){const shared={nodes:0,length:20};const views=Array.from({length:6},(_,i)=>({done,orientation:{faceReverse:[]},inv:0,iterator:(function*(){while(true){shared.nodes+=4096;yield null;}})()}));return {cube:{},best:Array(20).fill(0),shared,views,lowerBound:0,cursor:0,initialNodes:0,lastImprovement:0,done:false};}
const checks=[];
for(const allowance of [0,1,4095,4096,4097]){const s=state();const used=advance(s,allowance);assert(used>=allowance&&used<=allowance+4095);checks.push({allowance,used});}
const cursorState=state();advance(cursorState,1);assert.equal(cursorState.cursor,1);advance(cursorState,1);assert.equal(cursorState.cursor,2);
const exhausted=state(true);assert.equal(advance(exhausted,100),0);assert(exhausted.done);
const bounded=state();bounded.shared.length=bounded.lowerBound;assert.equal(advance(bounded,100),0);assert(bounded.done);
function batchTest(scenario){
 const allocations=[],created=[],rescueCalls=[];
 const create=(cube,limit)=>{assert(limit>=0);const s=state();s.cube=cube;s.initialNodes=Math.min(limit,scenario.initial??100);s.best=cube===0&&scenario.missing?null:s.best;created.push(s);return s;};
 const step=(s,allowance)=>{assert(allowance>=0);allocations.push([s.cube,allowance]);s.shared.nodes+=allowance;if(s.cube===0&&scenario.viewRescue)s.best=Array(20).fill(0);if(s.shared.nodes>=6000000)s.done=true;return allowance;};
 const rescue=(s,allowance)=>{assert(allowance>=0);rescueCalls.push(allowance);s.initialNodes+=allowance;s.best=Array(21).fill(0);s.shared.length=21;return allowance;};
 const solve=new Function('initTables','GLOBAL_NODES_PER_CUBE','INITIAL_NODE_BUDGET','NODE_BUDGET','NODE_SLICE','FALLBACK_NODE_BUDGET','POOL_QUANTUM','createSearch','advanceSearch','rescueSearch','verify',body('solveBatch','benchmarkOptimized')+';return solveBatch;')(()=>{},20000000,5000000,6000000,4096,50000000,1048576,create,step,rescue,()=>true);
 const result=solve([0,1]);assert.equal(result.length,2);assert(result[0].batchNodes<=40000000+4095);for(const r of result)assert(r.optimizationNodes>=6000000);
 assert.equal(result.reduce((n,r)=>n+r.nodes,0),result[0].batchNodes);
 if(scenario.viewRescue)assert.equal(rescueCalls.length,0);
 return {scenario,...{allocations,rescueCalls,total:result[0].batchNodes}};
}
const scenarios=[batchTest({}),batchTest({missing:true,viewRescue:true}),batchTest({missing:true,initial:5000000})];
const result={sourceSha256:createHash('sha256').update(source).digest('hex'),passed:true,scope:'real extracted scheduler with controlled streams; not a real cube search or runtime proof',softSliceChecks:checks,cursorResume:true,allDone:true,lowerBound:true,alternativeViewRescue:true,reserveAndNodeAccounting:true,scenarios};
writeFileSync(new URL('../evidence/opt2-pool-checks.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log('PASS: slice accounting, cursor continuation, done/lower-bound termination, alternate-view rescue, fallback reserves, and batch accounting.');
