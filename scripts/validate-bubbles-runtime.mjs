// Check measured ArkUI bounds from real emulator interactions.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const directory = path.resolve('dist/runtime-tests/bubbles-20261012');
const walk = node => [node.attributes, ...(node.children ?? []).flatMap(walk)].filter(Boolean);
const snapshot = async name => walk(JSON.parse(await readFile(path.join(directory, `${name}.json`), 'utf8')));
const checks = [];
const check = (name, condition, evidence) => { assert.ok(condition, name); checks.push({ name, passed: true, evidence }); };
const rect = node => {
  assert.ok(node?.bounds, 'Expected a rendered node');
  const [left, top, right, bottom] = node.bounds.match(/\d+/g).map(Number);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
};
const message = (nodes, text) => {
  const node = nodes.find(n => n.id.startsWith('message-text-') && n.text === text);
  assert.ok(node, `Message missing: ${text}`);
  const suffix = node.id.slice('message-text-'.length);
  return { text: rect(node), bubble: rect(nodes.find(n => n.id === `message-bubble-${suffix}`)),
    meta: rect(nodes.find(n => n.id === `message-meta-${suffix}`)) };
};
const inside = (outer, inner) => inner.left >= outer.left && inner.right <= outer.right &&
  inner.top >= outer.top && inner.bottom <= outer.bottom;

const chat = await snapshot('10-keyboard-closed');
const short = message(chat, '好');
const medium = message(chat, '收到，稍后联系你。');
const longText = '这是一条较长的测试消息，用来检查气泡达到最大宽度之后是否能够自然换行，并且随着行数增加高度。时间和发送状态应该保留在右下角，文字不能超出边界，也不能被省略。';
const long = message(chat, longText);
// This mirror's 540 dpi means one vp is 3.375 pixels. Allow rounding at the cap.
const density = 540 / 160;
check('Short, medium and long messages have increasing bubble widths', short.bubble.width < medium.bubble.width && medium.bubble.width < long.bubble.width, '10-keyboard-closed.json');
check('Single-character bubble shrinks below half the long bubble width', short.bubble.width < long.bubble.width / 2, '10-keyboard-closed.json');
check('Long text is complete and wraps to at least three lines', long.text.height >= short.text.height * 3, '10-keyboard-closed.json');
check('Long bubble grows vertically with its text', long.bubble.height > medium.bubble.height && short.bubble.height === medium.bubble.height, '10-keyboard-closed.json');
check('Outgoing bubbles retain a common right edge', short.bubble.right === medium.bubble.right && medium.bubble.right === long.bubble.right, '10-keyboard-closed.json');
const incoming = message(chat, '欢迎来到 Harmogram 的离线演示。');
check('Incoming bubble stays on the left', incoming.bubble.left < long.bubble.left, '10-keyboard-closed.json');
check('Text and footer fit every fully visible bubble', [short, medium, long, incoming].every(m => inside(m.bubble, m.text) && inside(m.bubble, m.meta) && m.meta.top > m.text.bottom), '10-keyboard-closed.json');
check('Short bubble preserves enough room for time and sending status', short.bubble.width > short.meta.width && short.meta.right === long.meta.right, '10-keyboard-closed.json');
check('Phone bubbles stay within 290 vp cap', [short, medium, long, incoming].every(m => m.bubble.width <= 290 * density + 1), '10-keyboard-closed.json');

const linkNodes = await snapshot('12-link-sent');
const link = 'https://example.com/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const linkText = linkNodes.find(n => n.id.startsWith('message-text-') && n.text.startsWith(link))?.text;
const linked = message(linkNodes, linkText);
check('Unbroken long link wraps within its bubble', linked.text.height > short.text.height && inside(linked.bubble, linked.text) && linked.bubble.width <= 290 * density + 1, '12-link-sent.json');

const emojiNodes = await snapshot('22-emoji-sent');
const emojiText = '你好 👋🌟🙂🚀';
const emoji = message(emojiNodes, emojiText);
check('UTF-8 emoji message is preserved and appears once', emojiNodes.filter(n => n.text === emojiText).length === 1, '22-emoji-sent.json');
check('Emoji bubble measures content and keeps footer inside', emoji.bubble.width < long.bubble.width && inside(emoji.bubble, emoji.text) && inside(emoji.bubble, emoji.meta), '22-emoji-sent.json');
check('Sending clears the composer', emojiNodes.find(n => n.type === 'TextInput' && n.hint === '发送一条演示消息')?.text === '', '22-emoji-sent.json');

const mediaNodes = await snapshot('22-emoji-sent');
for (const [id, caption, action] of [
  ['419430400', '图片样例：下载后点击查看，可缩放并保存到文件。', '查看图片'],
  ['524288000', '视频样例：8 秒动态测试画面，可播放、暂停和保存。', '播放视频']
]) {
  const bubble = rect(mediaNodes.find(n => n.id === `message-bubble-2-${id}`));
  const text = rect(mediaNodes.find(n => n.text === caption));
  const button = rect(mediaNodes.find(n => n.text === action));
  check(`${action} card retains bounded caption and action`, bubble.width <= 290 * density + 1 &&
    text.left >= bubble.left && text.right <= bubble.right && button.left >= bubble.left && button.right <= bubble.right,
  '22-emoji-sent.json');
}
check('Photo opens and decodes from the resized media bubble', (await snapshot('16-photo-open')).some(n => n.text === '图片已加载'), '16-photo-open.json');
check('Video opens and prepares eight seconds from the resized media bubble', (await snapshot('19-video-open')).some(n => n.text === '已暂停 · 0.0 / 8.0 秒'), '19-video-open.json');

const artifacts = [];
for (const abi of ['x86_64-demo', 'arm64']) {
  const manifest = JSON.parse(await readFile(`dist/Harmogram-0.4.1-${abi}-unsigned.manifest.json`, 'utf8'));
  assert.equal(createHash('sha256').update(await readFile(path.join('dist', manifest.artifact))).digest('hex'), manifest.sha256);
  assert.equal(manifest.moduleJson.app.versionName, '0.4.1');
  artifacts.push({ artifact: manifest.artifact, sha256: manifest.sha256, bytes: manifest.bytes,
    signed: manifest.signed, runtimeTested: abi === 'x86_64-demo' });
}
await writeFile(path.join(directory, 'validation.json'), JSON.stringify({ testedAtUtc: new Date().toISOString(), artifacts,
  device: 'HarmonyOS 7 / API 26 / x86_64 phone emulator, 1320×2848, 540 dpi', checks,
  measuredVp: { short: short.bubble.width / density, medium: medium.bubble.width / density, long: long.bubble.width / density },
  screenshots: ['bubbles.png', 'emoji-media.png'],
  scope: 'Offline UI bounds, real UTF-8 input, and media entry regression; media caches from earlier tests reused',
  inputNote: 'Windows HDC direct emoji arguments became question marks in attempt 11/12; successful UTF-8 guest input recorded in 21/22',
  untested: ['Physical phone and tablet', 'HarmonyOS 6.1', 'Changed system font scaling', 'Real Telegram groups and network']
}, null, 2) + '\n');
console.log(`${checks.length} adaptive bubble runtime assertions passed.`);
