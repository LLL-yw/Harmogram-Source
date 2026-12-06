import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { decodeMessage } from '../entry/src/main/ets/core/Models.ts';
import { messageAlbumRows, albumRowFingerprint, albumRowIndex, albumTileRows, albumVisibleIds } from '../entry/src/main/ets/core/MessageAlbumRows.ts';
function message(id, patch = {}) {
  return { ...decodeMessage({ '@type': 'message', id, chat_id: 4, date: 100, is_outgoing: false, can_be_saved: true, media_album_id: '9007199254740993',
    sender_id: { '@type': 'messageSenderUser', user_id: 1002 }, content: { '@type': 'messagePhoto', photo: { '@type': 'photo', sizes: [{ '@type': 'photoSize', width: 640, height: 400,
      photo: { '@type': 'file', id: 100 + id, size: 100, local: { path: '/owned/photo.jpg', is_downloading_completed: true } } }] } } }), ...patch };
}
test('contiguous exact-album members form bounded two-column rows without dropping individual message identities or provenance', () => {
  const input = [message(1), message(2), message(3), message(4, { mediaAlbumId: undefined })], before = structuredClone(input), rows = messageAlbumRows(input);
  assert.equal(rows.length, 2); assert.deepEqual(rows[0].albumMembers.map(m => m.id), [1, 2, 3]); assert.deepEqual(albumTileRows(rows[0]).map(tiles => tiles.map(m => m.id)), [[1, 2], [3]]);
  assert.equal(rows[0].albumMembers[1].media.sourceMessageId, 2); assert.equal(rows[0].albumMembers[1].media.sourceChatId, 4); assert.deepEqual(input, before);
});
test('chat, sender, direction, content type, time gap and intervening messages are hard group boundaries', () => {
  for (const patch of [{ chatId: 5 }, { senderId: 1003 }, { senderKind: 'chat', senderId: -100 }, { senderKind: 'unknown' }, { senderId: 0 },
    { outgoing: true }, { date: 401 }, { date: 99 }, { contentType: 'messageDocument' }, { media: undefined }, { persistentMediaBlocked: true }, { mediaAlbumId: '9007199254740994' }]) {
    const rows = messageAlbumRows([message(1), message(2, patch)]); assert.equal(rows.length, 2, JSON.stringify(patch));
  }
  assert.equal(messageAlbumRows([message(1), message(2, { mediaAlbumId: undefined }), message(3)]).length, 3);
});
test('malformed or rounded album identities stay as independent messages, and oversized groups split at ten', () => {
  for (const id of ['01', '0', Number('9007199254740993'), '9223372036854775808']) assert.equal(messageAlbumRows([message(1, { mediaAlbumId: id }), message(2, { mediaAlbumId: id })]).length, 2);
  const rows = messageAlbumRows(Array.from({ length: 21 }, (_, index) => message(index + 1))); assert.deepEqual(rows.map(row => row.albumMembers.length), [10, 10, 1]);
  assert.equal(new Set(rows.map(row => row.rowKey)).size, 3); assert.equal(albumRowIndex(rows, 17), 1);
});
test('focused album messages expand to real list rows so search, reply and read receipt positions never target a hidden tile', () => {
  const input = [message(1), message(2), message(3), message(4, { mediaAlbumId: '123' }), message(5, { mediaAlbumId: '123' })];
  const rows = messageAlbumRows(input, 2); assert.deepEqual(rows.map(row => row.albumMembers.map(m => m.id)), [[1], [2], [3], [4, 5]]);
  assert.equal(albumRowIndex(rows, 2), 1); assert.deepEqual(albumVisibleIds(rows), [1, 2, 3]);
  assert.deepEqual(albumVisibleIds(messageAlbumRows(input)), []); assert.equal(messageAlbumRows(input, 999).length, 2);
});
test('row fingerprints track every member body, sender, state and caption but leave file progress to subscribed media cards', () => {
  const a = messageAlbumRows([message(1), message(2)])[0], initial = albumRowFingerprint(a), edit = structuredClone(a);
  edit.albumMembers[1].text = 'edited second caption'; assert.notEqual(albumRowFingerprint(edit), initial);
  const progress = structuredClone(a); progress.albumMembers[1].media.file.downloadedSize = 50; assert.equal(albumRowFingerprint(progress), initial);
  const changed = structuredClone(a); changed.albumMembers[1].state = 'failed'; assert.notEqual(albumRowFingerprint(changed), initial);
});
test('actual ETS data source keeps album row identity when pending member IDs change, notifies child changes and maps every child to its row', async () => {
  const compiled = ts.transpileModule(await readFile('entry/src/main/ets/ui/KeyedDataSource.ets', 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText.replace('export class ', 'class ');
  const Source = new Function(compiled + '\nreturn KeyedDataSource;')(), source = new Source(row => row.rowKey, albumRowFingerprint), events = [];
  source.registerDataChangeListener({ onDataAdd(index) { events.push(`add:${index}`); }, onDataDelete(index) { events.push(`delete:${index}`); }, onDataChange(index) { events.push(`change:${index}`); }, onDataMove(a, b) { events.push(`move:${a}:${b}`); } });
  const before = messageAlbumRows([message(1, { outgoing: true, state: 'pending' }), message(2, { outgoing: true, state: 'pending' })]); source.replace(before); events.length = 0;
  const after = messageAlbumRows([message(11, { outgoing: true, state: 'sent' }), message(12, { outgoing: true, state: 'sent' })]);
  assert.equal(after[0].rowKey, before[0].rowKey); source.replace(after); assert.deepEqual(events, ['change:0']); assert.equal(source.totalCount(), 1); assert.equal(albumRowIndex(after, 12), 0);
  const selected = messageAlbumRows([message(11, { outgoing: true }), message(12, { outgoing: true })], 12); source.replace(selected);
  assert.equal(source.totalCount(), 2); assert.equal(albumRowIndex(selected, 12), 1);
});
