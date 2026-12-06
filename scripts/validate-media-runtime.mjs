// Verify observations captured from the actual emulator; this does not drive UI or log in.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const directory = path.resolve('dist/runtime-tests/media-20261012');
const checks = [];
const walk = node => [node.attributes, ...(node.children ?? []).flatMap(walk)].filter(Boolean);
const snapshot = async name => walk(JSON.parse(await readFile(path.join(directory, `${name}.json`), 'utf8')));
const texts = nodes => nodes.map(node => node.text);
const check = (name, condition, evidence) => { assert.ok(condition, name); checks.push({ name, passed: true, evidence }); };

const chat = await snapshot('71-release-chat');
check('Initial chat exposes both media download controls', chat.filter(n => n.text === '演示下载').length === 2, '71-release-chat.json');
const progressing = await snapshot('72-release-video-progress');
check('Video has real byte progress between 0 and completion', progressing.some(n => n.type === 'Progress' && Number(n.text) > 0 && Number(n.text) < 100), '72-release-video-progress.json');
const beforeCancel = await snapshot('73-release-cancel-before');
check('Progress refresh preserves the cancel button instance', progressing.find(n => n.text === '取消下载')?.accessibilityId === beforeCancel.find(n => n.text === '取消下载')?.accessibilityId, '72-release-video-progress.json + 73-release-cancel-before.json');
const canceled = await snapshot('74-release-canceled-before');
check('Cancel returns to undownloaded state without a play button', !texts(canceled).includes('取消下载') && !texts(canceled).includes('播放视频') && canceled.filter(n => n.text === '演示下载').length === 2, '74-release-canceled-before.json');
const cacheListing = await readFile(path.join(directory, 'cancel-cache-list.txt'), 'utf8');
check('Cancel removes partial and final video files', !cacheListing.includes('.part') && !cacheListing.includes('video-102.mp4') && cacheListing.includes('photo-101.jpg'), 'cancel-cache-list.txt');
check('Retry begins a new download', (await snapshot('75-release-video-retry')).some(n => n.type === 'Progress' && Number(n.text) > 0), '75-release-video-retry.json');
check('JPEG decoder completed', texts(await snapshot('77-release-photo-viewer')).includes('图片已加载'), '77-release-photo-viewer.json');
check('Image zoom reaches 150%', texts(await snapshot('78-release-photo-zoom')).includes('150%'), '78-release-photo-zoom.json');
check('Save cancellation returns without hanging', texts(await snapshot('81-release-save-canceled-before')).includes('已取消保存'), '81-release-save-canceled-before.json');
check('Photo export reports success after copy and size verification', texts(await snapshot('84-release-photo-saved-before')).includes('已保存到所选位置'), '84-release-photo-saved-before.json');
const returned = await snapshot('85-release-scroll-return');
check('Viewer return preserves media location', texts(returned).includes('查看图片') && texts(returned).includes('播放视频'), '85-release-scroll-return.json');
const prepared = await snapshot('86-release-video-prepared');
check('Video accepts sandbox URI and prepares eight seconds', prepared.some(n => n.type === 'Video' && n.text.startsWith('file://')) && texts(prepared).includes('已暂停 · 0.0 / 8.0 秒'), '86-release-video-prepared.json');
check('Playback starts', (await snapshot('87-release-video-start')).some(n => n.text.startsWith('播放中 ·')), '87-release-video-start.json');
const paused = (await snapshot('88-release-video-pause')).find(n => n.text.startsWith('已暂停 ·'))?.text;
const stable = (await snapshot('89-release-video-stable-before')).find(n => n.text.startsWith('已暂停 ·'))?.text;
check('Playback advanced and remains paused', paused === stable && /^已暂停 · [1-7]\.0 \/ 8\.0 秒$/.test(paused ?? ''), '88-release-video-pause.json + 89-release-video-stable-before.json');
check('Restart seeks back to the beginning', texts(await snapshot('90-release-restart')).includes('播放中 · 0.0 / 8.0 秒'), '90-release-restart.json');
check('Backgrounding pauses before completion', (await snapshot('92-release-background-return-before')).some(n => /^已暂停 · [1-7]\.0 \/ 8\.0 秒$/.test(n.text)), '92-release-background-return-before.json');
check('Video export reports success after copy and size verification', texts(await snapshot('95-release-video-saved-before')).includes('已保存到所选位置'), '95-release-video-saved-before.json');
for (const [filename, expected] of [
  ['photo-101.jpg', '8143e8cfe331b2300ee660062ce67b963fdb277c23f7501c9e8b99b9c8426ad6'],
  ['video-102.mp4', '9b418561796ab976fa448f7981ff717dd59cdf7008f1f75885caebab156be6d6']
]) {
  const bytes = await readFile(path.join(directory, 'final-cache', filename));
  check(`Downloaded ${filename} SHA-256 matches fixture`, createHash('sha256').update(bytes).digest('hex') === expected, `final-cache/${filename}`);
}
const manifest = JSON.parse(await readFile('dist/Harmogram-0.3.0-x86_64-demo-unsigned.manifest.json', 'utf8'));
const hap = await readFile(path.join('dist', manifest.artifact));
assert.equal(createHash('sha256').update(hap).digest('hex'), manifest.sha256);
await writeFile(path.join(directory, 'validation.json'), JSON.stringify({
  testedAtUtc: new Date().toISOString(), artifact: manifest.artifact, sha256: manifest.sha256,
  device: 'HarmonyOS 7.0.0.107 SP8 / API 26 / x86_64 / 127.0.0.1:5555',
  mode: 'Offline fixtures with real sandbox I/O, ArkUI image decoder, native Video and system file picker',
  checks, observations: ['Moving video frames visually observed; screenshots displayed during testing.',
    'System framework errors remain in final-app-errors.log; no claim that the log is empty.',
    'Export copy size was verified inside the app; exported Documents SHA-256 was not retrieved.'],
  untested: ['Real Telegram login and network media download', 'Physical devices', 'Audio, HEVC, HDR and large files',
    'Pinch gesture and arbitrary slider seeking', 'Background download continuity and media upload']
}, null, 2) + '\n');
console.log(`${checks.length} emulator media assertions passed; report bound to ${manifest.sha256}.`);
