import { spawn } from 'node:child_process';
import { mkdtempSync,rmSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
const dir=mkdtempSync(join(tmpdir(),'oemk-acceptance-')),port=Number(process.env.ACCEPTANCE_PORT??3107),base=`http://127.0.0.1:${port}`;
const env={...process.env,DATABASE_PATH:join(dir,'acceptance.sqlite'),API_PORT:String(port),SIMULATOR_AUTOSTART:'false'};let logs='';
const server=spawn(process.execPath,['--import','tsx','apps/api/src/main.ts'],{env,stdio:['ignore','pipe','pipe']});server.stdout.on('data',x=>logs+=x);server.stderr.on('data',x=>logs+=x);let simulator:ReturnType<typeof spawn>|null=null;
const call=async(path:string,token='',body?:unknown,method=body?'POST':'GET')=>{const r=await fetch(`${base}/api${path}`,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();return {status:r.status,data};};
let socket:ReturnType<typeof io>|null=null;
try {
 for(let i=0;i<100;i++){try{const r=await fetch(`${base}/api/health`);if(r.ok)break;}catch{}await new Promise(r=>setTimeout(r,100));if(i===99)throw Error(logs);}
 assert.equal((await call('/snapshot')).status,401);
 const dispatcher=(await call('/auth/login','',{id:'dispatcher',password:'demo350'})).data.token;
 const engineer=(await call('/auth/login','',{id:'engineer',password:'demo350'})).data.token;
 const supervisor=(await call('/auth/login','',{id:'supervisor',password:'demo350'})).data.token;
 assert.equal((await call('/simulator/control',engineer,{running:true})).status,403);
 assert.equal((await call('/simulator/control',dispatcher,{speed:1000})).status,400);
 await call('/simulator/control',dispatcher,{reset:true,running:true,scenario:'degradation',speed:30});
 let socketSnapshots=0;socket=io(base,{auth:{token:dispatcher},transports:['websocket'],autoConnect:false});socket.on('snapshot',()=>socketSnapshots++);socket.connect();
 simulator=spawn(process.execPath,['--import','tsx','apps/simulator/src/main.ts'],{env,stdio:['ignore','pipe','pipe']});simulator.stderr!.on('data',x=>logs+=x);
 let warning=false,stopped=false,snapshot:any;
 for(let i=0;i<200;i++){snapshot=(await call('/snapshot',dispatcher)).data;const f=snapshot.control.frame;warning ||= f.operations.some((o:any)=>o.technical==='warning');stopped ||= snapshot.incidents.some((i:any)=>i.routeImpact);if(f.elapsed>=110)break;await new Promise(r=>setTimeout(r,100));}
 assert.equal(warning,true,'Предупреждение видно до отказа');assert.equal(stopped,true,'Сервер обнаружил остановку');
 await call('/simulator/control',dispatcher,{running:false});await new Promise(r=>setTimeout(r,150));snapshot=(await call('/snapshot',dispatcher)).data;
 const incident=snapshot.incidents.find((i:any)=>i.routeImpact);assert(incident);assert(incident.end,'Интервал завершён после восстановления');assert(incident.warningAt<incident.start);assert(incident.readyAt<=incident.resumeAt);
 const engineerChange=await call(`/incidents/${encodeURIComponent(incident.id)}`,engineer,{version:incident.version,status:'confirmed'},'PATCH');assert.equal(engineerChange.status,400);
 const update=await call(`/incidents/${encodeURIComponent(incident.id)}`,dispatcher,{version:incident.version,status:'confirmed',reason:'Неисправность привода',responsible:'Механическая служба',comment:'Приёмочный сценарий: диагностика редуктора проверена.'},'PATCH');assert.equal(update.status,200);
 const audit=(await call(`/incidents/${encodeURIComponent(incident.id)}/audit`,dispatcher)).data;assert(audit.some((a:any)=>a.author==='Анна Смирнова'));
 const history=(await call(`/diagnostics/history?equipment=R1&from=${new Date(incident.start-20000).toISOString()}&to=${new Date(incident.end+10000).toISOString()}`,engineer)).data;assert(history.rows.length>0);assert(history.rows.some((r:any)=>r.value>4.5&&r.metric==='vibrationVelocityRms'));
 socket.disconnect();socket.connect();await new Promise(r=>setTimeout(r,500));assert(socketSnapshots>=2,'Снимок восстановлен после переподключения');
 const approved=await call('/analytics/approve',supervisor,{});assert.equal(approved.status,201);
 const final=(await call('/snapshot',supervisor)).data;assert(final.report.approvedBy);assert.equal(final.analytics.routeMs,final.analytics.plannedMs+final.analytics.unplannedMs);assert.equal(final.analytics.reasons.reduce((n:number,r:any)=>n+r.ms,0),final.analytics.routeMs);
 const result={checkedAt:new Date().toISOString(),passed:true,scenario:'degradation',warning,stopped,routeMs:final.analytics.routeMs,equipmentMs:final.analytics.equipmentMs,incident:{start:incident.start,readyAt:incident.readyAt,resumeAt:incident.resumeAt},approvedBy:final.report.approvedBy,websocketSnapshots:socketSnapshots,historyRows:history.rows.length};writeFileSync('docs/acceptance-result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}catch(e){console.error(logs.slice(-4000));throw e;}finally{socket?.disconnect();simulator?.kill('SIGTERM');server.kill('SIGTERM');await new Promise(r=>setTimeout(r,500));rmSync(dir,{recursive:true,force:true});}
