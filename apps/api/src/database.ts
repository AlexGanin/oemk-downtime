import 'dotenv/config';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync,readFileSync,readdirSync } from 'node:fs';
import { dirname,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes,scryptSync } from 'node:crypto';
import { equipment,points,orders,calendar,historyMeasurements } from '../../../packages/fixtures/src/index.ts';
import { settings } from '../../../packages/config/src/index.ts';
import { initialFrame,shiftsBetween } from '../../../packages/domain/src/index.ts';
export class Database {
 readonly db:DatabaseSync;
 constructor(path=process.env.DATABASE_PATH??'./data/oemk.sqlite'){if(path!==':memory:')mkdirSync(dirname(resolve(path)),{recursive:true});this.db=new DatabaseSync(path);this.db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');}
 migrate(){this.db.exec('CREATE TABLE IF NOT EXISTS migrations (id INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)');const dir=fileURLToPath(new URL('../migrations/',import.meta.url));for(const file of readdirSync(dir).filter(f=>/^\d+.*\.sql$/.test(f)).sort()){const id=Number(file.split('_')[0]);if(this.db.prepare('SELECT id FROM migrations WHERE id=?').get(id))continue;this.transaction(()=>{this.db.exec(readFileSync(resolve(dir,file),'utf8'));this.db.prepare('INSERT INTO migrations VALUES(?,?)').run(id,new Date().toISOString());});}}
 transaction<T>(fn:()=>T):T{this.db.exec('BEGIN IMMEDIATE');try{const value=fn();this.db.exec('COMMIT');return value;}catch(e){this.db.exec('ROLLBACK');throw e;}}
 seed(){if(this.db.prepare('SELECT id FROM simulation').get())return;this.transaction(()=>{
 const eq=this.db.prepare('INSERT OR IGNORE INTO equipment VALUES(?,?,?)');for(const e of equipment)eq.run(e.id,e.parentId,JSON.stringify(e));const pt=this.db.prepare('INSERT OR IGNORE INTO points VALUES(?,?,?)');for(const p of points)pt.run(p.id,p.equipmentId,JSON.stringify(p));
 const user=this.db.prepare('INSERT OR IGNORE INTO users VALUES(?,?,?,?,?)');for(const [id,name,role]of [['dispatcher','Анна Смирнова','dispatcher'],['engineer','Илья Волков','engineer'],['supervisor','Сергей Морозов','supervisor']]){const salt=randomBytes(16).toString('hex');user.run(id,name,role,scryptSync('demo350',salt,64).toString('hex'),salt);}
 const order=this.db.prepare('INSERT INTO production_orders VALUES(?,?,?,?)');for(const o of orders)order.run(o.id,Date.parse(o.startsAt),Date.parse(o.endsAt),JSON.stringify(o));const cal=this.db.prepare('INSERT INTO calendar VALUES(?,?,?,?)');for(const w of calendar)cal.run(w.id,w.start,w.end,JSON.stringify(w));
 const shift=this.db.prepare('INSERT INTO shifts VALUES(?,?,?,?)');for(const s of shiftsBetween(settings.baseTime,settings.baseTime+86400000))shift.run(new Date(s.start).toISOString(),s.start,s.end,JSON.stringify(s));
 this.db.prepare('INSERT INTO simulation VALUES(1,?)').run(JSON.stringify({sessionId:'demo-001',running:process.env.SIMULATOR_AUTOSTART!=='false',scenario:'normal',speed:1,seed:Number(process.env.SIMULATOR_SEED??350),scenarioStart:settings.baseTime,sequence:0,frame:initialFrame(Number(process.env.SIMULATOR_SEED??350),orders[0])}));
 // Two minutes of diagnostics only: 22,320 values. Detailed long history is opt-in.
 const insert=this.db.prepare('INSERT OR IGNORE INTO telemetry(session_id,source_id,sequence,point_id,metric,value,unit,quality,measured_at,received_at,speed) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
 for(let s=0;s<settings.historyDefaultSeconds;s++){const at=new Date(settings.baseTime-(settings.historyDefaultSeconds-s)*1000).toISOString();for(const m of historyMeasurements(s))insert.run('demo-001','roughing-diagnostics',s,m.pointId,m.metric,m.value,m.unit,m.quality,at,at,3.4);}
 });}
 bodies<T>(table:string,where='',args:(string|number|null)[]=[]):T[]{if(!['equipment','points','production_orders','calendar','incidents','frames','shifts'].includes(table))throw Error('Invalid table');return (this.db.prepare(`SELECT body FROM ${table} ${where}`).all(...args) as {body:string}[]).map(r=>JSON.parse(r.body));}
 close(){this.db.close();}
}
