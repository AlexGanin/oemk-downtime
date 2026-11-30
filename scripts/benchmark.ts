import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { HistoryAccumulator } from '../packages/domain/src/index.ts';
import { diagnosticPoints,historyMeasurements } from '../packages/fixtures/src/index.ts';
import type { HistoryRow } from '../packages/contracts/src/index.ts';
const seconds=3600;const begin=performance.now();const accumulator=new HistoryAccumulator(diagnosticPoints,{from:0,to:seconds*1000,bucketMs:15000});let chunk:HistoryRow[]=[];let id=1;
for(let s=0;s<seconds;s++){const at=new Date(s*1000).toISOString();for(const m of historyMeasurements(s)){chunk.push({...m,id:id++,sequence:s,sessionId:'benchmark',sourceId:'roughing-diagnostics',measuredAt:at,receivedAt:at});}if(chunk.length>=5000){accumulator.add(chunk);chunk=[];}}
if(chunk.length)accumulator.add(chunk);const loaded=performance.now();const result=accumulator.finish();const measured={runtime:process.version,platform:process.platform,arch:process.arch,values:seconds*186,series:result.series.length,generateAndLoadMs:+(loaded-begin).toFixed(1),aggregateMs:+result.elapsedMs.toFixed(1),totalMs:+(performance.now()-begin).toFixed(1),peakRows:result.maxMemoryRows,heapMB:+(process.memoryUsage().heapUsed/1024/1024).toFixed(1),browser:'Не измерен: browser access host недоступен',uiResponsiveness:'Не измерена в браузере; вычисления вынесены в отдельный Web Worker',checkedAt:new Date().toISOString()};writeFileSync('docs/benchmark-result.json',JSON.stringify(measured,null,2));console.log(JSON.stringify(measured,null,2));
