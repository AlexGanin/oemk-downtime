// Node adapter for testing the real browser Worker protocol without a browser host.
import { parentPort } from 'node:worker_threads';
globalThis.self=globalThis;
globalThis.postMessage=(message)=>parentPort.postMessage(message);
parentPort.on('message',data=>globalThis.onmessage?.({data}));
let activePoints=[];
globalThis.fetch=async function(url,{signal}={}){
 await new Promise(r=>setTimeout(r,1));if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 const query=new URL(url,'http://fixture.local').searchParams;const offset=Number(query.get('cursor')??0),from=Date.parse(query.get('from')),to=Date.parse(query.get('to'));const total=Math.floor((to-from)/1000)*activePoints.length;const size=Math.min(5000,total-offset);const rows=Array.from({length:size},(_,i)=>{const n=offset+i;const second=Math.floor(n/activePoints.length),p=activePoints[n%activePoints.length];return {id:n+1,sessionId:'test',sourceId:p.sourceId,sequence:second,pointId:p.id,metric:p.metric,unit:p.unit,value:p.unit==='°C'?50:second%120===0?8:2,quality:'good',measuredAt:new Date(from+second*1000).toISOString(),receivedAt:new Date(from+second*1000).toISOString(),speed:3.4};});return {ok:true,json:async()=>({rows,cursor:offset+size<total?String(offset+size):null,highWater:total})};
};
parentPort.on('message',data=>{if(data.points)activePoints=data.points;});
await import('../apps/web/src/history.worker.ts');
parentPort.postMessage({type:'ready'});
