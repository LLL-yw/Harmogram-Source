import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
// Exercise the actual build entry point in isolated workspace fixtures. Every
// case stops before SDK access and preserves an existing artifact byte-for-byte.
async function fixture({shown='0.127.0',report}={}){
 const root=path.resolve('dist/runtime-tests/build-guard-fixtures');await mkdir(root,{recursive:true});const directory=await mkdtemp(path.join(root,'case-'));
 for(const sub of ['scripts','AppScope','entry/src/main/ets/core','dist/runtime-tests'])await mkdir(path.join(directory,sub),{recursive:true});
 await writeFile(path.join(directory,'scripts/build-hap.ps1'),await readFile('scripts/build-hap.ps1'));
 await writeFile(path.join(directory,'AppScope/app.json5'),JSON.stringify({app:{versionName:'0.127.0',versionCode:128}}));
 await writeFile(path.join(directory,'entry/src/main/ets/core/AppVersion.ts'),`export const APP_VERSION: string = '${shown}';`);
 if(report!==undefined)await writeFile(path.join(directory,'dist/runtime-tests/Harmogram-0.127.0-validation.json'),JSON.stringify(report));
 const artifact=path.join(directory,'dist/Harmogram-0.127.0-x86_64-demo-unsigned.hap');await writeFile(artifact,'frozen-sentinel');
 const result=spawnSync('pwsh',['-NoLogo','-NoProfile','-File',path.join(directory,'scripts/build-hap.ps1'),'-DevEcoHome',path.join(directory,'deliberately-absent-sdk')],{encoding:'utf8',timeout:15000});
 assert.equal(result.error,undefined);assert.notEqual(result.status,0);assert.equal(await readFile(artifact,'utf8'),'frozen-sentinel');return result.stdout+result.stderr;
}
test('build entry rejects mismatched versions before SDK work or touching an existing package',async()=>{assert.match(await fixture({shown:'0.126.0'}),/must have the same explicit version/);});
test('build entry freezes a completed validation report before SDK work or artifact replacement',async()=>{assert.match(await fixture({report:{promotionDeferred:false}}),/Validated release 0.127.0 is frozen/);});
test('build entry conservatively freezes historical reports without an explicit deferral flag',async()=>{assert.match(await fixture({report:{}}),/Validated release 0.127.0 is frozen/);});
test('a deferred candidate with matching versions reaches SDK prerequisites and still leaves the old sentinel intact',async()=>{assert.match(await fixture({report:{promotionDeferred:true}}),/DevEcoHome is missing/);});
test('a fresh matching version reaches SDK prerequisites without generating or replacing an artifact',async()=>{assert.match(await fixture(),/DevEcoHome is missing/);});
