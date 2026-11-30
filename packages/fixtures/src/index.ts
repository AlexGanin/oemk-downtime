import type { Equipment, Point, Operation, Order, CalendarWindow } from '../../contracts/src/index.ts';
import { settings } from '../../config/src/index.ts';
export const operations: Operation[] = [
 ['prep','Подготовка и контроль','common',4,1,false],['furnace','Нагрев','common',8,2,true],['hydro','Гидросбив окалины','common',2,1,false],
 ...Array.from({length:6},(_,i)=>[`R${i+1}`,`Клеть № ${i+1}`,'common',2,1,false]),
 ['intermediate','Промежуточная группа','medium',3,1,false],['finishing','Чистовая группа','medium',3,1,false],['rkb','РКБ','medium',2,1,false],['cut','Резка','medium',2,1,false],['cooling','Охлаждение','medium',6,6,true],['packaging','Пакетировка','medium',5,4,true],['weigh','Взвешивание','medium',2,1,false],['warehouse','Передача на склад','medium',2,1,false],
 ['roller','Роликовая печь','small',4,1,false],['small-mills','Группы мелкосортных клетей','small',4,1,false],['calibration','Калибрование','small',3,1,false],['small-finish','Отделка и передача','small',5,3,true]
].map((a,i)=>({id:a[0] as string,name:a[1] as string,route:a[2] as Operation['route'],cycle:a[3] as number,capacity:a[4] as number,buffer:a[5] as boolean,transfer:1,order:i}));
export const equipment: Equipment[] = [
 {id:'shop',parentId:null,name:'СПЦ-2 · стан 350',level:'shop',route:'common',order:0},
 ...[{id:'common',name:'Общий участок'},{id:'medium',name:'Среднесортная линия'},{id:'small',name:'Мелкосортная линия'}].map((a,i)=>({...a,parentId:'shop',level:'area' as const,route:a.id as 'common'|'medium'|'small',order:i})),
 ...operations.map((o,i)=>({id:o.id,parentId:o.route,name:o.name,level:'aggregate' as const,route:o.route,order:i})),
 ...Array.from({length:6},(_,i)=>['motor','gearbox'].map((m,j)=>({id:`R${i+1}-${m}`,parentId:`R${i+1}`,name:m==='motor'?'Двигатель · опоры':'Редуктор · подшипниковые узлы',level:'mechanism' as const,route:'common' as const,order:j}))).flat(),
 {id:'finishing-shop',parentId:null,name:'Цех отделки проката',level:'shop',route:'recipient',order:30}
];
const counts=[40,34,32,30,26,24];
export const diagnosticPoints:Point[]=counts.flatMap((count,i)=>Array.from({length:count},(_,j)=>({id:`R${i+1}-${j<Math.ceil(count*.6)?'GEARBOX':'MOTOR'}-P${String(j+1).padStart(2,'0')}`,equipmentId:`R${i+1}-${j<Math.ceil(count*.6)?'gearbox':'motor'}`,sourceId:'roughing-diagnostics',metric:j%4===3?'bearingTemperature':'vibrationVelocityRms',kind:'diagnostic' as const,unit:j%4===3?'°C':'mm/s',periodMs:1000,staleMs:5000,warning:j%4===3?75:4.5,alarm:j%4===3?90:7.1,name:`Опора ${j+1} · ${j%4===3?'температура':'вибрация'}`})));
const signal=(id:string,equipmentId:string,metric:string,unit:string,kind:Point['kind']='analog',warning=0,alarm=0):Point=>({id,equipmentId,sourceId:'production',metric,unit,kind,periodMs:1000,staleMs:4000,warning,alarm,name:metric});
export const points:Point[]=[...diagnosticPoints,...operations.flatMap(o=>[
 signal(`${o.id}-ready`,o.id,'ready','', 'state'),signal(`${o.id}-occupied`,o.id,'occupied','ед.','state'),signal(`${o.id}-counter`,o.id,'transfers','ед.','counter'),
 ...(o.id.startsWith('R')?[signal(`${o.id}-speed`,o.id,'speed','m/s'),signal(`${o.id}-current`,o.id,'driveCurrent','A'),signal(`${o.id}-permit`,o.id,'runPermit','','state'),signal(`${o.id}-fault`,o.id,'faultCode','','state')]:[]),
 ...(o.id==='furnace'?[...Array.from({length:3},(_,i)=>signal(`furnace-zone${i+1}`,o.id,`zoneTemperature${i+1}`,'°C')),signal('furnace-setpoint',o.id,'setpoint','°C')]:[]),
 ...(o.id==='hydro'?[signal('hydro-pressure',o.id,'pressure','bar'),signal('hydro-pump',o.id,'pumpReady','','state'),signal('hydro-valve',o.id,'valveOpen','','state'),signal('hydro-alarm',o.id,'alarm','','state')]:[]),
 ...(o.id==='rkb'?[signal('rkb-speed',o.id,'speed','m/s'),signal('rkb-profile',o.id,'activeProfile','','state'),signal('rkb-setup',o.id,'setup','','state')]:[]),
 ...(o.id==='cut'?[signal('cut-cycle',o.id,'cycleComplete','','state')]:[]),
 ...(o.id==='packaging'?[signal('packaging-tie',o.id,'tieComplete','','state')]:[]),
 ...(o.id==='weigh'?[signal('weigh-mass',o.id,'mass','kg'),signal('weigh-quality',o.id,'measurementQuality','','state')]:[])
])];
export const orders:Order[]=[{id:'OP-350-1130',batchId:'B-241',source:'ЭСПЦ',section:'170 × 170 мм',profile:'Круг Ø 60 мм',route:'medium',useRkb:true,plan:240,actual:0,startsAt:new Date(settings.baseTime).toISOString(),endsAt:new Date(settings.baseTime+4*3600000).toISOString(),recipient:'Цех отделки проката'},{id:'OP-350-1131',batchId:'B-242',source:'СПЦ-1',section:'170 × 170 мм',profile:'Круг Ø 24 мм',route:'small',useRkb:false,plan:160,actual:0,startsAt:new Date(settings.baseTime+4*3600000).toISOString(),endsAt:new Date(settings.baseTime+8*3600000).toISOString(),recipient:'Склад'}];
export const calendar:CalendarWindow[]=[{id:'maintenance-demo',start:settings.baseTime+3*3600000,end:settings.baseTime+3*3600000+15*60000,mode:'maintenance',title:'Плановый осмотр общего участка'}];
export function random(seed:number){let s=seed>>>0;return()=>{s=(1664525*s+1013904223)>>>0;return s/4294967296;};}
export function historyMeasurements(second:number,seed=350):{pointId:string;metric:string;value:number;unit:string;quality:'good'|'bad'}[]{const r=random(seed+second*186);return diagnosticPoints.map((p,i)=>({pointId:p.id,metric:p.metric,unit:p.unit,value:+(p.unit==='°C'?52+r()*5+Math.max(0,Math.sin(second/30))*8:1.3+r()*.6+(i<24?Math.max(0,Math.sin(second/60))*5:0)).toFixed(3),quality:second%117===0&&i%17===0?'bad':'good'}));}
