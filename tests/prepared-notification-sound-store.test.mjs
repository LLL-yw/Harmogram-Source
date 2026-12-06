import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { validateNotificationPcmWav } from '../entry/src/main/ets/core/NotificationPcmWav.ts';
// Actual ETS adapter under injected filesystem calls. These are Node fault
// simulations; no HarmonyOS EL1 write/close/delete operation is being executed.
const source=await readFile('entry/src/main/ets/platform/PreparedNotificationSoundStore.ets','utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText;
const makeAdapter=new Function('deviceInfo','contextConstant','fs','util','validateNotificationPcmWav',compiled.replace(/^import .*;\r?\n/gm,'').replace('export class ','class ')+'\nreturn NativePreparedNotificationSoundStore;');
const wav=new Uint8Array(await readFile('entry/src/main/resources/rawfile/harmogram_notification_test.wav'));
const base='/app/el1/files',root=base+'/harmogram-notification-sounds-v1';
function fixture(){
  const files=new Map(),fds=new Map(),calls=[],hooks={},device={sdkApiVersion:18};let inode=0n,sequence=0;
  const add=(path,kind='directory',bytes=new Uint8Array())=>{const value={kind,bytes,ino:++inode,link:false};files.set(path,value);return value;};add(base);
  const entry=path=>{const value=files.get(path);if(!value)throw {code:13900002};return value;};
  const stat=value=>({ino:value.ino,size:value.bytes.length,isDirectory:()=>value.kind==='directory',isFile:()=>value.kind==='file',isSymbolicLink:()=>value.link});
  const fs={OpenMode:{CREATE:64,WRITE_ONLY:1,NOFOLLOW:131072},
    async mkdir(path){calls.push(['mkdir',path]);if(files.has(path))throw{code:13900015};add(path);},
    async lstat(path){calls.push(['lstat',path]);return stat(entry(path));},
    async listFile(path,options){calls.push(['list',path,options]);return [...files.keys()].filter(p=>p.startsWith(path+'/')&&!p.slice(path.length+1).includes('/')).map(p=>p.slice(path.length+1)).slice(0,options.listNum);},
    async mkdtemp(prefix){calls.push(['mkdtemp',prefix]);const path=prefix.replace('XXXXXX',String(++sequence).padStart(6,'0'));assert.ok(!files.has(path));add(path);return path;},
    async open(path,flags){calls.push(['open',path,flags]);assert.equal(flags,64|1|131072);assert.ok(!files.has(path));const file=add(path,'file'),fd=++sequence,handle={fd};fds.set(fd,file);return handle;},
    async stat(fd){return stat(fds.get(fd));},
    async write(fd,buffer,options){calls.push(['write',fd,options.length]);if(hooks.writeError)throw new Error('write');const data=new Uint8Array(buffer);fds.get(fd).bytes=data.slice(0,hooks.shortWrite?data.length-2:data.length);return fds.get(fd).bytes.length;},
    async fsync(fd){calls.push(['fsync',fd]);if(hooks.syncError)throw new Error('sync');},
    async close(file){calls.push(['close',file]);if(hooks.closeError)throw new Error('uncertain close');assert.ok(fds.has(file.fd));fds.delete(file.fd);},
    async unlink(path){calls.push(['unlink',path]);if(hooks.unlinkError)throw new Error('unlink');assert.ok(files.has(path));files.delete(path);},
    async rmdir(path){calls.push(['rmdir',path]);if(hooks.rmdirError)throw new Error('rmdir');assert.ok(path.startsWith(root+'/tone-'));assert.ok(![...files.keys()].some(p=>p.startsWith(path+'/')),'recursive rmdir must only see a checked empty owned directory');files.delete(path);}
  };
  const context={createAreaModeContext(mode){calls.push(['context',mode]);assert.equal(mode,'EL1');return {filesDir:base};}},util={generateRandomUUID(){return 'opaque_'+ ++sequence;}};
  const Adapter=makeAdapter(device,{AreaMode:{EL1:'EL1'}},fs,util,validateNotificationPcmWav),storage=new Adapter(context);
  return {files,fds,calls,hooks,device,storage,add,entry,dir:()=>[...files.keys()].find(p=>p.startsWith(root+'/tone-')&&!p.slice(root.length+1).includes('/'))};
}
test('native prepared store is lazy and gates EL1 context by API18 before any file calls',async()=>{const f=fixture();assert.equal(f.storage.supported(),true);assert.deepEqual(f.calls,[]);f.device.sdkApiVersion=17;assert.equal(f.storage.supported(),false);await assert.rejects(f.storage.create(wav));assert.deepEqual(f.calls,[]);});
test('actual adapter writes canonical independent bytes, syncs and closes, then deletes only its own file and empty directory',async()=>{const f=fixture(),input=new Uint8Array(wav);f.add('/app/tdlib/file.wav','file',wav);const asset=await f.storage.create(input),dir=f.dir();assert.equal(asset.ready,true);assert.equal(asset.cleanupFailed,false);input.fill(0);assert.deepEqual(f.entry(dir+'/sound.wav').bytes,wav);assert.equal(f.fds.size,0);assert.equal(f.calls.filter(c=>c[0]==='fsync').length,1);await f.storage.remove(asset.handle);assert.ok(f.files.has(root));assert.ok(f.files.has('/app/tdlib/file.wav'));assert.ok(!f.files.has(dir));await assert.rejects(f.storage.remove(asset.handle));});
test('invalid WAV fails before context, mkdir or create',async()=>{const f=fixture();await assert.rejects(f.storage.create(new Uint8Array(50)));assert.deepEqual(f.calls,[]);});
test('short write, write error and fsync error return owned partial handles for one explicit cleanup',async()=>{for(const flag of['shortWrite','writeError','syncError']){const f=fixture();f.hooks[flag]=true;const asset=await f.storage.create(wav);assert.equal(asset.ready,false);assert.equal(asset.cleanupFailed,false);assert.equal(f.fds.size,1);await f.storage.remove(asset.handle);assert.equal(f.fds.size,0);assert.equal(f.dir(),undefined);assert.equal(f.calls.filter(c=>c[0]==='close').length,1);}});
test('uncertain close is retained and never retried through a possibly recycled FD, even on explicit removal',async()=>{const f=fixture();f.hooks.closeError=true;const asset=await f.storage.create(wav);assert.equal(asset.ready,false);assert.equal(asset.cleanupFailed,true);f.hooks.closeError=false;await assert.rejects(f.storage.remove(asset.handle));assert.equal(f.calls.filter(c=>c[0]==='close').length,1);assert.equal(f.calls.filter(c=>c[0]==='unlink').length,0);});
test('unlink failure keeps ownership for a later explicit retry without closing the file twice',async()=>{const f=fixture(),asset=await f.storage.create(wav);f.hooks.unlinkError=true;await assert.rejects(f.storage.remove(asset.handle));assert.ok(f.dir());f.hooks.unlinkError=false;await f.storage.remove(asset.handle);assert.equal(f.calls.filter(c=>c[0]==='close').length,1);assert.equal(f.calls.filter(c=>c[0]==='unlink').length,2);});
test('directory removal failure retries only that remaining directory, never the already removed audio',async()=>{const f=fixture(),asset=await f.storage.create(wav);f.hooks.rmdirError=true;await assert.rejects(f.storage.remove(asset.handle));f.hooks.rmdirError=false;await f.storage.remove(asset.handle);assert.equal(f.calls.filter(c=>c[0]==='unlink').length,1);assert.equal(f.calls.filter(c=>c[0]==='rmdir').length,2);});
test('lost final directory-removal response can be explicitly reconciled by exact absence without deleting another path',async()=>{const f=fixture(),asset=await f.storage.create(wav),dir=f.dir();f.hooks.rmdirError=true;await assert.rejects(f.storage.remove(asset.handle));f.files.delete(dir);f.hooks.rmdirError=false;await f.storage.remove(asset.handle);assert.equal(f.calls.filter(c=>c[0]==='unlink').length,1);assert.equal(f.calls.filter(c=>c[0]==='rmdir').length,1);});
test('unclaimed crash directories count against the sixteen item cap and are never removed to make room',async()=>{const f=fixture();f.add(root);for(let i=0;i<16;i++)f.add(root+'/tone-old'+i);await assert.rejects(f.storage.create(wav));assert.equal(f.calls.filter(c=>['mkdtemp','open','unlink','rmdir'].includes(c[0])).length,0);assert.deepEqual(f.calls.find(c=>c[0]==='list')[2],{recursion:false,listNum:17});});
test('unknown entries prevent recursive directory deletion and are not swept by resource cleanup',async()=>{const f=fixture(),asset=await f.storage.create(wav),dir=f.dir();f.add(dir+'/foreign','file');await assert.rejects(f.storage.remove(asset.handle));assert.equal(f.calls.filter(c=>['unlink','rmdir'].includes(c[0])).length,0);assert.ok(f.files.has(dir+'/foreign'));});
test('replaced directories, file inode changes and symlinks all reject exact cleanup before deletion',async()=>{for(const target of['directory','file','symlink','root']){const f=fixture(),asset=await f.storage.create(wav),dir=f.dir();if(target==='directory')f.entry(dir).ino+=100n;else if(target==='file')f.entry(dir+'/sound.wav').ino+=100n;else if(target==='root')f.entry(root).link=true;else f.entry(dir+'/sound.wav').link=true;await assert.rejects(f.storage.remove(asset.handle));assert.equal(f.calls.filter(c=>['unlink','rmdir'].includes(c[0])).length,0);}});
