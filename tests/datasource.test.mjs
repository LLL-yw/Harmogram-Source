import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { messageRenderFingerprint } from '../entry/src/main/ets/core/Models.ts';

// This datasource is ordinary typed code; strip types to test the exact production
// implementation, without pretending to compile ArkUI decorators or the SDK.
const source = await readFile(new URL('../entry/src/main/ets/ui/KeyedDataSource.ets', import.meta.url), 'utf8');
const module = await import(`data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(source)).toString('base64')}`);
const { KeyedDataSource } = module;

function harness() {
  const datasource = new KeyedDataSource((item) => item.id);
  const renderedKeys = [];
  const events = [];
  const assertConsistent = () => assert.deepEqual(renderedKeys,
    Array.from({ length: datasource.totalCount() }, (_, i) => datasource.rowKey(datasource.getData(i))));
  const listener = {
    onDataAdd(index) {
      renderedKeys.splice(index, 0, datasource.rowKey(datasource.getData(index)));
      events.push(['add', index]);
      assertConsistent();
    },
    onDataDelete(index) {
      renderedKeys.splice(index, 1);
      events.push(['delete', index]);
      assertConsistent();
    },
    onDataMove(from, to) {
      [renderedKeys[from], renderedKeys[to]] = [renderedKeys[to], renderedKeys[from]];
      events.push(['swap', from, to]);
      assertConsistent();
    },
    onDataChange(index) {
      renderedKeys[index] = datasource.rowKey(datasource.getData(index));
      events.push(['change', index]);
      assertConsistent();
    }
  };
  datasource.registerDataChangeListener(listener);
  return { datasource, events, renderedKeys, listener };
}

const rows = ['A', 'B', 'C', 'D'].map((id) => ({ id, text: id }));

test('download progress retains the message row key and fresh data; caption edits rebuild it', () => {
  const datasource = new KeyedDataSource(item => String(item.id), messageRenderFingerprint);
  const message = { id: 1, chatId: 2, date: 1, text: 'caption', outgoing: false, state: 'sent',
    media: { kind: 'photo', file: { id: 101, downloadedSize: 0, downloading: true }, caption: 'caption' } };
  datasource.replace([message]); const original = datasource.rowKey(message);
  let changed = 0;
  datasource.registerDataChangeListener({ onDataChange() { changed++; } });
  const progress = { ...message, media: { ...message.media, file: { ...message.media.file, downloadedSize: 75 } } };
  datasource.replace([progress]);
  assert.equal(datasource.rowKey(progress), original); assert.equal(changed, 0);
  assert.equal(datasource.getData(0).media.file.downloadedSize, 75);
  const edited = { ...progress, text: 'edited', media: { ...progress.media, caption: 'edited' } };
  datasource.replace([edited]); assert.notEqual(datasource.rowKey(edited), original); assert.equal(changed, 1);
});

test('ArkUI datasource permutations preserve cache indices using swap notifications', () => {
  const { datasource, events } = harness();
  datasource.replace(rows);
  events.length = 0;
  datasource.replace([rows[3], rows[0], rows[1], rows[2]]);
  assert.deepEqual(Array.from({ length: 4 }, (_, i) => datasource.getData(i).id), ['D', 'A', 'B', 'C']);
  assert.ok(events.every(([kind]) => kind === 'swap'));
});

test('changing a snapshot refreshes only its row with a new rendering key', () => {
  const { datasource, events, renderedKeys } = harness();
  datasource.replace(rows);
  const previous = [...renderedKeys];
  events.length = 0;
  datasource.replace([rows[0], { ...rows[1], text: 'edited' }, rows[2], rows[3]]);
  assert.deepEqual(events, [['change', 1]]);
  assert.notEqual(renderedKeys[1], previous[1]);
  assert.equal(renderedKeys[0], previous[0]);
  assert.equal(renderedKeys[2], previous[2]);
  datasource.replace([rows[0], { ...rows[1], text: 'edited' }, rows[2], rows[3]]);
  assert.deepEqual(events, [['change', 1]]);
});

test('combined deletion, insertion, movement and editing keep every notification consistent', () => {
  const { datasource, renderedKeys } = harness();
  datasource.replace(rows);
  datasource.replace([{ id: 'D', text: 'changed' }, { id: 'E', text: 'new' }, rows[1]]);
  assert.deepEqual(renderedKeys, ['D:2', 'E:1', 'B:1']);
  assert.deepEqual(Array.from({ length: 3 }, (_, i) => datasource.getData(i).text), ['changed', 'new', 'B']);
});
