import {gifDecodePlan,verifyGifDecoded} from './GifDecodePolicy';
import type {GifMetadata,GifDecodePlan,GifDecodedInfo} from './GifDecodePolicy';
export interface GifBatch {frames:GifDecodedInfo[];release():Promise<void>;}
export interface GifAcquisition<T extends GifBatch> {scope:number;plan:GifDecodePlan;batch:T;}
function copy(plan:GifDecodePlan):GifDecodePlan{return {width:plan.width,height:plan.height,frames:plan.frames,delays:plan.delays.slice(),duration:plan.duration,decodedBytes:plan.decodedBytes};}
// Owns every decoded batch until replaced/closed. A late result is disposed,
// never installed, and cannot inherit a new view's operation scope.
export class GifDecodeLease<T extends GifBatch> {
 private epoch=0;private held:T|undefined;private allowed:()=>boolean;
 constructor(allowed:()=>boolean){this.allowed=allowed;}
 current(scope:number):boolean{return this.epoch===scope&&this.allowed()&&this.held!==undefined;}
 private guard(scope:number):void{if(this.epoch!==scope||!this.allowed())throw new Error('GIF预览已关闭');}
 async acquire(inspect:()=>Promise<GifMetadata>,decode:(plan:GifDecodePlan)=>Promise<T>):Promise<GifAcquisition<T>>{
  const scope=++this.epoch,previous=this.held;this.held=undefined;if(previous)await previous.release();this.guard(scope);
  const metadata=await inspect();this.guard(scope);const plan=gifDecodePlan(metadata);
  const batch=await decode(copy(plan));
  try{this.guard(scope);verifyGifDecoded(plan,batch.frames);}catch(error){await batch.release();throw error;}
  this.held=batch;return {scope,plan:copy(plan),batch};
 }
 async close():Promise<void>{++this.epoch;const previous=this.held;this.held=undefined;if(previous)await previous.release();}
}
