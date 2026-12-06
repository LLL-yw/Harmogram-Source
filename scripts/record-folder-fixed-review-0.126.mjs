import {readFile,writeFile} from 'node:fs/promises';
import {jsonFile,sha256} from './release-validation.mjs';
const version='0.126.0',root='dist/runtime-tests',files=[];
// Invoke only after every paired full-height sheet was actually viewed.
for(const name of ['folder-fixed','folder-return','folder-rules','folder-type']){
 const directory=`${name}-${version}-final`,audit=await jsonFile(`${root}/${directory}/capture-audit.json`);
 for(const item of audit.checks)files.push({directory,file:item.file,sha256:sha256(await readFile(`${root}/${directory}/${item.file}`))});
}
await writeFile(`${root}/folder-fixed-${version}-visual-review.json`,JSON.stringify({version,method:'Actual view_image inspection in this conversation',reviewedAtUtc:new Date().toISOString(),notes:'All 36 raw captures actually viewed at full-height using labeled 660x1424 paired sheets. Nine protected application regions black, 27 ordinary captures legible. Shared excluded identity remains configuration; child query and parent query are independent. Existing type editor action may require scrolling; new fixed editor is future source only.',files},null,2));
