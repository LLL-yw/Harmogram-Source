import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { AttachmentRetention } from '../entry/src/main/ets/core/AttachmentRetention.ts';
import { accountPaths } from '../entry/src/main/ets/core/AccountProfiles.ts';
const source = ts.transpileModule(await readFile('entry/src/main/ets/platform/AttachmentFiles.ets', 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText.replace(/^import .*;\r?\n/gm, '').replace(/^export /gm, '');
function fixture() {
  const state = { uris: ['uri-one', 'uri-two'], fail: '', calls: [], released: [] };
  const photoAccessHelper = { PhotoSelectOptions: class {}, PhotoViewMIMETypes: { IMAGE_TYPE: 'image/*', VIDEO_TYPE: 'video/*' },
    PhotoViewPicker: class { async select(options) { state.calls.push(options); return { photoUris: state.uris }; } } };
  const Files = new Function('photoAccessHelper', 'AttachmentRetention', 'accountPaths', source + '\nreturn AttachmentFiles;')(photoAccessHelper, AttachmentRetention, accountPaths);
  const files = new Files({ filesDir: '/app/files', cacheDir: '/app/cache' }, {});
  files.prepareSelection = async (kind, uri) => { if (uri === state.fail) throw new Error('synthetic preparation failure'); return { kind, path: `/owned/${uri}` }; };
  files.release = async value => { state.released.push(value.path); }; return { files, state };
}
test('actual ETS picker requests an explicitly bounded image or video batch, keeps order and handles cancel without imports', async () => {
  const { files, state } = fixture(); assert.deepEqual((await files.pickAlbum('photo', 5)).map(file => file.path), ['/owned/uri-one', '/owned/uri-two']);
  assert.equal(state.calls[0].maxSelectNumber, 5); assert.equal(state.calls[0].MIMEType, 'image/*');
  state.uris = []; assert.deepEqual(await files.pickAlbum('video', 3), []); assert.equal(state.calls[1].MIMEType, 'video/*');
});
test('invalid or duplicate picker results never become a batch and partial preparation cleans only newly unsubmitted imports', async () => {
  const { files, state } = fixture(); await assert.rejects(files.pickAlbum('document', 2)); await assert.rejects(files.pickAlbum('photo', 11)); assert.equal(state.calls.length, 0);
  state.uris = ['same', 'same']; await assert.rejects(files.pickAlbum('photo', 2)); assert.deepEqual(state.released, []);
  state.uris = ['uri-one', 'uri-two']; state.fail = 'uri-two'; await assert.rejects(files.pickAlbum('photo', 2)); assert.deepEqual(state.released, ['/owned/uri-one']);
});
