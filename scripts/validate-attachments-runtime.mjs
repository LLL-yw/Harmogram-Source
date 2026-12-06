import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const directory = path.resolve(process.argv[2] || 'dist/runtime-tests/attachments-0.8.0-20261013');
const checks = [];
async function nodes(name) {
  const root = JSON.parse((await readFile(path.join(directory, name), 'utf8')).replace(/^\uFEFF/, ''));
  const output = [];
  const walk = node => { if (node.attributes?.visible === 'true') output.push(node.attributes); for (const child of node.children || []) walk(child); };
  walk(root); assert.ok(output.length, `Empty evidence: ${name}`); return output;
}
async function check(name, evidence, predicate) { assert.ok(predicate(await nodes(evidence)), `${name}: ${evidence}`); checks.push({ name, passed: true, evidence }); }
const has = (items, text) => items.some(item => item.text === text);
const caption = items => items.find(item => item.type === 'TextArea' && item.hint?.startsWith('添加说明'));
const composer = items => items.find(item => item.type === 'TextArea');
const attachment = items => items.find(item => item.id === 'attachment-name');
await check('Attachment menu exposes all supported kinds', '05-picker.json', items => ['选图片', '选视频', '选文件'].every(text => has(items, text)));
await check('Synthetic send samples are explicitly labeled', '05-picker.json', items => has(items, '演示素材仅在本地模拟发送'));
await check('Photo is prepared and caption can be empty', '07-photo-ready.json', items => attachment(items)?.text === 'demo-photo.jpg' && caption(items)?.text === '' && items.some(item => item.text === '发送' && item.enabled === 'true'));
await check('Photo input has the actual caption', '08-caption-before.json', items => caption(items)?.text === '图片说明测试');
await check('Another chat has no attachment or caption from the first', '12-other-chat.json', items => !attachment(items) && composer(items)?.text === '' && has(items, '周末计划 · 演示'));
await check('Attachment survives a conversation round trip', '14-attachment-restored.json', items => attachment(items)?.text === 'demo-photo.jpg');
await check('Caption and reply survive with the attachment', '14-attachment-restored.json', items => caption(items)?.text === '图片说明测试' && has(items, '取消回复'));
await check('Accepted media clears the selected attachment', '15-photo-submitted.json', items => !attachment(items));
await check('Accepted photo clears caption and reply input', '16-photo-uploaded.json', items => composer(items)?.text === '' && !has(items, '取消回复'));
await check('Synthetic upload exposes bounded progress and pending state', '15-photo-submitted.json', items => items.some(item => /^演示上传 \d{1,2}%/.test(item.text)) && has(items, '发送中'));
await check('Photo caption is sent exactly once', '16-photo-uploaded.json', items => items.filter(item => item.id?.startsWith('message-text-1-') && item.text === '图片说明测试').length === 1);
await check('Photo contains its original reply preview', '16-photo-uploaded.json', items => items.some(item => item.id?.startsWith('reply-preview-') && item.text.includes('欢迎来到')));
await check('Photo has upload completion and a preview action', '16-photo-uploaded.json', items => items.some(item => item.text?.startsWith('已上传')) && has(items, '查看图片'));
await check('Sent photo actually decodes in the viewer', '18-photo-decoded.json', items => has(items, '图片已加载') && has(items, '图片预览'));
await check('Video is prepared with an empty-caption send action', '22-video-ready.json', items => attachment(items)?.text === 'demo-video.mp4' && caption(items)?.text === '' && items.some(item => item.text === '发送' && item.enabled === 'true'));
await check('Accepted video clears the selected attachment', '23-video-submitted.json', items => !attachment(items));
await check('Video message has an eight-second playable file', '24-video-visible.json', items => has(items, '8 秒') && has(items, '播放视频'));
await check('Sent video actually prepares in the native player', '26-video-prepared.json', items => has(items, '视频播放') && has(items, '已暂停 · 0.0 / 8.0 秒'));
await check('Sent video plays and its position advances', '26-progressed.json', items => items.some(item => /^播放中 · [1-7]\.\d \/ 8\.0 秒$/.test(item.text)) && has(items, '暂停'));
await check('Sent video pauses after playback', '26-paused.json', items => items.some(item => /^已暂停 · [1-7]\.\d \/ 8\.0 秒$/.test(item.text)) && has(items, '播放'));
await check('A document displays its actual name before sending', '30-document-ready.json', items => attachment(items)?.text === 'demo-document.txt');
await check('Removing the document clears attachment selection', '31-removed.json', items => !attachment(items) && !has(items, '移除附件'));
await check('The document can be selected again after removal', '34-document-ready-again.json', items => attachment(items)?.text === 'demo-document.txt');
await check('Accepted document clears composer state', '35-document-submitted.json', items => !attachment(items) && composer(items)?.text === '');
await check('Document message has a file name and save action', '36-document-visible.json', items => has(items, 'demo-document.txt') && has(items, '保存文件'));
// The system picker is an embedded sheet and can inherit the calling bundle name.
const documentPicker = items => has(items, '浏览') && has(items, '最近') && items.some(item => /^已选 \(/.test(item.text)) && has(items, '完成');
await check('Document export opens a system file picker', '38-save-system-before.json', items => items.some(item => item.text?.startsWith('将文件保存至')) && items.some(item => item.type === 'TextInput' && item.text?.endsWith('-demo-document.txt')) && has(items, 'Documents'));
await check('Canceling export returns to the same chat', '39-save-canceled.json', items => has(items, '收藏夹 · 演示') && has(items, '已取消保存文件'));
await check('Image selection opens a system picker', '42-photo-system-before.json', items => has(items, '所有图片') && has(items, '所有相册') && has(items, '仅可访问所选图片'));
await check('Image picker cancellation preserves the chat', '43-photo-canceled.json', items => has(items, '收藏夹 · 演示') && !attachment(items));
await check('Video selection opens a system picker', '46-video-system-before.json', items => has(items, '所有视频') && has(items, '所有相册') && has(items, '仅可访问所选视频'));
await check('Video picker cancellation preserves the chat', '47-video-canceled.json', items => has(items, '收藏夹 · 演示') && !attachment(items));
await check('File selection opens a system picker', '50-document-system-before.json', documentPicker);
await check('File picker cancellation preserves the chat', '51-document-canceled.json', items => has(items, '收藏夹 · 演示') && !attachment(items));
const roundTrip = JSON.parse((await readFile(path.join(directory, 'file-round-trip.json'), 'utf8')).replace(/^\uFEFF/, ''));
assert.match(roundTrip.exportedName, /^\d+-demo-document\.txt$/);
await check('Document export writes to the chosen folder', '55-export-saved.json', items => has(items, '文件已保存到所选位置') && has(items, '收藏夹 · 演示'));
await check('Exported document is listed by the system picker', '63-import-files-before.json', items => has(items, roundTrip.exportedName) && has(items, '129 B'));
await check('System-selected document is prepared in the app', '65-import-ready.json', items => attachment(items)?.text === roundTrip.exportedName && has(items, '文件 · 129 B') && caption(items)?.text === '');
await check('Sending an imported document clears attachment and input', '66-import-sent.json', items => !attachment(items) && composer(items)?.text === '');
await check('Imported document finishes upload exactly once', '67-import-uploaded.json', items => {
  const names = items.filter(item => item.text === roundTrip.exportedName);
  if (names.length !== 1) return false;
  const bubble = items.find(item => item.id?.startsWith('message-bubble-1-') && names[0].hierarchy?.startsWith(`${item.hierarchy},`));
  if (!bubble) return false;
  const children = items.filter(item => item.hierarchy?.startsWith(`${bubble.hierarchy},`));
  return children.some(item => item.text?.startsWith('已上传')) && has(children, '已发送');
});
const originalBytes = await readFile('entry/src/main/resources/rawfile/media-demo/document.txt');
const importedBytes = await readFile(path.join(directory, 'imported-document.txt'));
assert.equal(roundTrip.bytes, 129);
assert.deepEqual(importedBytes, originalBytes, 'Actual export/import bytes must match the fixture');
assert.equal(createHash('sha256').update(importedBytes).digest('hex'), roundTrip.importedSha256);
assert.equal(roundTrip.importedSha256, roundTrip.originalSha256);
checks.push({ name: 'Exported and re-imported file contents match SHA-256', passed: true, evidence: 'file-round-trip.json' });
const artifacts = JSON.parse((await readFile(path.join(directory, 'tested-artifacts.json'), 'utf8')).replace(/^\uFEFF/, ''));
for (const artifact of artifacts) {
  const bytes = await readFile(path.resolve('dist', artifact.artifact));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), artifact.sha256, 'Evidence must bind the current package');
  artifact.runtimeTested = artifact.artifact.includes('x86_64');
}
await writeFile(path.join(directory, 'validation.json'), JSON.stringify({ testedAtUtc: new Date().toISOString(),
  device: 'HarmonyOS 7 / API 26 / x86_64 phone emulator', mode: 'synthetic offline sends and upload progress; local fixture files; no Telegram account or network mutations', artifacts, checks }, null, 2));
console.log(`Passed ${checks.length} native attachment UI assertions. ARM64 and real network uploads remain untested.`);
