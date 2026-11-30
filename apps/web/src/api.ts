export let token=localStorage.getItem('oemk-token')??'';
export function setToken(value:string){token=value;if(value)localStorage.setItem('oemk-token',value);else localStorage.removeItem('oemk-token');}
export async function api<T=any>(path:string,options:RequestInit={}):Promise<T>{const response=await fetch(`/api${path}`,{...options,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{...{}}),...options.headers}});const body=await response.json();if(!response.ok){const message=typeof body.message==='string'?body.message:JSON.stringify(body.message??body);throw Error(message);}return body;}
export const post=<T=any>(path:string,body:unknown)=>api<T>(path,{method:'POST',body:JSON.stringify(body)});
export const time=(at:number|string|undefined|null,seconds=false)=>at==null?'—':new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit',...(seconds?{second:'2-digit'}:{})}).format(new Date(at));
export const date=(at:number|string)=>new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'long'}).format(new Date(at));
export const span=(ms:number)=>{const s=Math.floor(Math.max(0,ms)/1000);return s>=3600?`${Math.floor(s/3600)} ч ${Math.floor(s%3600/60)} мин`:s>=60?`${Math.floor(s/60)} мин ${s%60} с`:`${s} с`;};
