import {TdClient} from './TdClient';
import {asObject,decodeMessage} from './Models';
import type {TdObject,MediaSummary} from './Models';
import type {MusicTrack} from './MusicPlayer';
import {parseMessageDeepLink} from './MessageDeepLink';
export interface MediaTimeLink { url: string; seconds: number; isPublic: boolean; }
interface LinkSource { chatId: number; messageId: number; fileId: number; kind: string; }
const invalid='当前媒体无法生成进度链接，请刷新原消息或检查权限';
// Permission, source and the returned link are all rechecked before handing a
// URL to the caller. The caller must separately guard its current UI/playback.
export class MediaTimeLinks {
  private client: TdClient;
  private allowed: () => boolean;
  private epoch: number = 0;
  private stopped: boolean = false;
  constructor(client: TdClient, allowed: () => boolean) { this.client=client; this.allowed=allowed; }
  private guard(epoch: number, current: () => boolean): void { if(this.stopped||epoch!==this.epoch||!this.allowed()||!current())throw new Error(invalid); }
  private async source(value: LinkSource, seconds: number, epoch: number, current: () => boolean): Promise<MediaSummary> {
    this.guard(epoch,current);
    const [raw,properties,chat]=await Promise.all([
      this.client.request('getMessage',{chat_id:value.chatId,message_id:value.messageId}),
      this.client.request('getMessageProperties',{chat_id:value.chatId,message_id:value.messageId}),
      this.client.request('getChat',{chat_id:value.chatId})
    ]);this.guard(epoch,current);
    if(raw['@type']!=='message'||raw.chat_id!==value.chatId||raw.id!==value.messageId||chat['@type']!=='chat'||chat.id!==value.chatId||
      properties['@type']!=='messageProperties'||properties.can_get_media_timestamp_links!==true||properties.can_be_copied!==true||properties.can_be_saved!==true||
      chat.has_protected_content!==false||raw.can_be_saved!==true||properties.has_protected_content_by_current_user===true||properties.has_protected_content_by_other_user===true||
      asObject(chat.type)['@type']==='chatTypeSecret'||raw.topic_id!=null||raw.scheduling_state!=null)throw new Error(invalid);
    const message=decodeMessage(raw),media=message.media;
    if(message.state!=='sent'||!media||media.kind!==value.kind||media.file.id!==value.fileId||!Number.isInteger(media.duration)||seconds>=media.duration)throw new Error(invalid);
    return media;
  }
  async create(track: MusicTrack, seconds: number, current: () => boolean): Promise<MediaTimeLink> {
    const epoch=this.epoch;
    try {
      this.guard(epoch,current);
      if(track.sourceCanSave!==true||typeof track.id!=='string'||!/^[1-9]\d{0,9}$/.test(track.id)||Number(track.id)>2147483647||
        !Number.isSafeInteger(track.sourceChatId)||!track.sourceChatId||!Number.isSafeInteger(track.sourceMessageId)||(track.sourceMessageId||0)<=0||
        !Number.isSafeInteger(seconds)||seconds<1||seconds>10000000||track.kind!==undefined&&!['audio','voice'].includes(track.kind))throw new Error(invalid);
      const value:LinkSource={chatId:track.sourceChatId,messageId:track.sourceMessageId as number,fileId:Number(track.id),kind:track.kind==='voice'?'voice':'audio'};
      const first=await this.source(value,seconds,epoch,current);
      const result=await this.client.request('getMessageLink',{chat_id:value.chatId,message_id:value.messageId,media_timestamp:seconds,
        checklist_task_id:0,poll_option_id:'',for_album:false,in_message_thread:false});this.guard(epoch,current);
      if(result['@type']!=='messageLink'||typeof result.link!=='string'||!/^https:\/\//i.test(result.link)||typeof result.is_public!=='boolean')throw new Error(invalid);
      const parsed=parseMessageDeepLink(result.link);
      if(!parsed.timedCompatible||parsed.mediaTimestamp!==seconds||(parsed.owner.startsWith('u:'))!==result.is_public)throw new Error(invalid);
      const info=await this.client.request('getMessageLinkInfo',{url:parsed.url});this.guard(epoch,current);
      const raw=asObject(info.message),media=decodeMessage(raw).media;
      if(info['@type']!=='messageLinkInfo'||info.chat_id!==value.chatId||raw['@type']!=='message'||raw.chat_id!==value.chatId||raw.id!==value.messageId||
        info.topic_id!=null||info.media_timestamp!==seconds||info.checklist_task_id!==0||info.poll_option_id!==''||info.for_album!==false||
        !media||media.kind!==value.kind||media.file.id!==value.fileId||media.duration!==first.duration)throw new Error(invalid);
      const latest=await this.source(value,seconds,epoch,current);
      if(latest.duration!==first.duration)throw new Error(invalid);
      return{url:parsed.url,seconds,isPublic:result.is_public};
    } catch (_) { throw new Error(invalid); }
  }
  stop():void {this.stopped=true;++this.epoch;}
}
