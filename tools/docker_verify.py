# Development-only Docker validation. The watchdog is outside the solver.
import json, pathlib, subprocess, time, hashlib, sys, uuid
repo=pathlib.Path(sys.argv[4]) if len(sys.argv)>4 else pathlib.Path(__file__).resolve().parent.parent
kit=pathlib.Path('/root/.openclaw/workspace/rubiks-bounty/rubiks-cube-solver-01-run-20261206-kit')
image='sha256:de170b39439eb0e5a3444ad7d60b015614a381e10fecae2e30ec9e735122f38d'
inp,out,result=map(pathlib.Path,sys.argv[1:4]);out.mkdir(parents=True,exist_ok=True)
name='rubik-opt3-'+uuid.uuid4().hex[:12]
args=['docker','run','--name',name,'--rm','--network','none','--cpus','1','--memory','512m','--memory-swap','512m','--pids-limit','64','--read-only','--tmpfs','/tmp:rw,nosuid,nodev,size=64m','-v',str(repo)+':/bot:ro','-v',str(inp)+':/input:ro','-v',str(out)+':/output',image,'node','/bot/main.ts']
start=time.perf_counter()
try:
 p=subprocess.run(args,text=True,capture_output=True,timeout=48)
 seconds=time.perf_counter()-start
 if p.returncode:raise RuntimeError(p.stderr)
except BaseException:
 subprocess.run(['docker','rm','-f',name],capture_output=True)
 raise
script="""import {readFileSync,readdirSync} from 'node:fs';
import {Cube,parseMoves} from '"""+str(kit/'program/scorer/checker/cube.mjs')+"""';
const [inp,out]=process.argv.slice(1);const records=[];
for(const id of readdirSync(inp).sort()){
 const text=readFileSync(out+'/'+id+'/solution.txt','utf8'), m=parseMoves(text);
 const cube=Cube.fromFacelets(readFileSync(inp+'/'+id+'/cube.txt','utf8').trim());
 if(!m||Buffer.byteLength(text)>1024||!cube.apply(m).isSolved())throw Error('checker rejected '+id);
 records.push({id,length:m.length});
}console.log(JSON.stringify(records));"""
v=subprocess.run(['node','--input-type=module','-e',script,str(inp),str(out)],check=True,text=True,capture_output=True)
records=json.loads(v.stdout)
digest=hashlib.sha256(b''.join(r['id'].encode()+b'\0'+(out/r['id']/'solution.txt').read_bytes() for r in records)).hexdigest()
d={'sourceSha256':hashlib.sha256((repo/'main.ts').read_bytes()).hexdigest(),'input':str(inp),'image':image,'count':len(records),'dockerSecondsIncludingStartupAndTables':seconds,'targetSeconds':42,'watchdogSeconds':48,'meetsTarget':seconds<=42,'allVerified':True,'outputSha256':digest,'records':records}
result.write_text(json.dumps(d,indent=2)+'\n');print(json.dumps(d),flush=True)
