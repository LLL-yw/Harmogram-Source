// Record an already validated local release. All inputs are repo-owned release notes, never network data.
import { readFile, writeFile, access, rename } from 'node:fs/promises';
import { jsonFile, sha256 } from './release-validation.mjs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { prepareGithubRelease } from './prepare-github-release.mjs';
export async function recordLocalRelease({version,code,title,scopeDoc,summary,featureRow,architecture,removeMissing=[],statusReplacements=[],date=new Date().toISOString().slice(0,10)}) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Invalid release record date');
  if(!/^\d+\.\d+\.\d+$/.test(version)||!Number.isSafeInteger(code)||code<1) throw new Error('Invalid release version');
  let prior;
  try { prior=await jsonFile('dist/LATEST_VALIDATED.json'); } catch(error) { if(error.code!=='ENOENT') throw error; }
  if(prior){
    if(!/^\d+\.\d+\.\d+$/.test(prior.version)) throw new Error('Existing release index version is invalid');
    const previous=prior.version.split('.').map(Number),next=version.split('.').map(Number);
    for(let i=0;i<3;i++){if(next[i]<previous[i])throw new Error('An older release cannot replace the latest validated delivery');if(next[i]>previous[i])break;}
  }
  const report=await jsonFile(`dist/runtime-tests/Harmogram-${version}-validation.json`);
  if(report.promotionDeferred===true) throw new Error('Promotion deferred: scoped baseline has unresolved findings and cannot replace the delivery index');
  await access(`docs/${scopeDoc}`);
  if(report.version!==version||report.coreTests.failed!==0) throw new Error('Validated release required');
  for(const artifact of report.artifacts){
    const file=`dist/${artifact.artifact}`,bytes=await readFile(file),manifest=await jsonFile(file.replace(/\.hap$/,'.manifest.json'));
    if(sha256(bytes)!==artifact.sha256||bytes.length!==artifact.bytes||manifest.sha256!==artifact.sha256||manifest.moduleJson.app.versionName!==version||manifest.moduleJson.app.versionCode!==code) throw new Error('Validated package or version no longer matches the delivery report');
  }
  const core=report.coreTests.passed,native=report.runtimeChecks.total,sites=report.tdlibSchemaSites;
  const relative=`../dist/runtime-tests/Harmogram-${version}-validation.json`;
  const evidence=`${core} 核心、${sites} 处 TL 核对、双架构 SDK/HAP/ELF 与 ${native} 项本包原生检查通过`;
  let readme=await readFile('README.md','utf8');
  readme=readme.replace(/(^# Harmogram\r?\n\r?\n)[\s\S]*?(?=\r?\n\r?\n##)/,
    `$1鸿蒙原生 Telegram 客户端开发版，采用 **ArkTS/ArkUI + C++ N-API + 官方 TDLib**。${version} ${summary} **${core} 项核心测试、${native} 项本包原生检查和两架构构建通过**。Telegram 账号数据仍为离线合成，${report.artifacts.length} 个包均未签名，仅 x86_64 运行。见 [本轮范围](docs/${scopeDoc})、[总报告](dist/runtime-tests/Harmogram-${version}-validation.json)、[持续记录](docs/PROGRESS.md)。\n\n已验证包的机器可读索引：[LATEST_VALIDATED.json](dist/LATEST_VALIDATED.json)。源码候选可能领先；安装包与验证范围以索引及对应总报告为准。`);
  if(featureRow&&!readme.includes(`| ${featureRow.split('|')[1].trim()} |`)) readme=readme.replace(/(\| --- \| --- \| --- \|\r?\n)/,`$1${featureRow}\n`);
  readme=readme.replace(/当前 \d+ 项核心测试/g,`当前 ${core} 项核心测试`);
  readme=readme.replace(/^(\| TDLib 业务层 \|.*?\| )\d+ 项核心\/数据源测试通过，\d+ 处/gm,`$1${core} 项核心/数据源测试通过，${sites} 处`);
  for(const [before,after] of removeMissing) readme=readme.replace(before,after);
  const currentPackageLinks=report.artifacts.map(a=>`[${a.target==='arm64'||(!a.target&&a.tdlibIncluded)?'ARM64 含库包':a.tdlibIncluded?'x86_64 含库包':'x86_64 独立离线包'}](dist/${a.artifact})`).join('、');
  readme=readme.replace(/^工具链与设备验收见 \[BUILD\.md\]\(docs\/BUILD\.md\)。[^\r\n]*$/m,
    `工具链与设备验收见 [BUILD.md](docs/BUILD.md)。${version} 提供 ${currentPackageLinks}，${report.artifacts.length} 个包均未签名。具体构建/运行范围与哈希见 [总报告](dist/runtime-tests/Harmogram-${version}-validation.json)。真实账号/网络/ARM64/6.1/平板、长期后台与物理相机仍待验。TDLib 来源见 [模拟器流程](docs/EMULATOR_TDLIB.md) 与 [ARM64 历史](docs/TDLIB_BUILD.md)。`);
  await writeFile('README.md',readme);
  const artifactLines=report.artifacts.map(a=>`- [${a.target==='arm64'||(!a.target&&a.tdlibIncluded)?'ARM64':a.tdlibIncluded?'x86_64 TDLib':'x86_64 演示'} 包](../dist/${a.artifact})：${a.bytes.toLocaleString('en-US')} 字节，SHA-256 \`${a.sha256}\`，${a.tdlibIncluded?(a.runtimeTested?'含 TDLib，已本地加载/回调/关闭检查':'含 TDLib，未运行'):'无 TDLib，已原生离线运行'}，未签名。`).join('\n');
  let build=await readFile('docs/BUILD.md','utf8');
  if(!build.includes(`## 当前版本：${version}`)) {
    build=build.replace('## 当前版本：','## 历史版本：');
    const index=build.indexOf('\n## ');
    build=build.slice(0,index)+`\n## 当前版本：${version}，${title}\n\n${date}：${evidence}。见 [范围](${scopeDoc})、[总报告](${relative})。\n\n${artifactLines}\n\n真实账号、ARM64、6.1/平板仍待验。\n`+build.slice(index);
    await writeFile('docs/BUILD.md',build);
  }
  let validation=await readFile('docs/VALIDATION.md','utf8');
  if(!new RegExp(`## \\d{4}-\\d{2}-\\d{2}：${version.replaceAll('.', '\\.')} `).test(validation)) {
    validation=validation.replace(/(^# [^\r\n]+\r?\n)/,`$1\n## ${date}：${version} ${title}\n\n**${evidence}**。${summary} 见 [范围](${scopeDoc})、[总报告](${relative})。${report.artifacts.length} 个包均未签名，仅 x86_64 运行；Telegram 账号数据合成，真实账号/ARM64/6.1/平板未验。Harmogram 标签 E/F 为空，仅代表该标签。\n`);
    await writeFile('docs/VALIDATION.md',validation);
  }
  let gap=await readFile('docs/FEATURE_GAP.md','utf8');
  if(!gap.includes(`**${version} 进度`)) { gap=gap.replace(/(项目快照：[^\n]+\n)/,`$1\n**${version} 进度（${date}）：${summary} ${evidence}，真实同步未验，见 [${title}](${scopeDoc})。233 项仍为 0.5.0 历史基线。**\n`); await writeFile('docs/FEATURE_GAP.md',gap); }
  let arch=await readFile('docs/ARCHITECTURE.md','utf8');
  if(!arch.includes(`最近完整交付为 **${version} / versionCode ${code}**`)) {
    arch=arch.replace(/最近完整交付为 \*\*[^*]+\*\*。/,'此前架构基础：');
    arch=arch.replace(/(^# [^\r\n]+\r?\n)/,`$1\n最近完整交付为 **${version} / versionCode ${code}**。${architecture} 见 [范围](${scopeDoc})、[总报告](${relative})。\n`);
  }
  await writeFile('docs/ARCHITECTURE.md',arch);
  const pointer = { version, versionCode:code, recordedAtUtc:new Date().toISOString(), validatedAtUtc:report.testedAtUtc,
    report:`dist/runtime-tests/Harmogram-${version}-validation.json`, reportSha256:sha256(await readFile(`dist/runtime-tests/Harmogram-${version}-validation.json`)),
    scopeDoc:`docs/${scopeDoc}`, coreTests:core, tdlibSchemaSites:sites, nativeChecks:native,
    ...(report.sourceCommit?{sourceCommit:report.sourceCommit,sourceTree:report.sourceTree,sourceWorktreeSha256:report.sourceWorktreeSha256,sourceCi:report.sourceCi}:{}),
    artifacts:report.artifacts.map(item=>({target:item.target,artifact:`dist/${item.artifact}`,sha256:item.sha256,bytes:item.bytes,signed:item.signed,runtimeTested:item.runtimeTested,tdlibIncluded:item.tdlibIncluded})),
    realTelegramAccountTested:report.realTelegramAccountTested,arm64RuntimeTested:report.arm64RuntimeTested,harmony61Tested:report.harmony61Tested,tabletTested:report.tabletTested };
  await writeFile('dist/LATEST_VALIDATED.json.tmp',JSON.stringify(pointer,null,2));
  await rename('dist/LATEST_VALIDATED.json.tmp','dist/LATEST_VALIDATED.json');
  // Long native runs may finish after the interactive turn. Keep continuation
  // documents tied to the same successfully validated release as the index.
  const currentLine=`${date}。最近完整验收为 **${version}/code${code}**，${core}核心、${sites} TL、${native}本包原生，严格类型/三包SDK-HAP-ELF及validate/record完成。${summary} 完整范围见 [本轮范围](${scopeDoc}) 和 [交付索引](../dist/LATEST_VALIDATED.json)。源码候选或下方历史接续说明以索引及对应总报告为准；真实账号与ARM64/真机未验。`;
  let current=await readFile('docs/CURRENT_STATUS.md','utf8');
  current=current.replace(/^20\d{2}-\d{2}-\d{2}。[^\r\n]*/m,currentLine);
  for(const [before,after]of statusReplacements)current=current.replaceAll(before,after);
  await writeFile('docs/CURRENT_STATUS.md',current);
  let handoff=await readFile('docs/HANDOFF.md','utf8');
  handoff=handoff.replace(/^20\d{2}-\d{2}-\d{2}。[^\r\n]*/m,`${date}。当前完整交付${version}/code${code}：${evidence}。${summary} 见 [交付索引](../dist/LATEST_VALIDATED.json)。后续旧候选/运行中描述可能已结束，先检查索引、日志与最后接续记录；均未签名，真实账号/ARM64/真机未验。`);
  await writeFile('docs/HANDOFF.md',handoff);
  let progress=await readFile('docs/PROGRESS.md','utf8');
  if(!new RegExp(`^## \\d{4}-\\d{2}-\\d{2}：${version.replaceAll('.', '\\.')}\\b`,'m').test(progress)){
    progress=progress.replace(/(^# [^\r\n]+\r?\n)/,`$1\n## ${date}：${version} ${title}完整交付\n\n${evidence}，validate/record/index完成。${summary} [范围](${scopeDoc})、[总报告](${relative})。模拟器结果不能替代真实账号/ARM64/真机。\n`);
    await writeFile('docs/PROGRESS.md',progress);
  }
  if(readme.includes('<!-- VERIFIED_RELEASE_START -->')) await prepareGithubRelease();
  console.log(`Recorded local release ${version}`);
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  if(!/^\d+\.\d+\.\d+$/.test(process.argv[2]||'')) throw new Error('Pass a validated version');
  await recordLocalRelease(await jsonFile(`dist/runtime-tests/release-notes-${process.argv[2]}.json`));
}
