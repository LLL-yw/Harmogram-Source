import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduledServerIdentity,scheduledMessageId,schedulingClock,requireFutureSchedule} from '../entry/src/main/ets/core/ScheduledMessageIdentity.ts';
test('scheduled server identity agrees with independent pinned C++ bit layout at date and server-ID boundaries',()=>{
 for(const date of [1073741825,1700000000,1800000000,2147483647])for(const server of [1,901,131072,262143]){
  const cpp=Number((BigInt(date-1073741824)<<21n)|(BigInt(server)<<3n)|4n);
  assert.equal(scheduledMessageId(server,date),cpp);assert.deepEqual(scheduledServerIdentity(cpp),{serverId:server,sendDate:date});
 }
});
test('scheduled date changes migrate exact ID while retaining the same server identity without text-based matching',()=>{const original=scheduledMessageId(901,1800000000),changed=scheduledMessageId(901,1800003600);assert.notEqual(original,changed);assert.equal(changed-original,3600*2097152);assert.equal(scheduledServerIdentity(original).serverId,scheduledServerIdentity(changed).serverId);});
test('ordinary, legacy synthetic, zero-server, pending/local, unsafe and malformed IDs are not accepted as server scheduled messages',()=>{const valid=scheduledMessageId(1,1800000000);for(const id of [0,-1,943718400,valid+1,valid+2,valid+3,(1800000000-1073741824)*2097152+4,2251799813685252,'1523058506596276',NaN,Infinity,1.5])assert.equal(scheduledServerIdentity(id),undefined);});
test('constructing a scheduling identity never coerces fields or accepts past encoding dates',()=>{for(const [server,date] of [[0,1800000000],[262144,1800000000],['901',1800000000],[1,1073741824],[1,2147483648],[1,1800000000.5]])assert.throws(()=>scheduledMessageId(server,date));});
test('typed TDLib time uses canonical integer strings and rejects absent, coerced or out-of-range values',()=>{assert.equal(schedulingClock({'@type':'optionValueInteger',value:'1800000000'}),1800000000);for(const value of [{'@type':'optionValueEmpty'},{'@type':'optionValueInteger',value:1800000000},{'@type':'optionValueInteger',value:'01800000000'},{'@type':'optionValueInteger',value:'2147483648'},{'@type':'optionValueInteger',value:'1800000000x'}])assert.throws(()=>schedulingClock(value));});
test('date gate preserves a future safety margin and bounded horizon; it cannot encode immediate send',()=>{assert.doesNotThrow(()=>requireFutureSchedule(1800001800,1800000000));for(const date of [0,1800000000,1800000180,1802592001,2147483648,'1800001800'])assert.throws(()=>requireFutureSchedule(date,1800000000));});
