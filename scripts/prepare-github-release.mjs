import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {jsonFile,sha256} from './release-validation.mjs';

// Verify existing local evidence, export only public fields, and prepare local
// upload paths. This does not create a repository, tag, or remote Release.
export async function prepareGithubRelease(){
 const latest=await jsonFile('dist/LATEST_VALIDATED.json'),version=latest.version;
 assert.match(version,/^\d+\.\d+\.\d+$/);const reportBytes=await readFile(latest.report);assert.equal(sha256(reportBytes),latest.reportSha256);
 const report=JSON.parse(reportBytes.toString('utf8'));assert.equal(report.version,version);assert.equal(report.promotionDeferred,false);assert.equal(report.coreTests.failed,0);
 const buildSourceCommit=report.sourceCommit||null;
 if(buildSourceCommit)assert.match(buildSourceCommit,/^[a-f0-9]{40}$/);
 const sourceMetadata={buildGitRevisionRecorded:!!buildSourceCommit,buildSourceCommit,...(buildSourceCommit?{}:{legacyBuildGitRevisionRecorded:false})};
 const artifacts=[];for(const item of latest.artifacts){
  const name=path.basename(item.artifact);assert.equal(item.artifact,`dist/${name}`);assert.ok(name.startsWith(`Harmogram-${version}-`));const bytes=await readFile(item.artifact);assert.equal(bytes.length,item.bytes);assert.equal(sha256(bytes),item.sha256);assert.equal(item.signed,false);
  if(buildSourceCommit){const manifest=await jsonFile(item.artifact.replace(/\.hap$/,'.manifest.json'));assert.equal(manifest.sourceCommit,buildSourceCommit);assert.equal(manifest.sha256,item.sha256);}
  artifacts.push({target:item.target,file:name,bytes:item.bytes,sha256:item.sha256,signed:false,tdlibIncluded:item.tdlibIncluded,runtimeTested:item.runtimeTested});
 }
 const app=await jsonFile('AppScope/app.json5'),screens=report.screenshotEvidence||[],publicDir='docs/public',uploadDir=`dist/github-release/${version}`;
 await mkdir(publicDir,{recursive:true});await mkdir(uploadDir,{recursive:true});
 const summary={version,versionCode:latest.versionCode,validatedAtUtc:latest.validatedAtUtc,coreTests:latest.coreTests,tdlibSchemaSites:latest.tdlibSchemaSites,nativeChecks:latest.nativeChecks,captures:{total:screens.length,protected:screens.filter(v=>v.expectedBlack).length,ordinary:screens.filter(v=>!v.expectedBlack).length},businessData:'synthetic',realAccountTested:false,arm64RuntimeTested:false,sourceVersion:app.app.versionName,...sourceMetadata,validationReportSha256:latest.reportSha256,artifacts};
 await writeFile(`${publicDir}/latest-release.json`,JSON.stringify(summary,null,2)+'\n');
 const buildSourceFile=buildSourceCommit?`${uploadDir}/BUILD_SOURCE.json`:null;
 if(buildSourceFile)await writeFile(buildSourceFile,JSON.stringify({version,versionCode:latest.versionCode,sourceCommit:buildSourceCommit,sourceUrl:`https://github.com/LLL-yw/Harmogram/tree/${buildSourceCommit}`,sourceTree:report.sourceTree,trackedWorktreeSha256:report.sourceWorktreeSha256,sourceCi:report.sourceCi,artifacts},null,2)+'\n');
 const packageTable=artifacts.map(a=>`| ${a.target} | ${a.tdlibIncluded?'包含':'不含'} | ${a.runtimeTested?'x86_64 本地/合成范围':'未运行'} | \`${a.sha256}\` |`).join('\n');
 const sourceNotice=buildSourceCommit?`本版三个包的构建源码均绑定提交 [${buildSourceCommit}](https://github.com/LLL-yw/Harmogram/tree/${buildSourceCommit})，构建前后跟踪文件内容一致；包哈希与对应源码分别记录。`:'首批包在 Git 建库前完成本地验证，未记录对应 Git 修订；仓库当前源码/自动下载的 tag 源码不应当作这些旧包的精确构建源。';
 const validation=`# 验证范围\n\n最新完整验证包为 **${version}/code${latest.versionCode}**：${latest.coreTests} 核心、${latest.tdlibSchemaSites} TL 字段核对、${latest.nativeChecks} 项本包原生检查和 ${screens.length} 张实际查看的截图通过（${summary.captures.protected} 张受保护区域黑屏）。\n\nTelegram 业务使用合成数据。真实 TDLib 仅验证本地库版本、提交、回调与关闭。ARM64 只构建和检查 ELF，没有真实账号、服务器、ARM64 真机、鸿蒙 6.1 或平板结果。三个包均未签名。\n\n源码当前为 **${app.app.versionName}**。${sourceNotice}\n\n| 包 | TDLib | 运行范围 | SHA-256 |\n| --- | --- | --- | --- |\n${packageTable}\n\n核心 CI 不包含 SDK 编译或模拟器/真机。远端 CI 结果以仓库 Actions 中对应提交的实际运行记录为准。机器可读信息见 [latest-release.json](latest-release.json)。\n`;
 await writeFile(`${publicDir}/VALIDATION.md`,validation);
 let readme=await readFile('README.md','utf8');const marker=/<!-- VERIFIED_RELEASE_START -->[\s\S]*?<!-- VERIFIED_RELEASE_END -->/;
 if(marker.test(readme)){readme=readme.replace(marker,`<!-- VERIFIED_RELEASE_START -->\n**最新完整验证：${version}。** ${latest.coreTests} 项核心测试、${latest.nativeChecks} 项同版本模拟器检查、${screens.length} 张实际界面截图检查通过，ARM64 与 x86_64 构建完成。三个安装包均未签名；真实账号收发和 ARM64 真机运行仍待验证。详见 [验证说明](docs/public/VALIDATION.md) 和 [安装包清单](docs/public/latest-release.json)。\n<!-- VERIFIED_RELEASE_END -->`);await writeFile('README.md',readme);}
 const checksumFile=`${uploadDir}/SHA256SUMS.txt`;await writeFile(checksumFile,artifacts.map(a=>`${a.sha256}  ${a.file}`).join('\n')+'\n');
 const notes=`# Harmogram ${version} 本地验证包\n\n这是未签名开发预发布包。${latest.coreTests} 核心、${latest.nativeChecks} 同包原生、${screens.length} 实际截图核验通过；业务为离线合成，真实账号/服务器/ARM64 真机未验。\n\n- x86_64-demo：独立离线演示，不含 TDLib。\n- x86_64-tdlib：真实本地库诊断，不等于真实登录收发。\n- arm64：含库，已构建，未运行。\n\n${sourceNotice}\n\n包按 SHA256SUMS.txt 校验；第三方声明随资产附上。\n`;
 const notesFile=`${uploadDir}/RELEASE_NOTES.md`;await writeFile(notesFile,notes);
 const noticeZip=`${uploadDir}/THIRD_PARTY_NOTICES.zip`;let noticesPrepared=false;try{await access(noticeZip);noticesPrepared=true;}catch(error){if(error.code!=='ENOENT')throw error;}
 const upload={version,tagName:buildSourceCommit?`v${version}`:`validation-${version}`,title:`${version} 本地验证包`,draft:true,prerelease:true,sourceVersion:app.app.versionName,...sourceMetadata,notesFile:path.resolve(notesFile),assets:artifacts.map(a=>path.resolve(`dist/${a.file}`)).concat(path.resolve(checksumFile),noticesPrepared?[path.resolve(noticeZip)]:[],buildSourceFile?[path.resolve(buildSourceFile)]:[]),noticesPrepared,published:false};
 try{const remote=await jsonFile(`${uploadDir}/remote-published.json`);if(remote.draft===false&&remote.tag_name===upload.tagName&&artifacts.every(item=>remote.assets.some(asset=>asset.name===item.file&&asset.size===item.bytes&&asset.digest===`sha256:${item.sha256}`))){upload.published=true;upload.draft=false;upload.releaseUrl=remote.html_url;upload.remoteReleaseId=remote.id;upload.publishedAtUtc=remote.published_at;}}catch(error){if(error.code!=='ENOENT')throw error;}
 await writeFile(`${uploadDir}/upload-plan.json`,JSON.stringify(upload,null,2)+'\n');
 console.log(`Prepared ${version}: ${artifacts.length} verified local HAPs; no remote publication.`);return summary;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await prepareGithubRelease();
