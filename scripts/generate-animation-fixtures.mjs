// Original two-frame GIF fixture; no external media or image libraries.
import {writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const width=80,height=48,u16=n=>[n&255,n>>8];
const bytes=[...Buffer.from('GIF89a'),...u16(width),...u16(height),0x80,0,0,0x15,0x67,0xdf,0x61,0xe4,0xce,0x21,0xff,11,...Buffer.from('NETSCAPE2.0'),3,1,0,0,0];
for(const left of [8,44]){
 bytes.push(0x21,0xf9,4,4,50,0,0,0,0x2c,0,0,0,0,...u16(width),...u16(height),0,2);
 const codes=[];for(let y=0;y<height;y++)for(let x=0;x<width;x++)codes.push(4,x>=left&&x<left+28&&y>=10&&y<38?1:0);codes.push(5);
 const packed=[];let accumulator=0,bits=0;for(const code of codes){accumulator|=code<<bits;bits+=3;while(bits>=8){packed.push(accumulator&255);accumulator>>=8;bits-=8;}}if(bits)packed.push(accumulator&255);
 for(let offset=0;offset<packed.length;offset+=255){const block=packed.slice(offset,offset+255);bytes.push(block.length,...block);}bytes.push(0);
}
bytes.push(0x3b);const gif=Buffer.from(bytes),raw='entry/src/main/resources/rawfile/media-demo/animation.gif';await writeFile(raw,gif);
const fixtures=[{id:401,rawfile:'media-demo/video.mp4',kind:'animation',mimeType:'video/mp4',width:480,height:270,duration:8,fileName:'animation-401.mp4',size:485650},{id:402,rawfile:'media-demo/animation.gif',kind:'animation',mimeType:'image/gif',width,height,duration:1,fileName:'Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_.gif',size:gif.length}];
await writeFile('entry/src/main/ets/core/DemoAnimations.ts',"// Original fixtures: existing silent MP4 and generated two-frame GIF.\nimport type {DemoMediaFixture} from './DemoMediaCatalog';\nimport type {TdObject} from './Models';\nexport const DEMO_ANIMATIONS: DemoMediaFixture[] = "+JSON.stringify(fixtures,null,2)+";\nexport function demoAnimation(fixture:DemoMediaFixture,file:TdObject):TdObject{return {'@type':'animation',duration:fixture.duration,width:fixture.width,height:fixture.height,file_name:fixture.fileName,mime_type:fixture.mimeType,has_stickers:false,minithumbnail:null,thumbnail:null,animation:file};}\n");
await writeFile('media-fixtures-animations.json',JSON.stringify({scope:'Original generated two-frame GIF plus reuse of original silent MP4; no external media',files:await Promise.all(fixtures.map(async f=>({file:f.rawfile,bytes:f.size,sha256:createHash('sha256').update(await readFile('entry/src/main/resources/rawfile/'+f.rawfile)).digest('hex')})))},null,2)+'\n');console.log(`Original GIF ${gif.length} bytes, two frames`);
