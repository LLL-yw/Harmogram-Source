import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRelease, jsonFile, sha256, nodeText, layoutFile } from './release-validation.mjs';
const music = 'dist/runtime-tests/music-0.14.0-final-run3', modes = 'dist/runtime-tests/music-modes-0.14.0-final-run4';
const text = (file, id) => nodeText(modes, file, id);
await validateRelease({ version: '0.14.0', versionCode: 15, coreCount: 188, schemaSites: 128,
  runtime: [{ key: 'modes', directory: modes, count: 16 }, { key: 'music', directory: music, count: 24 }],
  scope: 'Actual AAC single/list completion loops, shuffle history, queue mutations, OS loop button/state and baseline AVSession regression passed',
  extra: { device: 'HarmonyOS 7 / API 26 / x86_64 / HDC 127.0.0.1:5557 / 1320x2848 / density 1.5',
    actualLocalAacPlaybackTested: true, systemControlCenterTested: ['play', 'pause', 'next', 'previous', 'loop mode'],
    physicalHeadsetTested: false, lockScreenTested: false, longTermBackgroundTested: false,
    queuePersistence: 'process only', syntheticOnly: ['Telegram account/chat/audio-message metadata and download routing'],
    historicalSearchValidation: 'dist/runtime-tests/Harmogram-0.13.0-validation.json' },
  verify: async () => {
    for (const [file, mode] of [['11-os-single', 'single'], ['18-os-list', 'list'], ['26-os-shuffle', 'shuffle'], ['33e-os-sequence', 'sequence']]) {
      const blocks = (await readFile(`${modes}/${file}.log`, 'utf8')).split('curretn controller pid');
      assert.ok(blocks.some(block => new RegExp(`loopmode\\s*: ${mode}`).test(block) && /Related Sessionid\s*:\s*[A-Fa-f0-9]{64}/.test(block)));
    }
    assert.ok(Number((await text('13-end-position', 'music-status')).match(/· ([\d.]+) \//)?.[1]) >= 43);
    assert.match(await text('15-single-restarted', 'music-status'), /^播放中 · [0-9]\.\d \/ 45.0 秒$/);
    assert.equal(await text('15-single-restarted', 'music-title'), 'Harmogram 音乐测试 A');
    assert.equal(await text('23b-list-playing', 'music-title'), 'Harmogram 音乐测试 A');
    assert.equal(await text('33d-system-sequence', 'music-mode'), '顺序播放');
    assert.deepEqual((await layoutFile(modes, '34-reorder')).filter(node => /^music-track-/.test(node.id)).map(node => node.id), ['music-track-104', 'music-track-103']);
    assert.match(await text('40-current-replaced', 'music-status'), /^已暂停/);
    assert.match(await readFile(`${modes}/43-empty-session.log`, 'utf8'), /Count\s*: 0/);
    for (const id of [103, 104]) {
      const expected = (await jsonFile('dist/music-fixtures-0.12.0.json'))[`music-${id}.m4a`];
      assert.equal(sha256(await readFile(`${music}/downloaded-${id}.m4a`)), expected.sha256);
    }
    assert.match(await readFile(`${music}/54-stopped-session_info.log`, 'utf8'), /Count\s*: 0/);
    const position = async file => Number((await nodeText(music, file, 'music-status')).match(/· ([\d.]+) \//)?.[1]);
    assert.ok(await position('10-time-advances') > await position('09-playing'));
    assert.ok(await position('51-resumed-playing') > (await position('46-before-home-playing')) + 2);
  }
});
