import type {MediaSummary} from './Models';
export function animationPlayback(media:MediaSummary):'mp4'|'gif'|'none'{return media.kind!=='animation'?'none':media.mimeType==='video/mp4'?'mp4':media.mimeType==='image/gif'?'gif':'none';}
export function animationTitle(media:MediaSummary):string{return animationPlayback(media)==='mp4'?'动图（MP4）':animationPlayback(media)==='gif'?'GIF 动图':'格式暂不支持';}
