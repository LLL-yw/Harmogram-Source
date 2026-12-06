// Deterministic synthetic chime. No recordings, remote assets or account data.
import {writeFile} from 'node:fs/promises';
const rate=24000,frames=28800,bytes=Buffer.alloc(44+frames*2);
bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*2,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(frames*2,40);
for(let frame=0;frame<frames;frame++){const time=frame/rate,part=time<0.55?time:time-0.65;const active=part>=0&&part<0.5;const envelope=active?Math.min(1,part/0.025,(0.5-part)/0.10)*Math.exp(-part*3):0;const hz=time<0.55?659.255:880;bytes.writeInt16LE(Math.round(32767*0.16*envelope*Math.sin(2*Math.PI*hz*part)),44+frame*2);}
await writeFile('entry/src/main/resources/rawfile/harmogram_notification_test.wav',bytes);
