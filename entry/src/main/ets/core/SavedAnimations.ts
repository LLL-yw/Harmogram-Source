import {asObject} from './Models';
import type {MediaSummary,TdObject} from './Models';
import {TdClient} from './TdClient';
import {decodeAnimationMedia} from './Models';
import {animationPlayback} from './AnimationMedia';
export interface SavedAnimationRow {scope:number;fileId:number;name:string;format:string;width:number;height:number;duration:number;}
export interface SavedAnimationSnapshot {scope:number;active:boolean;loading:boolean;received:boolean;rows:SavedAnimationRow[];selected:number;error:string;}
export function emptySavedAnimations(scope:number=0):SavedAnimationSnapshot{return {scope,active:false,loading:false,received:false,rows:[],selected:0,error:''};}
export function decodeSavedAnimations(raw:TdObject):MediaSummary[]{
 if(raw['@type']!=='animations'||!Array.isArray(raw.animations)||raw.animations.length>500)throw new Error('完整动图列表无法确认');
 const seen=new Set<number>();return raw.animations.map(value=>{const media=decodeAnimationMedia({'@type':'messageAnimation',animation:value,caption:{'@type':'formattedText',text:'',entities:[]},is_secret:false,has_spoiler:false});if(!media||seen.has(media.file.id))throw new Error('动图条目无法确认');seen.add(media.file.id);return {...media,canSave:false,sourceChatId:0,sourceMessageId:0};});
}
export function filterSavedAnimations(rows:SavedAnimationRow[],query:string):SavedAnimationRow[]{if(typeof query!=='string'||query.length>80)return [];const needle=query.trim().toLocaleLowerCase();return rows.filter(row=>!needle||row.name.toLocaleLowerCase().includes(needle)||row.format.toLocaleLowerCase().includes(needle)).map(row=>({...row}));}
// Local transfer/path/size changes are not catalog identity changes. No export
// permission is granted for these account-owned resources without a message.
export function savedAnimationFingerprint(items:MediaSummary[]):string{return JSON.stringify(items.map(media=>[media.file.id,media.thumbnail?.id,media.width,media.height,media.duration,media.fileName,media.mimeType,media.spoiler]));}
function copyMedia(media:MediaSummary):MediaSummary{return {...media,file:{...media.file},thumbnail:media.thumbnail?{...media.thumbnail}:undefined};}
// Account-owned catalog: protected previews only, no message export permission.
export class SavedAnimations {
 private state=emptySavedAnimations();private owner=0;private catalog:MediaSummary[]=[];private revision=0;private stopped=false;private mode:boolean;private listeners=new Set<()=>void>();private unsubscribe:()=>void;
 private client:TdClient;private allowed:()=>boolean;
 constructor(client:TdClient,allowed:()=>boolean){this.client=client;this.allowed=allowed;this.mode=client.synthetic;this.unsubscribe=client.subscribe(update=>{if(update['@type']==='updateAuthorizationState'&&asObject(update.authorization_state)['@type']!=='authorizationStateReady'){this.suspend();return;}if(this.state.active&&update['@type']==='updateSavedAnimations'){++this.revision;this.catalog=[];this.state={...this.state,received:false,rows:[],selected:0,error:this.state.loading?'':'保存的动图已变化，请刷新'};this.changed();}});}
 subscribe(fn:()=>void):()=>void{this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 snapshot():SavedAnimationSnapshot{return {...this.state,rows:this.state.rows.map(row=>({...row}))};}
 private changed():void{if(!this.stopped)this.listeners.forEach(fn=>fn());}
 private owns(scope:number):boolean{return !this.stopped&&this.state.active&&this.state.scope===scope;}
 private guard(scope:number):void{if(this.owns(scope)&&(!this.allowed()||this.mode!==this.client.synthetic))this.close(scope);if(!this.owns(scope))throw new Error('动图目录或授权已变化');}
 private async account(scope:number):Promise<void>{this.guard(scope);const raw=await this.client.request('getMe');this.guard(scope);if(raw['@type']!=='user'||typeof raw.id!=='number'||!Number.isSafeInteger(raw.id)||raw.id<=0||this.owner&&this.owner!==raw.id){this.close(scope);throw new Error('账号来源无法确认');}this.owner=raw.id;}
 private async read(scope:number):Promise<MediaSummary[]>{await this.account(scope);const revision=this.revision,raw=await this.client.request('getSavedAnimations');this.guard(scope);const media=decodeSavedAnimations(raw);await this.account(scope);this.guard(scope);if(revision!==this.revision)throw new Error('读取期间目录变化');return media;}
 async open():Promise<void>{
  if(this.stopped||!this.allowed()||this.mode!==this.client.synthetic)throw new Error('当前不能读取动图目录');const scope=this.state.scope+1;this.owner=0;this.catalog=[];this.state={...emptySavedAnimations(scope),active:true,loading:true};this.changed();
  try{const media=await this.read(scope);this.guard(scope);this.catalog=media;this.state={...this.state,received:true,rows:media.map(item=>({scope,fileId:item.file.id,name:item.fileName,format:animationPlayback(item)==='mp4'?'MP4动图':'GIF文件',width:item.width,height:item.height,duration:item.duration})),error:''};}
  catch(_){if(this.owns(scope)){this.catalog=[];this.state={...emptySavedAnimations(scope),active:true,error:'账号或完整动图列表无法核对，请刷新'};}}
  finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
 }
 async select(scope:number,fileId:number):Promise<MediaSummary>{
  this.guard(scope);if(this.state.loading||!this.state.received||!Number.isInteger(fileId)||!this.catalog.some(media=>media.file.id===fileId))throw new Error('动图条目已失效');const original=savedAnimationFingerprint(this.catalog),revision=this.revision;this.state.loading=true;this.state.selected=0;this.changed();
  try{const current=await this.read(scope);this.guard(scope);if(revision!==this.revision||savedAnimationFingerprint(current)!==original)throw new Error('完整来源已变化');const selected=current.find(media=>media.file.id===fileId);if(!selected)throw new Error('动图已不在目录');this.catalog=current;this.state.selected=fileId;return copyMedia(selected);}
  catch(_){if(this.owns(scope)){this.catalog=[];this.state={...emptySavedAnimations(scope),active:true,error:'动图、账号或完整来源已经变化，请刷新'};}throw new Error('动图来源无法确认，请刷新后重新选择');}
  finally{if(this.owns(scope)){this.state.loading=false;this.changed();}}
 }
 selectionSource(scope:number,fileId:number):{owner:number;fingerprint:string}{this.guard(scope);if(this.state.loading||!this.state.received||this.state.selected!==fileId)throw new Error('选择来源已变化');return {owner:this.owner,fingerprint:savedAnimationFingerprint(this.catalog)};}
 removalSource(scope:number,fileId:number):{owner:number;fingerprint:string}{return this.selectionSource(scope,fileId);}
 close(scope:number):void{if(scope===this.state.scope){this.state=emptySavedAnimations(scope+1);this.owner=0;this.catalog=[];this.changed();}}
 suspend():void{this.close(this.state.scope);}
 stop():void{if(!this.stopped){this.suspend();this.stopped=true;this.unsubscribe();this.listeners.clear();}}
}
