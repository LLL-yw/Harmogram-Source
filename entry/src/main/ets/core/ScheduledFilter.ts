import type {ScheduledRow} from './ScheduledMessages';
export type ScheduledFilterKind='all'|'atDate'|'whenOnline'|'videoProcessing'|'unknown';
export interface ScheduledFilterChoice {kind:ScheduledFilterKind;label:string;}
export function scheduledFilterChoices():ScheduledFilterChoice[]{return [{kind:'all',label:'全部'},{kind:'atDate',label:'按日期'},{kind:'whenOnline',label:'上线时'},{kind:'videoProcessing',label:'视频处理'},{kind:'unknown',label:'未知状态'}];}
export function scheduledRowFilterKind(row:ScheduledRow):ScheduledFilterKind{return row.schedule.known===true&&['atDate','whenOnline','videoProcessing'].includes(row.schedule.kind)?row.schedule.kind as ScheduledFilterKind:'unknown';}
// Local preview only. This does not classify permissions, change source scopes, sort or request data.
export function filterScheduledRows(rows:ScheduledRow[],query:string,kind:ScheduledFilterKind):ScheduledRow[]{
  if(!scheduledFilterChoices().some(item=>item.kind===kind)||typeof query!=='string')return [];
  const needle=query.trim().toLocaleLowerCase();
  return rows.filter(row=>(kind==='all'||scheduledRowFilterKind(row)===kind)&&(!needle||row.text.toLocaleLowerCase().includes(needle)||row.kind.toLocaleLowerCase().includes(needle)));
}
