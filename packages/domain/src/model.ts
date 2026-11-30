import type { Frame, Order, Scenario, Measurement, Operation, CalendarWindow } from '../../contracts/src/index.ts';
import { operations, points, diagnosticPoints, random } from '../../fixtures/src/index.ts';
import { settings } from '../../config/src/index.ts';
export function routeOperations(order:Order):Operation[]{return operations.filter(o=>(o.route==='common'||o.route===order.route)&&(o.id!=='rkb'||order.useRkb));}
export function initialFrame(seed=350,order:Order,time:number=settings.baseTime):Frame{return {time,elapsed:0,route:order.route,orderId:order.id,mode:'production',operations:operations.map(o=>({id:o.id,units:[],technical:'healthy',production:'waiting',ready:true,completed:0})),issued:0,output:0,routeUnavailable:false,causeEquipment:null,reason:null,diagnosticsAvailable:true,seed,rng:seed,nextUnit:1};}
export function stepModel(previous:Frame,order:Order,scenario:Scenario,scenarioStart:number,windows:CalendarWindow[]=[]):Frame{
 const f:Frame=structuredClone(previous);if(previous.orderId!==order.id){f.issued=0;f.output=order.actual;} f.time+=1000;f.elapsed+=1;f.route=order.route;f.orderId=order.id;const age=(f.time-scenarioStart)/1000;
 const mode=windows.filter(w=>f.time>=w.start&&f.time<w.end).at(-1)?.mode;
 f.mode=mode??(f.time<Date.parse(order.startsAt)||(f.time>=Date.parse(order.endsAt)&&!f.operations.some(o=>o.units.length))?'off':scenario==='changeover'&&age<45?'changeover':'production');
 f.diagnosticsAvailable=!(scenario==='diagnostic-loss'&&age>=5&&age<65);
 const path=routeOperations(order);const active=new Set(path.map(o=>o.id));let failure:string|null=null;
 if(scenario==='roughing-fault'&&age>=5&&age<65)failure='R1';
 if(scenario==='hydro-fault'&&age>=5&&age<65)failure='hydro';
 if(scenario==='packaging-stop'&&age>=5&&age<120)failure=order.route==='medium'?'packaging':'small-finish';
 if(scenario==='inactive-fault'&&age>=5&&age<65)failure=order.route==='medium'?'small-mills':'finishing';
 if(scenario==='recovery'&&age<30)failure='R1';
 if(scenario==='degradation'&&age>=20&&age<65)failure='R1';
 for(const o of f.operations){o.technical=o.id===failure?'fault':o.id==='R1'&&((scenario==='gearbox-warning'&&age>=5)||(scenario==='degradation'&&age>=5&&age<20))?'warning':'healthy';o.ready=o.technical!=='fault'&&f.mode==='production';o.production=active.has(o.id)?'waiting':'gap';}
 if(previous.route!==order.route&&previous.operations.some(o=>o.units.length))throw Error('Сначала завершите движение по прежнему маршруту');
 const supplyMissing=scenario==='supply-shortage'&&age>=5&&age<90;
 // Work advances from the end, so a unit can move at most one operation per tick.
 for(let i=path.length-1;i>=0;i--){const op=path[i],state=f.operations.find(s=>s.id===op.id)!;const next=i<path.length-1?f.operations.find(s=>s.id===path[i+1].id)!:null;
   if(!state.ready){state.production='stopped';continue;}
   for(const unit of state.units) unit.remaining=Math.max(0,unit.remaining-1);
   const first=state.units[0];if(first&&first.remaining===0){if(!next||((next.ready||path[i+1].buffer)&&next.units.length<path[i+1].capacity)){state.units.shift();state.completed++;if(next)next.units.push({...first,remaining:path[i+1].cycle+path[i+1].transfer});else f.output++;state.production='running';}else state.production='blocked';}
   else state.production=state.units.length?'running':f.elapsed%6<2?'gap':'waiting';
 }
 const head=f.operations.find(o=>o.id===path[0].id)!;
 if(!supplyMissing&&f.time<Date.parse(order.endsAt)&&f.mode==='production'&&f.elapsed%6===0&&head.ready&&head.units.length<path[0].capacity&&f.issued<order.plan){head.units.push({id:`${order.batchId}-${f.nextUnit++}`,batchId:order.batchId,remaining:path[0].cycle+path[0].transfer});f.issued++;head.production='running';}
 const rough=f.operations.find(o=>o.id==='R6')!;
 const commonFailure=failure&&active.has(failure)&&!['packaging','small-finish'].includes(failure)?failure:null;
 const packagingBlocked=failure&&['packaging','small-finish'].includes(failure)&&rough.production==='blocked';
 const empty=f.operations.filter(o=>active.has(o.id)).every(o=>o.units.length===0);
 f.routeUnavailable=Boolean(commonFailure||packagingBlocked||(supplyMissing&&empty)||f.mode!=='production');
 f.causeEquipment=commonFailure??(packagingBlocked?failure:(supplyMissing&&empty?'prep':f.mode!=='production'?'shop':null));
 f.reason=commonFailure==='hydro'?'Неготовность гидросбива':commonFailure?'Неисправность привода':packagingBlocked?'Блокировка последующим участком':supplyMissing&&empty?'Ожидание заготовок':f.mode==='changeover'?'Переналадка':f.mode==='maintenance'?'Плановое обслуживание':f.mode==='off'?'Причина уточняется':null;
 // Readiness may recover before the first completed transfer through the failed operation.
 if(!f.routeUnavailable&&previous.routeUnavailable&&previous.causeEquipment&&['R1','hydro','R2','R3','R4','R5','R6'].includes(previous.causeEquipment)){const op=f.operations.find(o=>o.id===previous.causeEquipment)!;const old=previous.operations.find(o=>o.id===previous.causeEquipment)!;if(op.completed===old.completed&&op.units.length>0){f.routeUnavailable=true;f.causeEquipment=previous.causeEquipment;f.reason=previous.reason;}}
 const r=random(previous.rng);f.rng=Math.floor(r()*4294967295);return f;
}
export function measurementsFor(f:Frame,source:'production'|'roughing-diagnostics'):Measurement[]{
 const rnd=random(f.rng);if(source==='roughing-diagnostics'&&!f.diagnosticsAvailable)return [];
 return (source==='roughing-diagnostics'?diagnosticPoints:points.filter(p=>p.sourceId==='production')).map(p=>{
 const op=f.operations.find(o=>o.id===p.equipmentId.split('-')[0]);const running=op?.production==='running';let value=0;
 switch(p.metric){case 'ready':case 'runPermit':case 'pumpReady':value=+(op?.ready??false);break;case 'occupied':value=op?.units.length??0;break;case 'transfers':value=op?.completed??0;break;case 'speed':value=running?2.8+f.route.length/10:0;break;case 'driveCurrent':value=running?180+rnd()*12:op?.technical==='fault'?0:15;break;case 'faultCode':case 'alarm':value=op?.technical==='fault'?101:0;break;case 'pressure':value=op?.ready?185+rnd()*3:0;break;case 'valveOpen':value=+(running??false);break;case 'activeProfile':value=f.route==='medium'?60:24;break;case 'setup':value=+(f.mode==='changeover');break;case 'cycleComplete':case 'tieComplete':value=+(running??false);break;case 'mass':value=op?.units.length?1850+rnd()*4:0;break;case 'measurementQuality':value=1;break;case 'setpoint':value=1120;break;case 'bearingTemperature':value=52+rnd()*4+(op?.technical==='warning'?24:op?.technical==='fault'?37:0);break;case 'vibrationVelocityRms':value=1.6+rnd()*.4+(op?.technical==='warning'?3.2:op?.technical==='fault'?6:0);break;default:value=p.metric.startsWith('zoneTemperature')?1110+rnd()*16:0;
 } return {pointId:p.id,metric:p.metric,value:+value.toFixed(3),unit:p.unit,quality:'good' as const}; });
}
/** Server-side interpretation of observed operation snapshots; the sender's downtime fields are ignored. */
export function evaluateFrame(observed:Frame,previous:Frame|undefined,order:Order,windows:CalendarWindow[]):Frame {
 const f=structuredClone(observed);const path=routeOperations(order);const active=new Set(path.map(o=>o.id));
 const calendarMode=windows.filter(w=>f.time>=w.start&&f.time<w.end).at(-1)?.mode;
 f.mode=calendarMode??(f.time<Date.parse(order.startsAt)||(f.time>=Date.parse(order.endsAt)&&!f.operations.some(o=>o.units.length))?'off':f.mode==='changeover'?'changeover':'production');
 const failed=f.operations.filter(o=>active.has(o.id)&&o.technical==='fault');const primary=failed.find(o=>!['packaging','small-finish'].includes(o.id));const packaging=failed.find(o=>['packaging','small-finish'].includes(o.id));const blocked=packaging&&f.operations.find(o=>o.id==='R6')?.production==='blocked';const empty=path.every(o=>!f.operations.find(x=>x.id===o.id)?.units.length);
 const supplyWaiting=empty&&f.issued<order.plan&&f.elapsed>settings.expectedGapMs/1000&&f.operations.find(o=>o.id==='prep')?.production==='waiting';
 f.routeUnavailable=Boolean(primary||blocked||supplyWaiting||f.mode!=='production');f.causeEquipment=primary?.id??(blocked?packaging!.id:supplyWaiting?'prep':f.mode!=='production'?'shop':null);
 f.reason=primary?.id==='hydro'?'Неготовность гидросбива':primary?.id==='furnace'?'Неготовность нагрева':primary?'Неисправность привода':blocked?'Блокировка последующим участком':supplyWaiting?'Ожидание заготовок':f.mode==='changeover'?'Переналадка':f.mode==='maintenance'?'Плановое обслуживание':f.mode==='off'?'Причина уточняется':null;
 if(!f.routeUnavailable&&previous?.routeUnavailable&&previous.causeEquipment&&['R1','hydro','R2','R3','R4','R5','R6'].includes(previous.causeEquipment)){const op=f.operations.find(o=>o.id===previous.causeEquipment)!;const old=previous.operations.find(o=>o.id===previous.causeEquipment)!;if(op.completed===old.completed&&op.units.length>0){f.routeUnavailable=true;f.causeEquipment=previous.causeEquipment;f.reason=previous.reason;}}
 return f;
}
