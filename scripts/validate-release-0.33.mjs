import assert from 'node:assert/strict';
import {validateRelease,layoutFile} from './release-validation.mjs';
const directory='dist/runtime-tests/content-exports-0.33.0-final-run2',styles='dist/runtime-tests/text-styles-0.33.0-final';
await validateRelease({version:'0.33.0',versionCode:34,coreCount:368,schemaSites:174,
  runtime:[{key:'contentExports',directory,count:12},{key:'textStylesRegression',directory:styles,count:12}],
  scope:'Native protected media viewing/save denial, ordinary actual system export/cancel, carousel/document permission isolation, cache hashes, chat protection and text-style regression passed',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',realContentProtectionTested:false,exportedDestinationHashRead:false,exportedSizeCheckedByApplication:true,systemScreenshotProtectionImplemented:false},
  verify:async()=>{
    assert.ok((await layoutFile(directory,'09-protected-viewer')).some(n=>n.id==='media-viewer-save'&&n.enabled==='false'));
    assert.ok((await layoutFile(directory,'15-ordinary-save')).some(n=>n.id==='media-viewer-save'&&n.enabled==='true'));
    assert.ok((await layoutFile(directory,'22-save-result')).some(n=>n.text==='已保存到所选位置'));
    assert.ok((await layoutFile(directory,'26-canceled')).some(n=>n.text==='已取消保存'));
    assert.ok((await layoutFile(directory,'28-protected-again')).some(n=>n.id==='media-viewer-save'&&n.enabled==='false'));
    assert.ok((await layoutFile(directory,'38-document-canceled')).some(n=>n.id==='library-notice'&&n.text==='已取消保存文件'));
    assert.ok((await layoutFile(directory,'42-chat-protected')).some(n=>n.id==='chat-content-protected'&&n.text==='内容保护已开启'));
    assert.ok((await layoutFile(styles,'15-four-entities')).some(n=>n.id==='composer-format-summary'&&n.text==='已保留 4 项文字格式'));
    assert.ok((await layoutFile(styles,'43-draft-restored')).some(n=>n.type==='TextArea'&&n.text==='Styled_draft'));
  }
});
