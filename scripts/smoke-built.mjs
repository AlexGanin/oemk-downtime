import { spawn } from 'node:child_process';
import { mkdtempSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
const dir=mkdtempSync(join(tmpdir(),'oemk-built-'));const server=spawn(process.execPath,['dist/apps/api/src/main.js'],{env:{...process.env,API_PORT:'3108',DATABASE_PATH:join(dir,'built.sqlite'),SIMULATOR_AUTOSTART:'false'},stdio:['ignore','pipe','pipe']});let logs='';server.stdout.on('data',x=>logs+=x);server.stderr.on('data',x=>logs+=x);
try{let ready=false;for(let n=0;n<100;n++){try{const r=await fetch('http://127.0.0.1:3108/api/health');if(r.ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert(ready,logs);const r=await fetch('http://127.0.0.1:3108/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:'dispatcher',password:'demo350'})});assert.equal(r.status,201);const {token}=await r.json();const s=await fetch('http://127.0.0.1:3108/api/snapshot',{headers:{Authorization:`Bearer ${token}`}}).then(r=>r.json());assert.equal(s.points.filter(p=>p.sourceId==='roughing-diagnostics').length,186);console.log('Собранный NestJS: миграции, seed, вход и snapshot — OK');}finally{server.kill('SIGTERM');await new Promise(r=>setTimeout(r,300));rmSync(dir,{recursive:true,force:true});}
