import test from 'node:test';
import assert from 'node:assert/strict';
import { FolderSubmissionJournal } from '../entry/src/main/ets/core/FolderSubmissionJournal.ts';
import { PollSubmissionJournal } from '../entry/src/main/ets/core/PollSubmissionJournal.ts';
const owner=()=>({mode:'demo',userId:1000});
const key=o=>`harmogram.folder-creation.v1.${o.mode}.${o.userId}`;
const pending=(token='a'.repeat(32),createdAt=123)=>({token,createdAt});
const doc=(o,p=null)=>JSON.stringify({version:1,operation:'createChatFolder',mode:o.mode,userId:o.userId,pending:p});
class Storage {
 rows=new Map(); reads=[]; writes=[]; sequence=0; readHook; writeHook; tokenHook;
 async read(k){this.reads.push(k);return this.readHook?this.readHook(k):this.rows.get(k)}
 async write(k,v){this.writes.push({key:k,value:v});if(this.writeHook)return this.writeHook(k,v);this.rows.set(k,v)}
 async token(){return this.tokenHook?this.tokenHook():(++this.sequence).toString(16).padStart(32,'0')}
}
function fixture(){const storage=new Storage();return {storage,journal:new FolderSubmissionJournal(storage),o:owner()}}
const deferred=()=>{let resolve;const promise=new Promise(yes=>{resolve=yes});return {promise,resolve}};

test('folder marker survives journal recreation and persists only minimal operation/account metadata',async()=>{
 const {storage,journal,o}=fixture(),created=await journal.reserve(o,123);
 assert.deepEqual(await new FolderSubmissionJournal(storage).load(o),created);
 assert.deepEqual(JSON.parse(storage.rows.get(key(o))),JSON.parse(doc(o,{token:created.token,createdAt:123})));
 assert.deepEqual(Object.keys(created).sort(),['createdAt','mode','operation','token','userId']);
});
test('folder missing storage is absent but corrupt, empty or non-ASCII records never silently reset',async()=>{
 const {storage,journal,o}=fixture();assert.equal(await journal.load(o),undefined);
 for(const raw of ['', 'null','[]','{}','broken',' '.repeat(1024),'汉字',doc(o).replace('demo','démò')]){storage.rows.set(key(o),raw);await assert.rejects(journal.load(o));await assert.rejects(journal.reserve(o,0))}
 assert.equal(storage.writes.length,0);
});
test('folder protection refuses mismatched owners, operations, versions and unexpected fields',async()=>{
 const {storage,journal,o}=fixture(),base=JSON.parse(doc(o));
 for(const changes of [{version:2},{mode:'live'},{userId:1001},{operation:'editChatFolder'},{name:'private'},{pending:undefined}]){storage.rows.set(key(o),JSON.stringify({...base,...changes}));await assert.rejects(journal.load(o))}
 assert.equal(storage.writes.length,0);
});
test('folder pending data rejects extra names, invalid entropy/time and invalid shapes',async()=>{
 const {storage,journal,o}=fixture();
 for(const p of [[],{},1,'token',{...pending(),name:'private'},pending('a'.repeat(31)),pending('A'.repeat(32)),pending('g'.repeat(32)),pending('a'.repeat(32),-1),pending('a'.repeat(32),1.5)]){storage.rows.set(key(o),doc(o,p));await assert.rejects(journal.load(o));await assert.rejects(journal.reserve(o,0))}
 assert.equal(storage.writes.length,0);
});
test('folder demo/live and different Ready owners have independent guards',async()=>{
 const {storage,journal,o}=fixture();await journal.reserve(o,1);
 for(const other of [{...o,mode:'live'},{...o,userId:1001}]){assert.equal(await journal.load(other),undefined);await journal.reserve(other,2)}
 assert.equal(storage.rows.size,3);assert.equal(storage.writes.length,3);
});
test('folder invalid owner or timestamp fails before persistence',async()=>{
 const {storage,journal,o}=fixture();
 for(const bad of [null,{mode:'other',userId:1000},{mode:'demo',userId:0},{mode:'live',userId:-1},{mode:'live',userId:1.5},{mode:'live',userId:Number.MAX_SAFE_INTEGER+1}])assert.throws(()=>journal.load(bad));
 for(const time of [-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])await assert.rejects(journal.reserve(o,time));
 assert.equal(storage.reads.length,0);assert.equal(storage.writes.length,0);
});
test('folder unresolved creation blocks every new name/range without expiry or eviction',async()=>{
 const {storage,journal,o}=fixture(),first=await journal.reserve(o,0);
 await assert.rejects(journal.reserve(o,Number.MAX_SAFE_INTEGER),/未确认/);
 assert.deepEqual(await journal.load(o),first);assert.equal(storage.writes.length,1);
});
test('folder read/entropy errors fail closed but do not poison subsequent operations',async()=>{
 const {storage,journal,o}=fixture();storage.readHook=()=>{throw Error('locked')};await assert.rejects(journal.reserve(o,1));
 storage.readHook=undefined;storage.tokenHook=()=>{throw Error('no entropy')};await assert.rejects(journal.reserve(o,1));
 assert.equal(storage.writes.length,0);storage.tokenHook=undefined;assert.equal((await journal.reserve(o,1)).operation,'createChatFolder');
});
test('folder malformed entropy cannot become a confirmed reservation',async()=>{
 const {storage,journal,o}=fixture();for(const token of ['', 'a'.repeat(31),'A'.repeat(32),'g'.repeat(32),'1'.repeat(33),123]){storage.tokenHook=()=>token;await assert.rejects(journal.reserve(o,1))}
 assert.equal(storage.writes.length,0);
});
test('folder write acknowledgement without exact readback never grants submission',async()=>{
 const {storage,journal,o}=fixture();storage.writeHook=()=>{};await assert.rejects(journal.reserve(o,1),/写入未确认/);assert.equal(await journal.load(o),undefined);
});
test('folder write committed but response lost remains discoverable and cannot be automatically retried',async()=>{
 const {storage,journal,o}=fixture();storage.writeHook=(k,v)=>{storage.rows.set(k,v);throw Error('lost response')};await assert.rejects(journal.reserve(o,1));
 storage.writeHook=undefined;assert.equal((await new FolderSubmissionJournal(storage).load(o)).createdAt,1);await assert.rejects(journal.reserve(o,2));assert.equal(storage.writes.length,1);
});
test('folder readback failure after commit retains the guard for explicit recovery',async()=>{
 const {storage,journal,o}=fixture();storage.writeHook=(k,v)=>{storage.rows.set(k,v);storage.readHook=()=>{throw Error('locked after write')}};
 await assert.rejects(journal.reserve(o,1));storage.readHook=undefined;storage.writeHook=undefined;assert.equal((await journal.load(o)).createdAt,1);await assert.rejects(journal.reserve(o,2));
});
test('folder owner input and returned marker mutations cannot change queued/storage identity',async()=>{
 const {journal,o}=fixture(),work=journal.reserve(o,1);o.mode='live';o.userId=2000;const created=await work;created.userId=2000;created.token='f'.repeat(32);
 const original=await journal.load(owner());assert.equal(original.userId,1000);assert.notEqual(original.token,created.token);original.createdAt=50;assert.equal((await journal.load(owner())).createdAt,1);assert.equal(await journal.load(o),undefined);
});
test('folder exact clear binds owner, mode, operation, time and token before writes',async()=>{
 const {storage,journal,o}=fixture(),created=await journal.reserve(o,1);
 for(const change of [{mode:'live'},{userId:1001},{operation:'editChatFolder'},{token:'f'.repeat(32)},{createdAt:2},{name:'private'}])await assert.rejects(async()=>journal.clear(o,{...created,...change}));
 assert.equal(storage.writes.length,1);assert.deepEqual(await journal.load(o),created);await journal.clear(o,created);assert.equal(await journal.load(o),undefined);
});
test('folder marker from another owner cannot clear an otherwise identical account record',async()=>{
 const {storage,journal,o}=fixture(),other={...o,userId:1001};storage.tokenHook=()=>'a'.repeat(32);
 const first=await journal.reserve(o,1),second=await journal.reserve(other,1);await assert.rejects(async()=>journal.clear(other,first));assert.deepEqual(await journal.load(other),second);
});
test('folder stale clear cannot erase a newer attempt even at the same timestamp',async()=>{
 const {journal,o}=fixture(),first=await journal.reserve(o,1);await journal.clear(o,first);const second=await journal.reserve(o,1);
 await assert.rejects(journal.clear(o,first));assert.deepEqual(await journal.load(o),second);
});
test('folder clear needs matching write/readback and never reports success for a lost write',async()=>{
 const {storage,journal,o}=fixture(),first=await journal.reserve(o,1);storage.writeHook=()=>{};
 await assert.rejects(journal.clear(o,first),/写入未确认/);assert.deepEqual(await journal.load(o),first);
});
test('folder clear committed but rejected remains an error requiring a fresh read',async()=>{
 const {storage,journal,o}=fixture(),first=await journal.reserve(o,1);storage.writeHook=(k,v)=>{storage.rows.set(k,v);throw Error('lost clear response')};
 await assert.rejects(journal.clear(o,first));storage.writeHook=undefined;assert.equal(await new FolderSubmissionJournal(storage).load(o),undefined);await assert.rejects(journal.clear(o,first));
});
test('folder separate journal instances serialize reservations and grant only one pending attempt',async()=>{
 const {storage,journal,o}=fixture(),second=new FolderSubmissionJournal(storage),held=deferred();let entered=false;
 storage.writeHook=async(k,v)=>{entered=true;await held.promise;storage.rows.set(k,v)};
 const a=journal.reserve(o,1);await new Promise(resolve=>setImmediate(resolve));assert.equal(entered,true);const b=second.reserve(o,2),reads=storage.reads.length;
 await new Promise(resolve=>setImmediate(resolve));assert.equal(storage.reads.length,reads);held.resolve();const results=await Promise.allSettled([a,b]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(storage.writes.length,1);
});
test('folder queued clear captures token/owner before caller changes the objects',async()=>{
 const {journal,o}=fixture(),first=await journal.reserve(o,1),copy={...first};const clear=journal.clear(o,copy);copy.token='f'.repeat(32);o.userId=2000;await clear;assert.equal(await journal.load(owner()),undefined);
});
test('folder corruption on readback blocks confirmation without poisoning other accounts',async()=>{
 const {storage,journal,o}=fixture();storage.writeHook=k=>storage.rows.set(k,'broken');await assert.rejects(journal.reserve(o,1));
 storage.writeHook=undefined;assert.equal((await journal.reserve({...o,userId:1001},1)).userId,1001);await assert.rejects(journal.load(o));
});
test('folder byte budget includes metadata and admits exact capacity without truncation',async()=>{
 const o=owner(),p={token:'1'.padStart(32,'0'),createdAt:1},size=Buffer.byteLength(doc(o,p),'utf8');
 const small=new Storage();small.maxBytes=size-1;await assert.rejects(new FolderSubmissionJournal(small).reserve(o,1),/空间不足/);assert.equal(small.writes.length,0);
 const exact=new Storage();exact.maxBytes=size;await new FolderSubmissionJournal(exact).reserve(o,1);assert.equal(Buffer.byteLength(exact.rows.get(key(o)),'utf8'),size);
 const max=new Storage();await new FolderSubmissionJournal(max).reserve({mode:'live',userId:Number.MAX_SAFE_INTEGER},Number.MAX_SAFE_INTEGER);assert.ok([...max.rows.values()][0].length<1023);
});
test('folder invalid capacity fails before IO and oversize existing documents are not replaced',async()=>{
 for(const value of [0,-1,1.5,NaN,Infinity,1024]){const storage=new Storage();storage.maxBytes=value;assert.throws(()=>new FolderSubmissionJournal(storage));assert.equal(storage.reads.length,0)}
 const {storage,o}=fixture();storage.maxBytes=20;storage.rows.set(key(o),doc(o));await assert.rejects(new FolderSubmissionJournal(storage).reserve(o,1));assert.equal(storage.writes.length,0);
});
test('folder and poll operations use separate logical records and exact clears preserve the other subsystem',async()=>{
 const {storage,journal,o}=fixture(),poll=new PollSubmissionJournal(storage),pollMarker=await poll.reserve(o,8,1),folder=await journal.reserve(o,2);
 assert.equal(storage.rows.size,2);await journal.clear(o,folder);assert.deepEqual(await poll.load(o,8),pollMarker);
 const newFolder=await journal.reserve(o,3);await poll.clear(o,pollMarker);assert.deepEqual(await journal.load(o),newFolder);
});
