// Original fixtures: existing silent MP4 and generated two-frame GIF.
import type {DemoMediaFixture} from './DemoMediaCatalog';
import type {TdObject} from './Models';
export const DEMO_ANIMATIONS: DemoMediaFixture[] = [
  {
    "id": 401,
    "rawfile": "media-demo/video.mp4",
    "kind": "animation",
    "mimeType": "video/mp4",
    "width": 480,
    "height": 270,
    "duration": 8,
    "fileName": "animation-401.mp4",
    "size": 485650
  },
  {
    "id": 402,
    "rawfile": "media-demo/animation.gif",
    "kind": "animation",
    "mimeType": "image/gif",
    "width": 80,
    "height": 48,
    "duration": 1,
    "fileName": "Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_Harmogram原创动图完整文件名核对测试_.gif",
    "size": 5865
  }
];
export function demoAnimation(fixture:DemoMediaFixture,file:TdObject):TdObject{return {'@type':'animation',duration:fixture.duration,width:fixture.width,height:fixture.height,file_name:fixture.fileName,mime_type:fixture.mimeType,has_stickers:false,minithumbnail:null,thumbnail:null,animation:file};}
