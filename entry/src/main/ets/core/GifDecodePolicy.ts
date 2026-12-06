export interface GifHeader {mime:string;bytes:number;width:number;height:number;frames:number;}
export interface GifMetadata extends GifHeader {delays:number[];}
export interface GifDecodePlan {width:number;height:number;frames:number;delays:number[];duration:number;decodedBytes:number;}
export interface GifDecodedInfo {width:number;height:number;bytes:number;}
const positive=(value:number,max:number):boolean=>Number.isSafeInteger(value)&&value>0&&value<=max;
export function requireGifHeader(info:GifHeader):void{
 if(info.mime!=='image/gif'||!positive(info.bytes,8*1024*1024)||!positive(info.width,4096)||!positive(info.height,4096)||!positive(info.frames,120)||info.width*info.height*info.frames>32*1024*1024)throw new Error('GIF文件超出预览范围');
}
export function gifDecodePlan(info:GifMetadata):GifDecodePlan{
 requireGifHeader(info);if(!Array.isArray(info.delays)||info.delays.length!==info.frames)throw new Error('GIF帧时间不完整');
 const delays=info.delays.map(value=>{if(!Number.isSafeInteger(value)||value<0||value>10000)throw new Error('GIF帧时间无效');return value===0?100:Math.max(20,value);});
 const duration=delays.reduce((total,value)=>total+value,0);if(duration>600000)throw new Error('GIF动画周期过长');
 const scale=Math.min(1,512/info.width,512/info.height,Math.sqrt(32*1024*1024/(info.frames*info.width*info.height*4)));
 const width=Math.max(1,Math.floor(info.width*scale)),height=Math.max(1,Math.floor(info.height*scale)),decodedBytes=width*height*info.frames*4;
 return {width,height,frames:info.frames,delays:delays.slice(),duration,decodedBytes};
}
export function verifyGifDecoded(plan:GifDecodePlan,frames:GifDecodedInfo[]):void{
 if(!Array.isArray(frames)||frames.length!==plan.frames)throw new Error('GIF帧数量不一致');let bytes=0;
 for(const frame of frames){if(frame.width!==plan.width||frame.height!==plan.height||!positive(frame.bytes,32*1024*1024)||frame.bytes<frame.width*frame.height*4)throw new Error('GIF实际帧无法核对');bytes+=frame.bytes;}
 if(bytes>32*1024*1024)throw new Error('GIF实际解码占用过大');
}
