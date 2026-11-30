import { Database } from './database.ts';
const db=new Database();db.migrate();if(process.argv[2]==='seed')db.seed();console.log(process.argv[2]==='seed'?'Начальное наполнение готово (идемпотентно)':'Миграция 001 применена');db.close();
