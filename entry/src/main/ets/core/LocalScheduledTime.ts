export interface LocalScheduledTime {year:number;month:number;day:number;hour:number;minute:number;}
export function localScheduledText(parts:LocalScheduledTime):string{const pad=(value:number):string=>String(value).padStart(2,'0');return `${parts.year}-${pad(parts.month)}-${pad(parts.day)} ${pad(parts.hour)}:${pad(parts.minute)}`;}
export function localScheduledParts(timestamp:number):LocalScheduledTime{
  if(!Number.isInteger(timestamp)||timestamp<=1073741824||timestamp>2147483647)throw new Error('日期超出可核对范围');
  const date=new Date(timestamp*1000);return {year:date.getFullYear(),month:date.getMonth()+1,day:date.getDate(),hour:date.getHours(),minute:date.getMinutes()};
}
function matches(date:Date,parts:LocalScheduledTime):boolean{return date.getFullYear()===parts.year&&date.getMonth()+1===parts.month&&date.getDate()===parts.day&&date.getHours()===parts.hour&&date.getMinutes()===parts.minute&&date.getSeconds()===0;}
// Resolve local civil time exactly, refusing normalized invalid dates, DST gaps and overlaps.
// Nearby observed offsets also cover half-hour transitions; never assume a fixed 24-hour local day.
export function localScheduledTimestamp(parts:LocalScheduledTime):number{
  if(!parts||Object.keys(parts).some(key=>!['year','month','day','hour','minute'].includes(key))||![parts.year,parts.month,parts.day,parts.hour,parts.minute].every(Number.isInteger)||parts.year<2004||parts.year>2038||parts.month<1||parts.month>12||parts.day<1||parts.day>31||parts.hour<0||parts.hour>23||parts.minute<0||parts.minute>59)throw new Error('请选择有效的本地日期与时间');
  const date=new Date(parts.year,parts.month-1,parts.day,parts.hour,parts.minute,0,0),milliseconds=date.getTime();
  if(!matches(date,parts))throw new Error('此日期无效，或本地时间因夏令时不存在');
  const offsets:number[]=[];
  for(let delta=-48*60;delta<=48*60;delta+=30){const offset=new Date(milliseconds+delta*60000).getTimezoneOffset();if(!Number.isInteger(offset)||Math.abs(offset)>840)throw new Error('本地时区无法确认');if(!offsets.includes(offset))offsets.push(offset);}
  const utc=Date.UTC(parts.year,parts.month-1,parts.day,parts.hour,parts.minute),candidates=offsets.map(offset=>utc+offset*60000).filter(value=>matches(new Date(value),parts));
  if(candidates.length!==1||candidates[0]!==milliseconds)throw new Error('此本地时间因夏令时重复，请选择其他时间');
  const timestamp=milliseconds/1000;if(!Number.isInteger(timestamp)||timestamp<=1073741824||timestamp>2147483647)throw new Error('日期超出可核对范围');return timestamp;
}
