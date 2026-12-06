// Correct report labels only. Preserve the original bytes and verify every
// result, count, evidence reference and other field is unchanged.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {jsonFile,sha256} from './release-validation.mjs';
const dir='dist/runtime-tests/voice-speed-0.67.0-final-run3',file=`${dir}/ui-checks.json`;
const original=await readFile(file),before=await jsonFile(file),after=structuredClone(before);
assert.equal(before.version,'0.67.0');assert.equal(before.total,20);assert.equal(before.checks.length,20);assert.ok(before.checks.every(x=>x.passed===true));
const corrections=[];
for(const item of after.checks){
  let label;
  if(item.name.startsWith('Owned OS AVSession controller reports confirmed speed '))label=item.evidence.replace(/-owned-speed\.json$/,'');
  else if(item.name.startsWith('Actual native playback advances at '))label=item.evidence.replace(/-measurement\.json$/,'');
  if(label&&!item.name.endsWith(`[${label}]`)){corrections.push({evidence:item.evidence,before:item.name,after:`${item.name} [${label}]`});item.name+=` [${label}]`;}
}
assert.equal(corrections.length,8);assert.equal(new Set(after.checks.map(x=>x.name)).size,20);
const stripped=v=>({...v,checks:v.checks.map(({name,...rest})=>rest)});assert.deepEqual(stripped(after),stripped(before));
await writeFile(`${dir}/ui-checks-original-names.json`,original,{flag:'wx'});
const revised=Buffer.from(JSON.stringify(after,null,2));await writeFile(file,revised);
await writeFile(`${dir}/report-label-amendment.json`,JSON.stringify({version:'0.67.0',reason:'Distinct native codec/transition phases shared generic labels; add the already-recorded evidence phase to names. No checks rerun or results/counts/evidence altered.',originalSha256:sha256(original),revisedSha256:sha256(revised),corrections},null,2));
console.log('Corrected 8 descriptive labels; 20 results and evidence references unchanged. Original report archived.');
