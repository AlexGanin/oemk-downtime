import 'dotenv/config';
import { createWriteStream } from 'node:fs';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { historyMeasurements } from '../../../packages/fixtures/src/index.ts';
import { settings } from '../../../packages/config/src/index.ts';
const args=process.argv.slice(2);const value=(key:string,fallback:string)=>{const i=args.indexOf(key);return i>=0?args[i+1]:fallback;};
const seconds=Number(value('--seconds','120')),seed=Number(value('--seed','350')),output=value('--output','data/history.json'),api=value('--api','');
if(!Number.isInteger(seconds)||seconds<1||seconds>86400)throw Error('--seconds: от 1 до 86400');
await mkdir(dirname(output),{recursive:true});const stream=createWriteStream(output);stream.write('[\n');
let sessionId='history-export';if(api){const res=await fetch(`${api}/simulator/state`,{headers:{'x-simulator-key':process.env.SIMULATOR_KEY??'local-demo-simulator'}});if(!res.ok)throw Error('API недоступно');sessionId=(await res.json() as any).control.sessionId;}
for(let s=0;s<seconds;s++){const packet={schemaVersion:1,sourceId:'roughing-diagnostics',sessionId,sequence:10000000+s,measuredAt:new Date(settings.baseTime-(seconds-s)*1000).toISOString(),measurements:historyMeasurements(s,seed)};if(!stream.write((s?',\n':'')+JSON.stringify(packet)))await once(stream,'drain');if(api){const res=await fetch(`${api}/telemetry`,{method:'POST',headers:{'Content-Type':'application/json','x-simulator-key':process.env.SIMULATOR_KEY??'local-demo-simulator'},body:JSON.stringify(packet)});if(!res.ok)throw Error(`API ${res.status}: ${await res.text()}`);}}
stream.end('\n]\n');await once(stream,'finish');console.log(`${seconds*186} значений → ${output}${api?' · импортированы через API':''}`);
