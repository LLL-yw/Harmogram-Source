import test from 'node:test';
import assert from 'node:assert/strict';
import {serviceMessageDescription as describe} from '../entry/src/main/ets/core/ServiceMessageText.ts';
test('basic service events decode structured kinds and human-readable descriptions without network lookup',()=>{
  for(const [type,fields,kind,text] of [
    ['messageBasicGroupChatCreate',{title:'测试群'},'created','创建了群聊“测试群”'],
    ['messageSupergroupChatCreate',{title:'测试群'},'created','创建了群聊“测试群”'],
    ['messageChatChangeTitle',{title:'新名称'},'title','群名称改为“新名称”'],
    ['messageChatChangePhoto',{},'photo','更新了群头像'],['messageChatDeletePhoto',{},'photo','移除了群头像'],
    ['messageChatJoinByLink',{},'joined','通过邀请链接加入群聊'],['messageChatJoinByRequest',{},'joined','入群申请获批，已加入群聊']
  ])assert.deepEqual(describe({'@type':type,...fields}),{kind,text});
});
test('join counts are deduplicated and malformed/oversized lists never invent an exact member count',()=>{
  assert.equal(describe({'@type':'messageChatAddMembers',member_user_ids:[1,2,2]}).text,'添加了 2 位成员');
  for(const ids of [[],[1,-2],[1,'2'],[Number.MAX_SAFE_INTEGER+1],Array(1001).fill(1)])assert.equal(describe({'@type':'messageChatAddMembers',member_user_ids:ids}).text,'群成员已更新');
});
test('leave/kick uses actual actor identity and unknown actor stays neutral',()=>{
  const content={'@type':'messageChatDeleteMember',user_id:123};assert.equal(describe(content,123).text,'退出了群聊');assert.equal(describe(content,456).text,'移除了一位成员');assert.equal(describe(content).text,'群成员已减少');assert.equal(describe(content).targetUserId,123);
});
test('pin and migration references preserve exact safe integers and never manufacture navigation IDs',()=>{
  const id=Number.MAX_SAFE_INTEGER;assert.equal(describe({'@type':'messagePinMessage',message_id:id}).pinnedMessageId,id);assert.equal(describe({'@type':'messagePinMessage',message_id:0}).text,'置顶消息已更新');
  assert.equal(describe({'@type':'messageChatUpgradeTo',supergroup_id:999}).supergroupId,999);assert.equal(describe({'@type':'messageChatUpgradeFrom',title:'旧群',basic_group_id:'123'}).basicGroupId,undefined);
});
test('titles have bounded Unicode-safe output and no embedded control characters',()=>{
  const result=describe({'@type':'messageChatChangeTitle',title:'😀'.repeat(200)+'\nraw'});assert.ok(Array.from(result.text).length<145);assert.equal(result.text.includes('\n'),false);assert.equal(result.text.includes('\uFFFD'),false);assert.match(result.text,/…/);
});
test('unknown content and invalid primitives stay explicitly unsupported and results are independent',()=>{
  for(const value of [null,1,'messageChatAddMembers',[],{'@type':'messageText'}])assert.equal(describe(value),undefined);const first=describe({'@type':'messageChatJoinByLink'});first.text='changed';assert.equal(describe({'@type':'messageChatJoinByLink'}).text,'通过邀请链接加入群聊');
});
test('auto-delete durations are exact, apply to new messages and invalid values never imply disabling',()=>{
  const timer=seconds=>describe({'@type':'messageChatSetMessageAutoDeleteTime',message_auto_delete_time:seconds});
  assert.equal(timer(0).text,'消息自动删除已关闭');
  for(const [seconds,label] of [[86400,'1 天'],[7200,'2 小时'],[180,'3 分钟'],[61,'61 秒']])assert.equal(timer(seconds).text,`新消息将在 ${label}后自动删除`);
  for(const invalid of [-1,1.5,Infinity,'0',2147483648])assert.equal(timer(invalid).text,'消息自动删除设置已更新');
});
test('theme, registration, screenshot and expired media have distinct service descriptions',()=>{
  for(const [type,kind,text] of [['messageChatSetTheme','theme','聊天主题已更新'],['messageContactRegistered','registered','加入了 Telegram'],['messageScreenshotTaken','screenshot','截屏通知'],['messageExpiredPhoto','expired','图片已过期'],['messageExpiredVideo','expired','视频已过期'],['messageExpiredVideoNote','expired','视频消息已过期']])assert.deepEqual(describe({'@type':type}),{kind,text});
});
test('single member self-add is a join only when the actual sender identity matches',()=>{
  const content={'@type':'messageChatAddMembers',member_user_ids:[123,123]};assert.deepEqual(describe(content,123),{kind:'joined',text:'加入了群聊'});assert.equal(describe(content,456).text,'添加了 1 位成员');assert.equal(describe(content).text,'添加了 1 位成员');assert.equal(describe({'@type':'messageChatAddMembers',member_user_ids:[123,456]},123).text,'添加了 2 位成员');
});
