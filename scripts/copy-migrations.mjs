import { cpSync } from 'node:fs';
cpSync('apps/api/migrations','dist/apps/api/migrations',{recursive:true});
