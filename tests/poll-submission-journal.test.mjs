import test from 'node:test';
import assert from 'node:assert/strict';
import { PollSubmissionJournal } from '../entry/src/main/ets/core/PollSubmissionJournal.ts';
const owner = () => ({mode:'demo',userId:1000});
const key = o => `harmogram.poll-submission.v1.${o.mode}.${o.userId}`;
const doc = (o,markers=[]) => JSON.stringify({version:1,mode:o.mode,userId:o.userId,markers});
const marker = (chatId=8,token='a'.repeat(32),createdAt=123) => ({chatId,token,createdAt});
class Storage {
  rows=new Map(); reads=[]; writes=[]; sequence=0; readHook; writeHook; tokenHook;
  async read(k){this.reads.push(k);if(this.readHook)return this.readHook(k);return this.rows.get(k)}
  async write(k,v){this.writes.push({key:k,value:v});if(this.writeHook)return this.writeHook(k,v);this.rows.set(k,v)}
  async token(){return this.tokenHook?this.tokenHook():(++this.sequence).toString(16).padStart(32,'0')}
}
function fixture(){const storage=new Storage(),journal=new PollSubmissionJournal(storage);return {storage,journal,o:owner()}}
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject}};

test('submission journal survives recreation and contains only minimal account/chat metadata',async()=>{
 const {storage,journal,o}=fixture();const reserved=await journal.reserve(o,8,1000);const restored=await new PollSubmissionJournal(storage).load(o,8);assert.deepEqual(restored,reserved);
 const record=JSON.parse(storage.rows.get(key(o)));assert.deepEqual(Object.keys(record).sort(),['markers','mode','userId','version']);assert.deepEqual(Object.keys(record.markers[0]).sort(),['chatId','createdAt','token']);assert.equal(storage.writes.length,1);
});
test('missing storage means no marker but an empty/corrupt value never silently resets protection',async()=>{
 const {storage,journal,o}=fixture();assert.equal(await journal.load(o,8),undefined);
 for(const raw of ['', 'null','[]','{}','broken',' '.repeat(24001)]){storage.rows.set(key(o),raw);await assert.rejects(journal.load(o,8));await assert.rejects(journal.reserve(o,8,0))}assert.equal(storage.writes.length,0);
});
test('journal rejects owner, version, shape and unexpected payload fields',async()=>{
 const {storage,journal,o}=fixture(),base=JSON.parse(doc(o));
 for(const changes of [{version:2},{mode:'live'},{userId:1001},{markers:{}},{extra:'question'}]){storage.rows.set(key(o),JSON.stringify({...base,...changes}));await assert.rejects(journal.load(o,8))}assert.equal(storage.writes.length,0);
});
test('invalid IDs, tokens, timestamps and extra marker fields fail closed before any write',async()=>{
 const {storage,journal,o}=fixture();for(const changes of [{chatId:0},{chatId:1.5},{chatId:Number.MAX_SAFE_INTEGER+1},{token:'a'.repeat(31)},{token:'G'.repeat(32)},{createdAt:-1},{createdAt:1.5},{question:'private'}]){storage.rows.set(key(o),doc(o,[{...marker(),...changes}]));await assert.rejects(journal.load(o,8));await assert.rejects(journal.reserve(o,9,0))}assert.equal(storage.writes.length,0);
});
test('duplicate chats or tokens and oversized record counts cannot be hidden by an unrelated lookup',async()=>{
 const {storage,journal,o}=fixture();for(const markers of [[marker(),marker(8,'b'.repeat(32))],[marker(),marker(9)],Array.from({length:129},(_,i)=>marker(i+1,(i+1).toString(16).padStart(32,'0'))) ]){storage.rows.set(key(o),doc(o,markers));await assert.rejects(journal.load(o,10000))}assert.equal(storage.writes.length,0);
});
test('demo/live and independent Ready account IDs use isolated namespaces',async()=>{
 const {storage,journal,o}=fixture();await journal.reserve(o,8,1);assert.equal(await journal.load({...o,mode:'live'},8),undefined);assert.equal(await journal.load({...o,userId:1001},8),undefined);await journal.reserve({...o,mode:'live'},8,2);await journal.reserve({...o,userId:1001},8,3);assert.equal(storage.rows.size,3);
});
test('invalid owner and chat provenance fails before storage I/O',async()=>{
 const {storage,journal,o}=fixture();for(const invalid of [{mode:'other',userId:1000},{mode:'demo',userId:0},{mode:'live',userId:-1},{mode:'demo',userId:1.5}])assert.throws(()=>journal.load(invalid,8));for(const chat of [0,NaN,Infinity,1.5,Number.MAX_SAFE_INTEGER+1])await assert.rejects(journal.reserve(o,chat,0));await assert.rejects(journal.reserve(o,8,-1));assert.equal(storage.reads.length,0);assert.equal(storage.writes.length,0);
});
test('valid signed chat IDs are exact and same-chat reservations never overwrite existing unknown submissions',async()=>{
 const {storage,journal,o}=fixture();const first=await journal.reserve(o,-1000000000008,0);await assert.rejects(journal.reserve(o,first.chatId,1));assert.deepEqual(await journal.load(o,first.chatId),first);assert.equal(await journal.load(o,1000000000008),undefined);assert.equal(storage.writes.length,1);
});
test('capacity blocks new reservations without dropping oldest unresolved records',async()=>{
 const {storage,journal,o}=fixture(),markers=Array.from({length:128},(_,i)=>marker(i+1,(i+1).toString(16).padStart(32,'0')));storage.rows.set(key(o),doc(o,markers));await assert.rejects(journal.reserve(o,129,1));assert.deepEqual(await journal.load(o,1),markers[0]);assert.equal(storage.writes.length,0);
});
test('read or token failures do not write a marker and later operations remain usable',async()=>{
 const {storage,journal,o}=fixture();storage.readHook=()=>{throw Error('read unavailable')};await assert.rejects(journal.reserve(o,8,1));storage.readHook=undefined;storage.tokenHook=()=>{throw Error('entropy unavailable')};await assert.rejects(journal.reserve(o,8,1));assert.equal(storage.writes.length,0);storage.tokenHook=undefined;assert.equal((await journal.reserve(o,8,1)).chatId,8);
});
test('invalid and colliding entropy cannot grant a reservation',async()=>{
 const {storage,journal,o}=fixture();for(const token of ['', 'z'.repeat(32),'a'.repeat(33)]){storage.tokenHook=()=>token;await assert.rejects(journal.reserve(o,8,1))}storage.rows.set(key(o),doc(o,[marker()]));storage.tokenHook=()=>'a'.repeat(32);await assert.rejects(journal.reserve(o,9,1));assert.equal(storage.writes.length,0);
});
test('a storage acknowledgement without matching actual readback does not confirm reservation',async()=>{
 const {storage,journal,o}=fixture();storage.writeHook=()=>{};await assert.rejects(journal.reserve(o,8,1),/写入未确认/);assert.equal(await journal.load(o,8),undefined);
});
test('a write that committed but rejected remains discoverable instead of retrying automatically',async()=>{
 const {storage,journal,o}=fixture();storage.writeHook=(k,v)=>{storage.rows.set(k,v);throw Error('response lost')};await assert.rejects(journal.reserve(o,8,1));storage.writeHook=undefined;const restored=await new PollSubmissionJournal(storage).load(o,8);assert.equal(restored.createdAt,1);await assert.rejects(journal.reserve(o,8,2));assert.equal(storage.writes.length,1);
});
test('owner objects are captured before asynchronous queue work and result mutation cannot alter records',async()=>{
 const {storage,journal,o}=fixture();const work=journal.reserve(o,8,10);o.userId=2000;o.mode='live';const created=await work;created.chatId=99;created.token='b'.repeat(32);const original={mode:'demo',userId:1000},loaded=await journal.load(original,8);assert.equal(loaded.chatId,8);loaded.createdAt=100;assert.equal((await journal.load(original,8)).createdAt,10);assert.equal(await journal.load(o,8),undefined);
});
test('clear needs exact chat, timestamp and random token without clearing any unrelated marker',async()=>{
 const {journal,o}=fixture();const first=await journal.reserve(o,8,1),other=await journal.reserve(o,9,2);for(const changes of [{token:'f'.repeat(32)},{createdAt:2},{chatId:10}])await assert.rejects(journal.clear(o,{...first,...changes}));await journal.clear(o,first);assert.equal(await journal.load(o,8),undefined);assert.deepEqual(await journal.load(o,9),other);await assert.rejects(journal.clear(o,first));
});
test('a stale acknowledgement cannot clear a new attempt in the same chat',async()=>{
 const {journal,o}=fixture();const first=await journal.reserve(o,8,1);await journal.clear(o,first);const second=await journal.reserve(o,8,1);await assert.rejects(journal.clear(o,first));assert.deepEqual(await journal.load(o,8),second);
});
test('clear rejects a lost write instead of reporting that protection was removed',async()=>{
 const {storage,journal,o}=fixture();const first=await journal.reserve(o,8,1);storage.writeHook=()=>{};await assert.rejects(journal.clear(o,first),/写入未确认/);assert.deepEqual(await journal.load(o,8),first);
});
test('clear failures after a commit remain errors and must not be treated as send authorization',async()=>{
 const {storage,journal,o}=fixture();const first=await journal.reserve(o,8,1);storage.writeHook=(k,v)=>{storage.rows.set(k,v);throw Error('clear response lost')};await assert.rejects(journal.clear(o,first));storage.writeHook=undefined;assert.equal(await journal.load(o,8),undefined);await assert.rejects(journal.clear(o,first));
});
test('two journal instances serialize reservations against the same durable store',async()=>{
 const {storage,journal,o}=fixture(),second=new PollSubmissionJournal(storage),held=deferred();let entered;storage.writeHook=async(k,v)=>{entered=true;await held.promise;storage.rows.set(k,v)};const a=journal.reserve(o,8,1);await new Promise(resolve=>setImmediate(resolve));assert.equal(entered,true);const b=second.reserve(o,9,2);const reads=storage.reads.length;await new Promise(resolve=>setImmediate(resolve));assert.equal(storage.reads.length,reads);held.resolve();const results=await Promise.all([a,b]);assert.equal(JSON.parse(storage.rows.get(key(o))).markers.length,2);assert.equal(results[0].chatId,8);assert.equal(results[1].chatId,9);
});
test('concurrent same-chat reservations grant exactly one marker and no duplicate write',async()=>{
 const {storage,journal,o}=fixture(),second=new PollSubmissionJournal(storage);const results=await Promise.allSettled([journal.reserve(o,8,1),second.reserve(o,8,2)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(storage.writes.length,1);
});
test('queued clear captures the expected marker before callers mutate it',async()=>{
 const {journal,o}=fixture();const first=await journal.reserve(o,8,1),copy={...first};const work=journal.clear(o,copy);copy.chatId=9;copy.token='f'.repeat(32);await work;assert.equal(await journal.load(o,8),undefined);
});
test('corruption introduced after write blocks confirmation and cannot poison the global queue',async()=>{
 const {storage,journal,o}=fixture();storage.writeHook=(k)=>storage.rows.set(k,'corrupt');await assert.rejects(journal.reserve(o,8,1));storage.writeHook=undefined;const other={mode:'demo',userId:1001};assert.equal((await journal.reserve(other,9,2)).chatId,9);await assert.rejects(journal.load(o,8));
});
test('native storage byte budget blocks a full document before write without evicting unknown submissions',async()=>{
 const storage=new Storage();storage.maxBytes=1023;const journal=new PollSubmissionJournal(storage),o={mode:'live',userId:Number.MAX_SAFE_INTEGER},markers=[];
 for(let i=0;i<9;i++)markers.push(await journal.reserve(o,-Number.MAX_SAFE_INTEGER+i,Number.MAX_SAFE_INTEGER));
 const before=storage.rows.get(key(o));assert.equal(Buffer.byteLength(before,'utf8'),974);await assert.rejects(journal.reserve(o,-Number.MAX_SAFE_INTEGER+9,Number.MAX_SAFE_INTEGER),/存储空间不足/);assert.equal(storage.writes.length,9);assert.equal(storage.rows.get(key(o)),before);assert.deepEqual(await journal.load(o,markers[0].chatId),markers[0]);
 await journal.clear(o,markers[0]);await journal.reserve(o,-Number.MAX_SAFE_INTEGER+9,Number.MAX_SAFE_INTEGER);assert.equal(JSON.parse(storage.rows.get(key(o))).markers.length,9);
});
test('byte budget includes envelope metadata and allows the exact limit without truncation',async()=>{
 const o=owner(),expected={chatId:8,token:'1'.padStart(32,'0'),createdAt:1},size=Buffer.byteLength(doc(o,[expected]),'utf8');
 const tooSmall=new Storage();tooSmall.maxBytes=size-1;await assert.rejects(new PollSubmissionJournal(tooSmall).reserve(o,8,1),/存储空间不足/);assert.equal(tooSmall.writes.length,0);
 const exact=new Storage();exact.maxBytes=size;assert.deepEqual(await new PollSubmissionJournal(exact).reserve(o,8,1),expected);assert.equal(Buffer.byteLength(exact.rows.get(key(o)),'utf8'),size);
});
test('invalid native capacity is refused before any persistence operation',()=>{
 for(const limit of [0,-1,1.5,NaN,Infinity,24001]){const storage=new Storage();storage.maxBytes=limit;assert.throws(()=>new PollSubmissionJournal(storage));assert.equal(storage.reads.length,0);assert.equal(storage.writes.length,0)}
});
