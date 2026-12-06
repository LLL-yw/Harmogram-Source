import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = async (name) => JSON.parse(await readFile(path.join(root, name), 'utf8'));
const exists = async (name) => access(path.join(root, name));
const profile = await read('build-profile.json5');
const app = await read('AppScope/app.json5');
const appVersion = /APP_VERSION: string = '([^']+)'/.exec(await readFile(path.join(root, 'entry/src/main/ets/core/AppVersion.ts'), 'utf8'))?.[1];
if (appVersion !== app.app.versionName) throw new Error('应用显示/TDLib 版本与安装包版本不一致');
const nativeSources = await read('scripts/native-sources.json');
const probeCommit = /PINNED_TDLIB_COMMIT: string = '([a-f0-9]{40})'/.exec(await readFile(path.join(root, 'entry/src/main/ets/core/TdlibDiagnostics.ts'), 'utf8'))?.[1];
if (probeCommit !== nativeSources.tdlib.commit) throw new Error('本地诊断与 TDLib 构建的固定提交不一致');
const entry = await read('entry/src/main/module.json5');
const entryBuild = await read('entry/build-profile.json5');
const packages = await read('entry/oh-package.json5');
const pages = await read('entry/src/main/resources/base/profile/main_pages.json');
for (const module of profile.modules) {
  await exists(path.join(module.srcPath, 'hvigorfile.ts'));
}
for (const ability of entry.module.abilities) {
  await exists(path.join('entry/src/main', ability.srcEntry));
}
for (const page of pages.src) {
  await exists(`entry/src/main/ets/${page}.ets`);
}
await exists(path.join('entry', entryBuild.buildOption.externalNativeOptions.path));
for (const [name, dependency] of Object.entries(packages.dependencies)) {
  if (name.endsWith('.so')) await exists(path.join('entry', dependency.slice(5), 'index.d.ts'));
}
for (const scope of ['AppScope', 'entry/src/main']) {
  await exists(`${scope}/resources/base/media/${app.app.icon.replace('$media:', '')}.svg`);
}
if (!entry.module.requestPermissions.some((permission) => permission.name === 'ohos.permission.INTERNET')) {
  throw new Error('Live Telegram transport needs INTERNET permission');
}
console.log('项目配置与入口、资源、native 类型包路径检查通过。此检查不替代 DevEco/HarmonyOS 编译。');
