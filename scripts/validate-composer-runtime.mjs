import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const directory = path.resolve(process.argv[2] || 'dist/runtime-tests/composer-0.7.0-20261013');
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
const input = items => items.find(item => item.type === 'TextArea' && item.hint === '发送一条演示消息');
const failedText = '这是一条发送失败的演示消息，可长按重试。';
await check('Unsent text appears in the conversation preview', '04-draft-list.json', items => has(items, '草稿：未发送的草稿测试'));
await check('Failed message exposes its error', '05-retry-chat.json', items => items.some(item => item.text?.includes('离线演示：模拟网络中断')));
await check('Failed message exposes an explicit retry action', '06-failed-menu.json', items => has(items, '重试发送'));
await check('Retry submission is acknowledged', '07-retried.json', items => has(items, '重试已提交，可在气泡查看发送状态'));
await check('Retry replaces the failed message identity', '08-retry-settled-before.json', items => !items.some(item => item.id === 'message-text-4-629145600') && items.some(item => item.id?.startsWith('message-text-4-') && item.text === failedText));
await check('Retried body appears once without its failure error', '08-retry-settled-before.json', items => items.filter(item => item.text === failedText).length === 1 && !items.some(item => item.text?.includes('离线演示：模拟网络中断')));
await check('Retried message reaches sent state', '08-retry-settled-before.json', items => has(items, '已发送'));
await check('Returning to a chat restores its unsent text', '10-draft-restored.json', items => input(items)?.text === '未发送的草稿测试');
await check('Reply preserves the existing draft', '12-reply-with-draft.json', items => has(items, '回复消息') && input(items)?.text === '未发送的草稿测试');
await check('Another chat has an independent empty draft', '14-other-chat.json', items => has(items, '周末计划 · 演示') && input(items)?.text === '');
await check('Reply target survives a conversation round trip', '16-reply-restored.json', items => has(items, '回复消息') && has(items, '取消回复') && items.some(item => item.text?.includes('欢迎来到')));
await check('Reply draft text survives a conversation round trip', '16-reply-restored.json', items => input(items)?.text === '未发送的草稿测试');
await check('Canceling a reply preserves its text', '17-reply-canceled.json', items => !has(items, '取消回复') && input(items)?.text === '未发送的草稿测试');
await check('Sending the restored draft clears the composer', '19-sent-settled-before.json', items => input(items)?.text === '');
await check('Sending the restored draft creates one message', '19-sent-settled-before.json', items => items.filter(item => item.id?.startsWith('message-text-1-') && item.text === '未发送的草稿测试').length === 1);
await check('Successful send removes the draft preview', '20-no-draft-list.json', items => !has(items, '草稿：未发送的草稿测试') && has(items, '未发送的草稿测试'));
const artifacts = JSON.parse((await readFile(path.join(directory, 'tested-artifacts.json'), 'utf8')).replace(/^\uFEFF/, ''));
for (const artifact of artifacts) {
  const bytes = await readFile(path.resolve('dist', artifact.artifact));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), artifact.sha256, 'Evidence must bind the current package');
  artifact.runtimeTested = artifact.artifact.includes('x86_64');
}
await writeFile(path.join(directory, 'validation.json'), JSON.stringify({ testedAtUtc: new Date().toISOString(),
  device: 'HarmonyOS 7 / API 26 / x86_64 phone emulator', mode: 'synthetic offline draft and retry; no Telegram account or network mutations', artifacts, checks }, null, 2));
console.log(`Passed ${checks.length} native composer UI assertions. ARM64, cloud drafts and real retries remain untested.`);
