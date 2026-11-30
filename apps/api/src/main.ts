import 'reflect-metadata';
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { Module,Global,Controller,Get,Post,Patch,Body,Param,Query,Req,Inject,UnauthorizedException,ForbiddenException,BadRequestException } from '@nestjs/common';
import { WebSocketGateway,WebSocketServer,SubscribeMessage,ConnectedSocket,MessageBody } from '@nestjs/websockets';
import type { Server,Socket } from 'socket.io';
import type { Request } from 'express';
import { z } from 'zod';
import { Store,type User } from './store.ts';
import { scenarioNames } from '../../../packages/contracts/src/index.ts';
import { settings } from '../../../packages/config/src/index.ts';
interface AuthRequest extends Request {user:User}
const requireRole=(req:AuthRequest,roles:User['role'][])=>{if(!req.user||!roles.includes(req.user.role))throw new ForbiddenException('Недостаточно прав для действия');};
@Global() @Module({providers:[Store],exports:[Store]})class CoreModule{}
@Controller('api')class AuthController{
 constructor(@Inject(Store)private store:Store){}
 @Get('health')health(){return {ok:true,storage:'SQLite',revision:this.store.revision};}
 @Post('auth/login')login(@Body() body:unknown){const p=z.object({id:z.enum(['dispatcher','engineer','supervisor']),password:z.string().max(100)}).safeParse(body);if(!p.success)throw new BadRequestException('Некорректные данные входа');const result=this.store.login(p.data.id,p.data.password);if(!result)throw new UnauthorizedException('Неверный логин или пароль');return result;}
 @Get('auth/me')me(@Req()req:AuthRequest){return req.user;}
 @Post('auth/logout')logout(@Req()req:AuthRequest){this.store.logout(req.headers.authorization?.slice(7)??'');return {ok:true};}
 @Get('snapshot')snapshot(){return this.store.snapshot();}
}
@Controller('api/equipment')class EquipmentController {constructor(@Inject(Store)private store:Store){}@Get()list(){return this.store.snapshot().equipment;}@Get('points')points(){return this.store.snapshot().points;}}
@Controller('api/telemetry')class TelemetryController {constructor(@Inject(Store)private store:Store){}@Post()ingest(@Body()body:unknown){return this.store.enqueue(body);}@Get('history')history(@Query()q:Record<string,string>){return this.store.history(q);}}
@Controller('api/diagnostics')class DiagnosticsController {constructor(@Inject(Store)private store:Store){}@Get('history')history(@Query()q:Record<string,string>){return this.store.history({...q,source:'roughing-diagnostics'});}}
@Controller('api/orders')class OrdersController {constructor(@Inject(Store)private store:Store){}@Get()list(){return this.store.orders;}@Post()save(@Body()body:unknown,@Req()req:AuthRequest){requireRole(req,['dispatcher']);return this.store.saveOrder(body,req.user);}}
@Controller('api/calendar')class CalendarController {constructor(@Inject(Store)private store:Store){}@Get()list(){return this.store.calendar;}@Post()save(@Body()body:unknown,@Req()req:AuthRequest){requireRole(req,['dispatcher']);return this.store.saveCalendar(body,req.user);}}
@Controller('api/incidents')class DowntimeController {constructor(@Inject(Store)private store:Store){}@Get()list(){return this.store.incidents;}@Get(':id/audit')audit(@Param('id')id:string){return this.store.getAudit(id);}@Patch(':id')update(@Param('id')id:string,@Body()body:unknown,@Req()req:AuthRequest){requireRole(req,['dispatcher','engineer']);return this.store.incidentUpdate(id,body,req.user);}}
@Controller('api/analytics')class AnalyticsController {constructor(@Inject(Store)private store:Store){}@Get()get(){return this.store.snapshot().analytics;}@Post('approve')approve(@Req()req:AuthRequest){requireRole(req,['supervisor']);if(this.store.control.running)throw new BadRequestException('Приостановите симуляцию перед утверждением отчёта');return this.store.approve(req.user);}}
@Controller('api/simulator')class SimulatorController {constructor(@Inject(Store)private store:Store){}@Get('state')state(){return {control:this.store.control,orders:this.store.orders,calendar:this.store.calendar};}@Get('scenarios')scenarios(){return scenarioNames;}@Post('control')control(@Body()body:unknown,@Req()req:AuthRequest){requireRole(req,['dispatcher']);return this.store.changeControl(body);}}
@WebSocketGateway({cors:{origin:process.env.WEB_ORIGIN??'http://localhost:5173'},maxHttpBufferSize:100000})
class RealtimeGateway {
 @WebSocketServer()server!:Server;
 private subscriptions=new Map<string,{objects:string[];events:string[]}>();private dirty=false;private timer:ReturnType<typeof setInterval>;
 constructor(@Inject(Store)private store:Store){store.events.on('update',()=>{this.dirty=true;});this.timer=setInterval(()=>{if(this.dirty&&this.server){this.dirty=false;const snapshot=this.store.snapshot();for(const socket of this.server.sockets.sockets.values()){if(!socket.data.user)continue;if(!this.store.authenticate(String(socket.handshake.auth.token??''))){socket.disconnect(true);continue;}const subscription=this.subscriptions.get(socket.id);if(subscription&&!subscription.events.includes('snapshot'))continue;if(socket.conn.transport.writable===false)continue;const filtered=subscription?.objects.length?{...snapshot,latest:snapshot.latest.filter(r=>subscription.objects.some(id=>r.pointId.startsWith(id)))}:snapshot;socket.volatile.emit('update',{sequence:snapshot.revision,snapshot:filtered});}}},250);this.timer.unref();}
 handleConnection(socket:Socket){const user=this.store.authenticate(String(socket.handshake.auth.token??''));if(!user){socket.emit('error',{message:'Требуется вход'});socket.disconnect();return;}socket.data.user=user;this.subscriptions.set(socket.id,{objects:[],events:['snapshot']});socket.emit('snapshot',{sequence:this.store.revision,snapshot:this.store.snapshot()});}
 handleDisconnect(socket:Socket){this.subscriptions.delete(socket.id);}
 @SubscribeMessage('subscribe')subscribe(@ConnectedSocket()socket:Socket,@MessageBody()body:unknown){if(!socket.data.user)return;const p=z.object({objects:z.array(z.string().max(100)).max(100).default([]),events:z.array(z.enum(['snapshot'])).default(['snapshot'])}).safeParse(body);if(p.success)this.subscriptions.set(socket.id,p.data);return {ok:p.success};}
 @SubscribeMessage('resync')resync(@ConnectedSocket()socket:Socket){if(socket.data.user)socket.emit('snapshot',{sequence:this.store.revision,snapshot:this.store.snapshot()});}
}
@Module({controllers:[EquipmentController]})class EquipmentModule{}
@Module({controllers:[TelemetryController]})class TelemetryModule{}
@Module({controllers:[DiagnosticsController]})class DiagnosticsModule{}
@Module({controllers:[OrdersController]})class ProductionOrdersModule{}
@Module({controllers:[CalendarController]})class CalendarModule{}
@Module({controllers:[DowntimeController]})class DowntimeModule{}
@Module({controllers:[AnalyticsController]})class AnalyticsModule{}
@Module({providers:[RealtimeGateway]})class RealtimeModule{}
@Module({controllers:[SimulatorController]})class SimulatorControlModule{}
@Module({imports:[CoreModule,EquipmentModule,TelemetryModule,DiagnosticsModule,ProductionOrdersModule,CalendarModule,DowntimeModule,AnalyticsModule,RealtimeModule,SimulatorControlModule],controllers:[AuthController]})class AppModule{}
export async function bootstrap(){const app=await NestFactory.create(AppModule,{bodyParser:true,logger:['error','warn','log']});app.enableCors({origin:process.env.WEB_ORIGIN??'http://localhost:5173'});const store=app.get(Store);
 app.use('/api',(req:AuthRequest,res:any,next:()=>void)=>{const route=req.path;const publicRoute=route==='/health'||(route==='/auth/login'&&req.method==='POST');if(publicRoute)return next();const machine=(route==='/telemetry'&&req.method==='POST')||route==='/simulator/state';if(machine){if(req.headers['x-simulator-key']!==(process.env.SIMULATOR_KEY??'local-demo-simulator'))return res.status(401).json({message:'Неверный ключ симулятора'});return next();}const token=req.headers.authorization?.startsWith('Bearer ')?req.headers.authorization.slice(7):'';const user=store.authenticate(token);if(!user)return res.status(401).json({message:'Требуется вход'});req.user=user;next();});
 app.enableShutdownHooks();await app.listen(Number(process.env.API_PORT??3001),'127.0.0.1');return app;}
if(!process.env.VITEST)bootstrap().catch(e=>{console.error(e);process.exitCode=1;});
