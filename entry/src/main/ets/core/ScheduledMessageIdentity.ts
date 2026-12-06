import {asObject} from './Models';
export interface ScheduledServerIdentity {serverId:number;sendDate:number;}
// Pinned TDLib MessageId.cpp/h: 30 date bits, 18 server-ID bits, scheduled/server low bits 100.
// Arithmetic stays below 2^51. JavaScript bitwise operators would incorrectly truncate to 32 bits.
export function scheduledServerIdentity(id:unknown):ScheduledServerIdentity|undefined {
  if(typeof id!=='number'||!Number.isSafeInteger(id)||id<=0||id>2251799813685248||id%8!==4)return undefined;
  const serverId=Math.floor(id/8)%262144,sendDate=Math.floor(id/2097152)+1073741824;
  return serverId>0&&sendDate>1073741824&&sendDate<=2147483647?{serverId,sendDate}:undefined;
}
export function scheduledMessageId(serverId:number,sendDate:number):number {
  if(!Number.isInteger(serverId)||serverId<=0||serverId>=262144||!Number.isInteger(sendDate)||sendDate<=1073741824||sendDate>2147483647)throw new Error('定时消息的确切身份无法确认');
  const id=(sendDate-1073741824)*2097152+serverId*8+4;
  if(!Number.isSafeInteger(id)||!scheduledServerIdentity(id))throw new Error('定时消息标识超出可核对范围');
  return id;
}
export function schedulingClock(value:unknown):number {
  const option=asObject(value),raw=option.value;
  if(option['@type']!=='optionValueInteger'||typeof raw!=='string'||!/^[1-9]\d{0,9}$/.test(raw)||Number(raw)>2147483647)throw new Error('TDLib 当前时间无法确认');
  return Number(raw);
}
export function requireFutureSchedule(date:number,clock:number):void {
  if(!Number.isInteger(date)||date<=1073741824||date>2147483647||!Number.isInteger(clock)||clock<=0||date<=clock+180||date>clock+2592000)throw new Error('新时间须在 TDLib 当前时间的3分钟之后、30天以内');
}
