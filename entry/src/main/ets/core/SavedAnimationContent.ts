import type {MediaSummary,TdObject} from './Models';
import {validateText} from './MessageActions';
import {animationPlayback} from './AnimationMedia';

// Payload construction only. The caller still needs a fresh account/catalog
// proof, a verified target and a separate explicit send confirmation.
export function savedAnimationContent(media:MediaSummary,caption:string):TdObject {
 const fileId=media.file.id;
 if(animationPlayback(media)==='none'||!Number.isInteger(fileId)||fileId<=0||fileId>2147483647||
  !Number.isInteger(media.width)||media.width<0||media.width>16384||!Number.isInteger(media.height)||media.height<0||media.height>16384||
  !Number.isInteger(media.duration)||media.duration<0||media.duration>86400||typeof caption!=='string')throw new Error('收藏动图信息无效或类型暂不支持');
 validateText(caption,[],1024,true);
 return {'@type':'inputMessageAnimation',animation:{'@type':'inputAnimation',animation:{'@type':'inputFileId',id:fileId},thumbnail:null,added_sticker_file_ids:[],duration:media.duration,width:media.width,height:media.height},caption:{'@type':'formattedText',text:caption,entities:[]},show_caption_above_media:false,has_spoiler:media.spoiler===true};
}
