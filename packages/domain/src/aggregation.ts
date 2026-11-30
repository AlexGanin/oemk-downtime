import type { HistoryRow, Point } from '../../contracts/src/index.ts';
import { settings } from '../../config/src/index.ts';
export interface Bucket {time:number;min:number;max:number;value:number;good:number;bad:number;exceedMs:number;durationMs:number;missing:number}
export interface AggregatedSeries {pointId:string;unit:string;kind:Point['kind'];buckets:Bucket[];max:number|null;good:number;bad:number;exceedMs:number;increment:number;transitions:number;stateDurations:Record<string,number>;missing:number}
export interface AggregationResult {series:AggregatedSeries[];rows:number;duplicates:number;elapsedMs:number;maxMemoryRows:number}
export interface AggregateOptions {bucketMs:number;from:number;to:number;speedMin?:number;speedMax?:number}
export class HistoryAccumulator {
 private rows=new Map<string,HistoryRow>(); duplicates=0;peak=0;
 constructor(private points:Point[],private options:AggregateOptions,private limit:number=settings.workerMaxRows){}
 add(chunk:HistoryRow[]){for(const row of chunk){const t=Date.parse(row.measuredAt);if(t<this.options.from||t>=this.options.to)continue;const key=`${row.pointId}:${t}`;const existing=this.rows.get(key);if(existing){this.duplicates++;if(existing.id>row.id)continue;}else if(this.rows.size>=this.limit)throw Error(`Превышен лимит ${this.limit.toLocaleString('ru')} значений. Сократите период или список точек.`);this.rows.set(key,row);}this.peak=Math.max(this.peak,this.rows.size);}
 finish():AggregationResult {const began=performance.now();const grouped=new Map<string,HistoryRow[]>();for(const row of this.rows.values()){let list=grouped.get(row.pointId);if(!list)grouped.set(row.pointId,list=[]);list.push(row);}const series:AggregatedSeries[]=[];
 for(const [pointId,rows] of grouped){const p=this.points.find(p=>p.id===pointId);if(!p)continue;rows.sort((a,b)=>Date.parse(a.measuredAt)-Date.parse(b.measuredAt));const buckets=new Map<number,Bucket>();let max:number|null=null,good=0,bad=0,exceedMs=0,increment=0,transitions=0;const stateDurations:Record<string,number>={};let previous:HistoryRow|undefined;
 for(let i=0;i<rows.length;i++){const row=rows[i],t=Date.parse(row.measuredAt),next=rows[i+1]?Date.parse(rows[i+1].measuredAt):Math.min(t+p.periodMs,this.options.to);const span=Math.min(Math.max(0,next-t),p.periodMs);const key=this.options.from+Math.floor((t-this.options.from)/this.options.bucketMs)*this.options.bucketMs;let b=buckets.get(key);if(!b)buckets.set(key,b={time:key,min:Infinity,max:-Infinity,value:0,good:0,bad:0,exceedMs:0,durationMs:0,missing:0});
 const speed=(row as HistoryRow & {speed?:number|null}).speed;const inRegime=p.kind!=='diagnostic'||(this.options.speedMin===undefined&&this.options.speedMax===undefined)||(speed!=null&&speed>=(this.options.speedMin??0)&&speed<=(this.options.speedMax??Infinity));
 if(row.quality!=='good'||!inRegime){b.bad++;bad++;previous=undefined;continue;}good++;b.good++;max=Math.max(max??-Infinity,row.value);b.min=Math.min(b.min,row.value);b.max=Math.max(b.max,row.value);b.durationMs+=span;
 if(p.kind==='counter'){const delta=previous?Math.max(0,row.value>=previous.value?row.value-previous.value:row.value):0;increment+=delta;b.value+=delta;}else if(p.kind==='state'){if(previous&&previous.value!==row.value)transitions++;stateDurations[row.value]=(stateDurations[row.value]??0)+span;b.value=row.value;}else b.value+=row.value;
 if(p.warning>0&&row.value>p.warning){exceedMs+=span;b.exceedMs+=span;}previous=row;
 }
 const out:Bucket[]=[];for(let t=this.options.from;t<this.options.to;t+=this.options.bucketMs){const b=buckets.get(t)??{time:t,min:NaN,max:NaN,value:NaN,good:0,bad:0,exceedMs:0,durationMs:0,missing:0};b.missing=Math.max(0,Math.ceil(Math.min(this.options.bucketMs,this.options.to-t)/p.periodMs)-b.good-b.bad);if((p.kind==='analog'||p.kind==='diagnostic')&&b.good)b.value/=b.good;if(!b.good){b.min=NaN;b.max=NaN;b.value=NaN;}out.push(b);}
 series.push({pointId,unit:p.unit,kind:p.kind,buckets:out,max,good,bad,exceedMs,increment,transitions,stateDurations,missing:out.reduce((n,b)=>n+b.missing,0)});
 }
 const result={series,rows:this.rows.size,duplicates:this.duplicates,elapsedMs:performance.now()-began,maxMemoryRows:this.peak};this.rows.clear();return result;}
 clear(){this.rows.clear();}
}
/** Envelope decimation retains chronological minima and maxima, never averages peaks away. */
export function peakEnvelope(values:{time:number;value:number}[],limit=400){if(values.length<=limit)return values;const out:typeof values=[];const size=Math.ceil(values.length/Math.max(1,Math.floor(limit/2)));for(let i=0;i<values.length;i+=size){const slice=values.slice(i,i+size);const valid=slice.filter(x=>Number.isFinite(x.value));if(!valid.length){out.push(slice[0]);continue;}const min=valid.reduce((a,b)=>a.value<b.value?a:b),max=valid.reduce((a,b)=>a.value>b.value?a:b);out.push(...(min.time===max.time?[min]:[min,max].sort((a,b)=>a.time-b.time)));}return out;}
export function aggregateHistory(rows:HistoryRow[],points:Point[],options:AggregateOptions){const a=new HistoryAccumulator(points,options);a.add(rows);return a.finish();}
