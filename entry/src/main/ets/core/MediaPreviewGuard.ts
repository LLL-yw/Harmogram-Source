import type {MessageSummary,MediaSummary} from './Models';
function identity(message:MessageSummary):string|undefined{
 const media=message.media;if(!media||message.persistentMediaBlocked||message.state!=='sent'||!Number.isSafeInteger(message.chatId)||message.chatId===0||!Number.isSafeInteger(message.id)||message.id<=0||!Number.isInteger(media.file.id)||media.file.id<=0||media.file.id>2147483647||media.sourceChatId!==message.chatId||media.sourceMessageId!==message.id||!['photo','video','animation'].includes(media.kind)||message.contentType!==({photo:'messagePhoto',video:'messageVideo',animation:'messageAnimation'}[media.kind])||media.kind==='animation'&&!['image/gif','video/mp4'].includes(media.mimeType||''))return undefined;
 return JSON.stringify([message.chatId,message.id,message.canSave,media.canSave,media.kind,media.file.id,media.file.path,media.thumbnail?.id,media.width,media.height,media.duration,media.fileName,media.caption,media.spoiler,media.mimeType,media.sourceChatId,media.sourceMessageId]);
}
function local(media:MediaSummary):boolean{return media.file.completed&&media.file.path.startsWith('/')&&!media.file.path.includes('\0');}
export class MediaPreviewGuard {
 private anchor='';private id=0;private chatId=0;
 open(original:MessageSummary,selected?:MediaSummary):void{const message=selected?{...original,media:selected}:original;const key=identity(message);if(!key||!message.media||!local(message.media))throw new Error('原消息或本地媒体无法确认');this.anchor=key;this.id=message.id;this.chatId=message.chatId;}
 resolve(items:MessageSummary[]):MediaSummary|undefined{
  if(!this.anchor)return undefined;const matches=items.filter(message=>message.id===this.id&&message.chatId===this.chatId);if(matches.length!==1)return undefined;
  const message=matches[0],media=message.media;if(!media||!local(media)||identity(message)!==this.anchor)return undefined;
  return {...media,file:{...media.file},thumbnail:media.thumbnail?{...media.thumbnail}:undefined,waveform:media.waveform?.slice()};
 }
 clear():void{this.anchor='';this.id=0;this.chatId=0;}
}
