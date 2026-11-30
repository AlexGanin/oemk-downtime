import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);const tsx=require.resolve('tsx/cli');
const processes=[spawn(process.execPath,[tsx,'watch','apps/api/src/main.ts'],{stdio:'inherit'}),spawn('pnpm',['--filter','@oemk/web','dev'],{stdio:'inherit'}),spawn(process.execPath,[tsx,'apps/simulator/src/main.ts'],{stdio:'inherit'})];
let exiting=false;function stop(){if(exiting)return;exiting=true;for(const child of processes)child.kill('SIGTERM');setTimeout(()=>process.exit(),1000).unref();}process.on('SIGINT',stop);process.on('SIGTERM',stop);for(const child of processes)child.on('exit',code=>{if(!exiting&&code){console.error(`Процесс завершился с кодом ${code}`);stop();}});
