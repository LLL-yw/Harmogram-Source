import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const directory = path.resolve(process.argv[2] || 'dist/runtime-tests/messages-20261013-run3');
const checks = [];
async function nodes(name) {
  const root = JSON.parse((await readFile(path.join(directory, name), 'utf8')).replace(/^\uFEFF/, ''));
  const output = [];
  const walk = node => { if (node.attributes?.visible === 'true') output.push(node.attributes); for (const child of node.children || []) walk(child); };
  walk(root);
  assert.ok(output.length > 0, `Empty UI evidence: ${name}`);
  return output;
}
async function check(name, evidence, predicate) {
  assert.ok(predicate(await nodes(evidence)), `${name}: ${evidence}`);
  checks.push({ name, passed: true, evidence });
}
const has = (items, text) => items.some(item => item.text === text);
const message = (items, id) => items.find(item => item.id === `message-text-1-${id}`);
await check('Incoming menu offers reply and excludes edit', '04-reply-compose-before.json', items => has(items, '回复') && !has(items, '编辑文字'));
await check('Long press opens an explicitly offline menu', '04-reply-compose-before.json', items => has(items, '离线演示 · 操作仅修改模拟消息'));
await check('Reply composer shows context and cancellation', '04-reply-compose.json', items => has(items, '回复消息') && has(items, '取消回复'));
await check('Reply text is sent once', '06-reply-sent.json', items => items.filter(item => item.text === '回复功能测试').length === 1);
await check('Sent reply contains original-message preview', '06-reply-sent.json', items => items.some(item => item.id?.startsWith('reply-preview-') && item.text.includes('欢迎来到')));
await check('Successful reply clears the input', '06-reply-sent.json', items => items.some(item => item.type === 'TextArea' && item.hint === '发送一条演示消息' && !item.text));
await check('Outgoing text exposes edit', '09-edit-compose-before.json', items => has(items, '编辑文字'));
await check('Edit composer loads existing text', '09-edit-compose.json', items => items.some(item => item.hint === '编辑消息文字' && item.text.startsWith('离线演示使用模拟消息')));
await check('Editing sends the exact replacement text', '11-edit-saved.json', items => message(items, 314572800)?.text === '编辑完成的测试文字');
await check('Edited message has an edit marker', '11-edit-saved.json', items => has(items, '已编辑'));
await check('Cancel edit restores unsent draft', '17-draft-restored.json', items => items.some(item => item.hint === '发送一条演示消息' && item.text === '保留的未发送草稿'));
await check('Forward picker requires a target and lists loaded chats', '19-forward-picker.json', items => has(items, 'Telegram X 研究 · 演示') && items.some(item => item.text === '确认转发' && item.enabled === 'false'));
await check('Forward target is explicit', '20-forward-target.json', items => has(items, '目标：Telegram X 研究 · 演示'));
await check('Forward submission is acknowledged', '21-forward-submitted.json', items => has(items, '转发已提交，可到目标聊天查看发送状态'));
await check('Forwarded text appears in target chat', '23-forwarded-chat.json', items => has(items, 'Telegram X 研究 · 演示') && has(items, '编辑完成的测试文字'));
await check('Forward preserves an origin label', '23-forwarded-chat.json', items => items.some(item => item.text.startsWith('转发自 ')));
await check('Cancel deletion preserves the message', '28-delete-canceled.json', items => !!message(items, 104857600));
await check('Self-only deletion scope is stated', '30-delete-self-scope.json', items => has(items, '仅从你的聊天记录删除此消息。'));
await check('Confirmed self-only deletion removes original', '31-deleted-self.json', items => !message(items, 104857600) && has(items, '消息已删除'));
await check('Reply reports deletion of its original', '31-deleted-self.json', items => items.some(item => item.text.includes('原消息已删除')));
await check('Delete-for-all scope is stated', '34-delete-all-scope.json', items => has(items, '将为所有成员删除此消息。'));
await check('Confirmed delete-for-all removes selected outgoing message', '35-deleted-all.json', items => !message(items, 314572800) && has(items, '消息已删除'));
await check('Both deletions persist on returning to source', '37-delete-persisted.json', items => has(items, '收藏夹 · 演示') && !message(items, 104857600) && !message(items, 314572800) && has(items, '回复功能测试'));
await check('Explicit text copy completes through the system clipboard API', '39-copied.json', items => has(items, '文字已复制'));
await check('Readonly forward failure remains visible for correction', '43-readonly-forward-rejected.json', items => has(items, '目标演示会话不存在或为只读频道') && has(items, '确认转发'));
await check('Dismissal returns from failed forward to the source conversation', '44-readonly-error-closed.json', items => has(items, '收藏夹 · 演示') && !!message(items, 209715200));
const artifacts = JSON.parse((await readFile(path.join(directory, 'tested-artifacts.json'), 'utf8')).replace(/^\uFEFF/, ''));
for (const artifact of artifacts) {
  const bytes = await readFile(path.resolve('dist', artifact.artifact));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), artifact.sha256, 'Evidence must bind the current package');
  artifact.runtimeTested = artifact.artifact.includes('x86_64');
}
await writeFile(path.join(directory, 'validation.json'), JSON.stringify({ testedAtUtc: new Date().toISOString(),
  device: 'HarmonyOS 7 / API 26 / x86_64 phone emulator', mode: 'synthetic offline messages; no Telegram account or network mutations', artifacts, checks }, null, 2));
console.log(`Passed ${checks.length} native UI assertions. ARM64 and real Telegram operations remain untested.`);
