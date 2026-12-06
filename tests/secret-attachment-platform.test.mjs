import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { AttachmentRetention, safeAttachmentName } from '../entry/src/main/ets/core/AttachmentRetention.ts';
import { accountPaths } from '../entry/src/main/ets/core/AccountProfiles.ts';
import { validateAttachment } from '../entry/src/main/ets/core/OutgoingAttachment.ts';
import { notificationSoundReadPaths } from '../entry/src/main/ets/core/NotificationPcmWav.ts';
const source = ts.transpileModule(await readFile('entry/src/main/ets/platform/AttachmentFiles.ets', 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText.replace(/^import .*;\r?\n/gm, '').replace(/^export /gm, '');
function fixture() {
  const flags = { link: '', wrongSize: false, inode: 8, modified: 10 }, paths = [];
  const context = { filesDir: '/app/files', cacheDir: '/app/cache' }, directory = accountPaths(context.filesDir, context.cacheDir, 'legacy', false).outgoing;
  const file = { id: 'owned', kind: 'document', path: `${directory}/123-1-owned.txt`, fileName: 'owned.txt', size: 100, width: 0, height: 0, duration: 0, mimeType: 'text/plain' };
  const fs = { async lstat(path) { paths.push(path); return { ino: flags.inode, mtimeNs: flags.modified, size: flags.wrongSize ? 99 : 100, isSymbolicLink: () => flags.link === path,
    isDirectory: () => path !== file.path, isFile: () => path === file.path }; } };
  const Files = new Function('fs', 'AttachmentRetention', 'accountPaths', 'validateAttachment', 'notificationSoundReadPaths', 'safeAttachmentName', source + '\nreturn AttachmentFiles;')(fs, AttachmentRetention, accountPaths, validateAttachment, notificationSoundReadPaths, safeAttachmentName);
  return { files: new Files(context, {}), file, directory, flags, paths };
}
test('actual ETS secret-file verifier checks owned directory ancestors and returns a file identity without reading bytes', async () => {
  const f = fixture(); assert.equal(await f.files.verify(f.file), '8:100:10');
  assert.ok(f.paths.includes(f.directory)); assert.equal(f.paths.at(-1), f.file.path);
  f.flags.inode = 9; assert.equal(await f.files.verify(f.file), '9:100:10'); f.flags.modified = 11; assert.equal(await f.files.verify(f.file), '9:100:11');
});
test('actual ETS secret-file verifier rejects another account, traversal, a symlink ancestor and size changes', async () => {
  const f = fixture(); await assert.rejects(f.files.verify({ ...f.file, path: '/app/files/accounts/another/outgoing/123-1-owned.txt' })); assert.equal(f.paths.length, 0);
  await assert.rejects(f.files.verify({ ...f.file, path: `${f.directory}/../123-1-owned.txt` }));
  f.flags.link = f.directory; await assert.rejects(f.files.verify(f.file)); f.flags.link = ''; f.flags.wrongSize = true; await assert.rejects(f.files.verify(f.file));
});
