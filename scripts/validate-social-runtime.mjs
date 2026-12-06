// Assertions against real native UI dumps. These are offline flows, never live-account RPC claims.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const directory = path.resolve(process.argv[2] ?? 'dist/runtime-tests/social-20261013-final');
const checks = [];
const pendingChecks = [];
const walk = node => [node.attributes, ...(node.children ?? []).flatMap(walk)].filter(Boolean);
const nodes = async name => walk(JSON.parse(await readFile(path.join(directory, `${name}.json`), 'utf8')));
const check = (name, value, evidence) => { assert.ok(value, name); checks.push({ name, passed: true, evidence }); };
const has = (snapshot, text) => snapshot.some(node => node.text === text);
const bounds = node => (node?.bounds.match(/\d+/g) ?? []).map(Number);

const list = await nodes('41-final-demo');
check('Group creation and scanner entries are available', has(list, '扫码加好友') && has(list, '创建群聊'), '41-final-demo.json');
check('System QR camera UI opens', has(await nodes('43-final-camera'), '扫描二维码'), '43-final-camera.json');
const album = await nodes('45-final-album-settled-before');
if (has(album, '所有图片') && has(album, '没有照片和视频')) {
  check('System scanner album picker opens', true, '45-final-album-settled-before.json');
} else {
  assert.ok(has(album, '扫描二维码') && has(album, '图库'), 'The unresolved scanner album state must be evidenced');
  pendingChecks.push({ name: 'System scanner album picker opens', passed: false, status: 'pending',
    evidence: '45-final-album-settled-before.json', reason: 'Camera UI and album control exist, but automated taps did not open the picker on this emulator; this is not counted as passed.' });
}
const canceled = await nodes('47-final-scan-cancel');
check('Cancel scanner restores an enabled app', !has(canceled, '处理中…') && canceled.some(node => node.text === '演示联系人码' && node.enabled === 'true'), '47-final-scan-cancel.json');
check('Offline scan results are explicitly synthetic', has(canceled, '以下入口模拟扫码结果，仅演示后续流程。'), '47-final-scan-cancel.json');
const preview = await nodes('48-final-user-preview');
check('QR user opens profile before adding a contact', has(preview, '@alice_demo') && has(preview, '确认添加联系人') && !has(preview, '已在 Telegram 联系人中'), '48-final-user-preview.json');
const added = await nodes('49-final-added');
check('Contact is added only after confirmation', has(added, '已添加联系人') && has(added, '已在 Telegram 联系人中') && !has(added, '确认添加联系人'), '49-final-added.json');
const qr = await nodes('51-final-my-qr');
check('My QR renders with temporary link and expiry', qr.some(node => node.type === 'QRCode') && has(qr, 'https://t.me/contact/harmogram-me-demo') && qr.some(node => node.text.startsWith('有效至 ')), '51-final-my-qr.json');
const invited = await nodes('53-final-invite-preview');
check('Group invitation requires a separate confirmation', has(invited, '3 位成员') && has(invited, '确认加入群'), '53-final-invite-preview.json');
const joined = await nodes('54-final-group-joined');
check('Joining opens the group with member count', has(joined, '3 位成员 · 离线演示') && has(joined, '已加入'), '54-final-group-joined.json');
check('Group incoming messages show names and avatars', has(joined, '阿明') && has(joined, '阿') && has(joined, '小'), '54-final-group-joined.json');
const members = await nodes('56-final-members');
check('Member list includes usernames, owner and member roles', has(members, '群主 · @harmogram_me') && has(members, '成员 · @alice_demo') && has(members, '成员 · @bob_demo'), '56-final-members.json');
const draft = await nodes('58-final-mention-restored-before');
const composer = node => ['TextInput', 'TextArea'].includes(node.type);
check('Member mention inserts into the original group composer', draft.some(node => composer(node) && node.text.trim() === '@alice_demo') && has(draft, '群资料'), '58-final-mention-restored-before.json');
check('Closing member picker restores the prior video row position',
  JSON.stringify(bounds(joined.find(node => node.text === '视频样例：8 秒动态测试画面，可播放、暂停和保存。'))) ===
  JSON.stringify(bounds(draft.find(node => node.text === '视频样例：8 秒动态测试画面，可播放、暂停和保存。'))), '54-final-group-joined.json, 58-final-mention-restored-before.json');
const sent = await nodes('59-final-mention-sent');
check('Mention sends once and clears the input', sent.filter(node => node.type === 'Text' && node.text.trim() === '@alice_demo').length === 1 &&
  sent.some(node => composer(node) && node.text === '') && has(sent, '已发送'), '59-final-mention-sent.json');
check('Group title saves and updates visible profile', has(await nodes('65-final-title-saved'), 'Harmogram 测试群') && has(await nodes('65-final-title-saved'), '群资料已保存'), '65-final-title-saved.json');
check('Text permission toggles off', has(await nodes('67-final-permission-disabled'), '允许普通成员发送文本'), '67-final-permission-disabled.json');
check('Text permission toggles back on', has(await nodes('68-final-permission-restored'), '禁止普通成员发送文本'), '68-final-permission-restored.json');
check('Invite QR remains rendered after generation', (await nodes('69-final-invite-code')).some(node => node.type === 'QRCode') && has(await nodes('69-final-invite-code'), 'https://t.me/+harmogram-demo'), '69-final-invite-code.json');
check('Invitation privacy failures are explicit', has(await nodes('72-final-invite-failure'), '1 位联系人因隐私或其他限制未能加入'), '72-final-invite-failure.json');
const confirm = await nodes('75-final-remove-confirm');
check('First removal tap requires confirmation and retains member', has(confirm, '确认移出') && has(confirm, '成员 · @alice_demo'), '75-final-remove-confirm.json');
const removed = await nodes('76-final-member-removed');
check('Confirmed removal removes the member', has(removed, '成员已移出') && !has(removed, '成员 · @alice_demo'), '76-final-member-removed.json');
check('Removal updates group member count', has(await nodes('77-final-count-updated'), '群聊 · 2 位成员 · 群主'), '77-final-count-updated.json');
const readonly = await nodes('80-final-readonly');
check('Readonly channel disables composer and send', readonly.some(node => composer(node) && node.hint === '该频道仅管理员可发消息' && node.enabled === 'false') &&
  readonly.some(node => node.text === '发送' && node.enabled === 'false'), '80-final-readonly.json');
check('Create picker uses contacts instead of raw user IDs', has(await nodes('86-final-create-contact-two'), '已选择 2 位联系人') && has(await nodes('86-final-create-contact-two'), '小雨 林'), '86-final-create-contact-two.json');
const created = await nodes('87-final-created');
check('Created group opens with partial failure notice', has(created, '我的测试群') && has(created, '2 位成员 · 离线演示') &&
  has(created, '群已创建，1 位联系人因隐私或其他限制未能加入'), '87-final-created.json');
const newSent = await nodes('89-final-new-group-sent');
check('New group can send text immediately', newSent.filter(node => node.text === '新群消息测试').length === 1 && has(newSent, '已发送'), '89-final-new-group-sent.json');
check('Negative anonymous sender chat resolves its channel title', has(await nodes('94-final-anonymous-visible-before'), '频道管理员 · 演示'), '94-final-anonymous-visible-before.json');

const artifacts = [];
const version = process.argv[3] || '0.5.0';
assert.match(version, /^\d+\.\d+\.\d+$/);
for (const target of ['x86_64-demo', 'arm64']) {
  const manifest = JSON.parse(await readFile(`dist/Harmogram-${version}-${target}-unsigned.manifest.json`, 'utf8'));
  assert.equal(createHash('sha256').update(await readFile(path.join('dist', manifest.artifact))).digest('hex'), manifest.sha256);
  assert.equal(manifest.moduleJson.app.versionName, version);
  artifacts.push({ artifact: manifest.artifact, sha256: manifest.sha256, bytes: manifest.bytes, tdlibIncluded: manifest.tdlibIncluded, runtimeTested: target === 'x86_64-demo' });
}
await writeFile(path.join(directory, 'validation.json'), JSON.stringify({ testedAtUtc: new Date().toISOString(), artifacts,
  device: 'HarmonyOS 7 / API 26 / x86_64 phone emulator', checks, pendingChecks, screenshots: ['contact.png', 'group.png', 'my-qr.png', 'anonymous.png'],
  scope: 'Real system camera UI and cancellation; album opening is counted only when observed and otherwise remains pending; synthetic Telegram links, groups, contacts and permissions',
  untested: ['Physical camera QR recognition', 'Album image recognition; gallery was empty', 'Live Telegram accounts and RPCs',
    'Live user avatar downloads', 'HarmonyOS 6.1 and physical tablets', 'Forum topic UI and advanced administrator role editing'],
  discardedProbe: version === '0.5.0' ? 'Attempt 10 used generateBarcode for image decode testing; the emulator rejected generation. This dependency was removed from final demo.' : undefined
}, null, 2) + '\n');
console.log(`${checks.length} social/scanner UI assertions passed; ${pendingChecks.length} pending. Final package hashes verified.`);
