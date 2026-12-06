import assert from 'node:assert/strict';
import {validateRelease,layoutFile} from './release-validation.mjs';
const directory='dist/runtime-tests/message-links-0.34.0-final-run2',exports='dist/runtime-tests/content-exports-0.34.0-final';
await validateRelease({version:'0.34.0',versionCode:35,coreCount:376,schemaSites:174,
  runtime:[{key:'messageLinks',directory,count:10},{key:'contentExportRegression',directory:exports,count:12}],
  scope:'Native explicit message URL choice/real-target confirmation/internal contact preview/cancel/unsupported-token refusal/draft selection isolation and dark media export regression passed',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',realTelegramLinksTested:false,externalBrowserLaunchTested:false,externalTargetConfirmationTested:true,systemScreenshotProtectionImplemented:false,exportedDestinationHashRead:false},
  verify:async()=>{
    assert.ok((await layoutFile(directory,'12-real-internal-target')).some(n=>n.id==='message-link-target'&&n.text==='https://t.me/alice_demo'));
    assert.ok((await layoutFile(directory,'18-contact-preview')).some(n=>n.id==='social-add-contact'&&n.enabled==='true'));
    assert.ok((await layoutFile(directory,'31-real-web-target')).some(n=>n.id==='message-link-host'&&n.text==='目标：example.com'));
    const unsupported=await layoutFile(directory,'40-unsupported-option');assert.ok(unsupported.some(n=>n.id==='message-link-option-0'&&n.enabled==='false'));assert.ok(unsupported.some(n=>n.id==='message-action-preview'&&!n.text.includes('token=')));
    assert.ok((await layoutFile(directory,'49-original-draft')).some(n=>n.type==='TextArea'&&n.text==='Links_draft_stays'));
    assert.ok((await layoutFile(exports,'09-protected-viewer')).some(n=>n.id==='media-viewer-save'&&n.enabled==='false'));
    assert.ok((await layoutFile(exports,'22-save-result')).some(n=>n.text==='已保存到所选位置'));
    assert.ok((await layoutFile(exports,'42-chat-protected')).some(n=>n.id==='chat-content-protected'));
  }
});
