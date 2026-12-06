import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
const git=(args,input)=>{const r=spawnSync('git',args,{input,encoding:input===undefined?'utf8':undefined,maxBuffer:128*1024*1024});if(r.status!==0)throw new Error(`Git audit command failed: ${r.stderr}`);return r.stdout;};
const files=git(['ls-files','--stage','-z']).split('\0').filter(Boolean).map(line=>{const match=/^(\d+) ([a-f0-9]+) 0\t(.+)$/.exec(line);assert.ok(match,'Unexpected index entry');return {mode:match[1],oid:match[2],file:match[3]};});assert.ok(files.length,'Stage the intended files first');
const output=git(['cat-file','--batch'],Buffer.from(files.map(v=>v.oid).join('\n')+'\n'));let cursor=0,totalBytes=0;const findings=[],sizes=[];
for(const item of files){
 const end=output.indexOf(10,cursor);assert.ok(end>cursor);const header=output.toString('ascii',cursor,end),match=/^([a-f0-9]+) blob (\d+)$/.exec(header);assert.ok(match);assert.equal(match[1],item.oid);const size=Number(match[2]);cursor=end+1;const bytes=output.subarray(cursor,cursor+size);assert.equal(bytes.length,size);cursor+=size+1;totalBytes+=size;sizes.push({file:item.file,bytes:size});
 if(item.mode!=='100644'&&item.mode!=='100755')findings.push({file:item.file,reason:'Nonregular source entry'});
 if(/^(?:native-deps|refs|dist|node_modules|oh_modules|\.hvigor|\.agents|\.codex)\//.test(item.file)||/(?:^|\/)(?:build|signing|\.cxx)\//.test(item.file)||/\.(?:so|dll|exe|p12|p7b|cer|jks|keystore|pem|key|db|sqlite3?|session)$/i.test(item.file)||/(?:^|\/)\.env(?:\.|$)/.test(item.file)||/telegram\.local\.json$/.test(item.file))findings.push({file:item.file,reason:'Local artifact or sensitive filename'});
 if(size>20*1024*1024)findings.push({file:item.file,reason:'Unexpected source file over 20 MiB'});
 if(bytes.includes(0))continue;const text=bytes.toString('utf8');
 if(/(?:gh[pousr]_[A-Za-z0-9]{25,}|github_pat_[A-Za-z0-9_]{30,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/.test(text))findings.push({file:item.file,reason:'Possible credential or private key'});
 for(const match of text.matchAll(/api_?hash["']?\s*[:=]\s*["']([a-f0-9]{32})["']/gi))if(!/^([a-f0-9])\1{31}$/i.test(match[1]))findings.push({file:item.file,reason:'Nontrivial literal API hash requires review'});
}
const publicFiles=['README.md','CONTRIBUTING.md','THIRD_PARTY_NOTICES.md','docs/public/DEVELOPMENT.md','docs/public/VALIDATION.md'];const indexed=new Set(files.map(v=>v.file));
for(const file of publicFiles){const text=await readFile(file,'utf8');for(const match of text.matchAll(/(?:\]\(([^)]+)\)|\bsrc="([^"]+)")/g)){const target=match[1]||match[2];if(/^(?:https?:|#)/.test(target))continue;const {posix}=await import('node:path');const resolved=posix.normalize(posix.join(posix.dirname(file),target.split('#')[0]));if(!indexed.has(resolved))findings.push({file,reason:`Public link absent from index: ${resolved}`});}}
await mkdir('dist/github-release',{recursive:true});const report={checkedAtUtc:new Date().toISOString(),scope:'Staged source filenames, sizes, common credential patterns and public entry links; not a guarantee of absence of every secret',passed:findings.length===0,files:files.length,totalBytes,largest:sizes.sort((a,b)=>b.bytes-a.bytes).slice(0,5),findings};await writeFile('dist/github-release/source-audit.json',JSON.stringify(report,null,2)+'\n');
console.log(`Staged source audit: ${files.length} files, ${totalBytes} bytes, ${findings.length} findings.`);if(findings.length){console.error(findings.slice(0,10));process.exitCode=1;}
