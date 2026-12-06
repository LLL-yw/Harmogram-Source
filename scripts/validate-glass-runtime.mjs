// Assertions over actual UI dumps, not a second implementation of the interface.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const directory = path.resolve('dist/runtime-tests/glass-20261012');
const checks = [];
const walk = node => [node.attributes, ...(node.children ?? []).flatMap(walk)].filter(Boolean);
const snapshot = async name => walk(JSON.parse(await readFile(path.join(directory, `${name}.json`), 'utf8')));
const texts = nodes => nodes.map(node => node.text);
const check = (name, condition, evidence) => { assert.ok(condition, name); checks.push({ name, passed: true, evidence }); };
const bounds = node => (node?.bounds.match(/\d+/g) ?? []).map(Number);
const time = nodes => Number(nodes.find(n => n.id === 'video-status')?.text.match(/· ([\d.]+) \/ /)?.[1]);
check('Welcome and demo entry render', texts(await snapshot('40-release-welcome-before')).includes('体验离线演示'), '40-release-welcome-before.json');
const materialProbe = await readFile(path.join(directory, 'material-probe.log'), 'utf8');
check('Device reports native immersive material support', materialProbe.includes('nativeMaterial=true'), 'material-probe.log');
check('Application immersive configuration is enabled', materialProbe.includes('state=1'), 'material-probe.log');
const ready = await snapshot('44-release-player');
check('Local video prepares eight seconds', texts(ready).includes('已暂停 · 0.0 / 8.0 秒'), '44-release-player.json');
check('Custom timeline is present', ready.some(n => n.id === 'video-seek' && n.type === 'Slider'), '44-release-player.json');
check('Play changes player state', (await snapshot('45-release-playing')).some(n => n.text.startsWith('播放中 ·')), '45-release-playing.json');
const paused = await snapshot('46-release-paused');
check('Pause retains an advanced position', time(paused) > 0 && time(paused) < 8, '46-release-paused.json');
const sought = await snapshot('48-release-seek-settled-before');
check('Custom seek jumps forward while paused', time(sought) > time(paused) && time(sought) >= 3 && time(sought) <= 6, '48-release-seek-settled-before.json');
const immersive = await snapshot('49-release-immersive');
check('Immersive mode hides controls and retains video', !immersive.some(n => n.type === 'Slider') && texts(immersive).includes('显示控制') && immersive.some(n => n.type === 'Video'), '49-release-immersive.json');
check('Controls restore without losing position', time(await snapshot('50-release-controls')) === time(sought), '50-release-controls.json');
const landscape = await snapshot('52-release-landscape-settled-before');
const landscapeBounds = bounds(landscape.find(n => n.type === 'Video'));
check('Landscape creates a wide video viewport', landscapeBounds[2] - landscapeBounds[0] > landscapeBounds[3] - landscapeBounds[1] && texts(landscape).includes('竖屏'), '52-release-landscape-settled-before.json');
const portrait = await snapshot('53-release-portrait');
const portraitBounds = bounds(portrait.find(n => n.type === 'Video'));
check('Portrait restores tall viewport and position', portraitBounds[3] - portraitBounds[1] > portraitBounds[2] - portraitBounds[0] && time(portrait) === time(sought), '53-release-portrait.json');
check('Restart seeks to beginning', texts(await snapshot('54-release-restart')).includes('播放中 · 0.0 / 8.0 秒'), '54-release-restart.json');
check('Background pauses before clip ends', time(await snapshot('56-release-background-paused-before')) > 0 && time(await snapshot('56-release-background-paused-before')) < 8 && texts(await snapshot('56-release-background-paused-before')).some(t => t.startsWith('已暂停 ·')), '56-release-background-paused-before.json');
check('Cancel save returns to viewer', texts(await snapshot('58-release-save-cancel')).includes('已取消保存'), '58-release-save-cancel.json');
check('Viewer closes back to media chat', texts(await snapshot('59-release-chat-return')).includes('播放视频'), '59-release-chat-return.json');
check('Photo decoder completes', texts(await snapshot('61-release-photo-viewer')).includes('图片已加载'), '61-release-photo-viewer.json');
check('Photo zoom reaches 150%', texts(await snapshot('62-release-photo-zoom')).includes('150%'), '62-release-photo-zoom.json');
check('Document export succeeds', texts(await snapshot('65-release-photo-saved-before')).includes('已保存到所选位置'), '65-release-photo-saved-before.json');
const keyboard = await snapshot('67-release-keyboard-before');
const keyboardInput = keyboard.find(n => n.type === 'TextInput' && n.hint === '发送一条演示消息');
const title = keyboard.find(n => n.text === '鸿蒙开发交流 · 演示');
check('Keyboard retains header and editable composer', title?.visible === 'true' && keyboardInput?.text === '玻璃界面测试' && bounds(title)[1] >= 132, '67-release-keyboard-before.json');
const sent = await snapshot('68-release-send');
check('Chinese demo message sends once and clears composer', sent.filter(n => n.text === '玻璃界面测试').length === 1 && texts(sent).includes('已发送') && sent.find(n => n.type === 'TextInput' && n.hint === '发送一条演示消息')?.text === '', '68-release-send.json');
const closed = await snapshot('69-release-keyboard-closed');
check('Composer returns to bottom after keyboard closes', bounds(closed.find(n => n.type === 'TextInput' && n.hint === '发送一条演示消息'))[1] > bounds(keyboardInput)[1], '69-release-keyboard-closed.json');
const manifest = JSON.parse(await readFile('dist/Harmogram-0.4.0-x86_64-demo-unsigned.manifest.json', 'utf8'));
assert.equal(createHash('sha256').update(await readFile(path.join('dist', manifest.artifact))).digest('hex'), manifest.sha256);
assert.equal(manifest.moduleJson.app.targetAPIVersion, 260000026);
await writeFile(path.join(directory, 'validation.json'), JSON.stringify({ testedAtUtc: new Date().toISOString(),
  artifact: manifest.artifact, sha256: manifest.sha256, device: 'HarmonyOS 7 / API 26 / x86_64 emulator',
  checks, screenshots: ['welcome.png', 'player.png'],
  scope: 'Native capability/configuration probe plus real UI and offline media interactions; no real Telegram account',
  untested: ['Physical MatePad/Mate devices', 'HarmonyOS 6.1 fallback runtime', 'GPU frame time, thermal or power measurements', 'Real Telegram network media']
}, null, 2) + '\n');
console.log(`${checks.length} glass/player runtime assertions passed; report bound to ${manifest.sha256}.`);
