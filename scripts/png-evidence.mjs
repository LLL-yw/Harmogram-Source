import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
export async function pngEvidence(directory) {
  const results=[];
  for(const name of await readdir(directory)){
    if(!name.endsWith('.png'))continue;
    const bytes=await readFile(`${directory}/${name}`);
    assert.ok(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),`Invalid PNG signature: ${name}`);
    let cursor=8,ended=false;
    while(cursor+12<=bytes.length){const size=bytes.readUInt32BE(cursor),type=bytes.toString('ascii',cursor+4,cursor+8);cursor+=size+12;assert.ok(cursor<=bytes.length,`Truncated PNG: ${name}`);if(type==='IEND'){assert.equal(size,0);assert.equal(cursor,bytes.length,`Trailing bytes after PNG end: ${name}`);ended=true;break}}
    assert.ok(ended,`Missing PNG end: ${name}`);
    results.push({file:name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
  }
  assert.ok(results.length,`No captures in ${directory}`);return results;
}
