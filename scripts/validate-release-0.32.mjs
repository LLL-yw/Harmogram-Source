import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateRelease,layoutFile,jsonFile,sha256} from './release-validation.mjs';
const directory='dist/runtime-tests/text-styles-0.32.0-final-run3',selection='dist/runtime-tests/message-selection-0.32.0-final-run3';
await validateRelease({version:'0.32.0',versionCode:33,coreCount:365,schemaSites:174,
  runtime:[{key:'textStyles',directory,count:12},{key:'multiSelectionRegression',directory:selection,count:15}],
  scope:'Native received styles, identical-body styled/plain pixel comparison, whole-input preview/toggle/clear, format send/edit/caption/draft and multi-select regression passed',
  extra:{device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / default density / HDC 127.0.0.1:5555',realFormattedMessageDeliveryTested:false,selectedSubrangeGestureTested:false,simultaneousUnderlineStrikeRendered:'strike only; both entities preserved',futureExportGuardCoreTests:5,exportGuardIntegrated:false},
  verify:async()=>{
    const comparison=await jsonFile(`${directory}/comparison.json`);assert.equal(comparison.identicalText,true);assert.equal(comparison.differentGlyphMasks,true);assert.ok(comparison.changedPixelRatio>0.005);
    for(const [file,hash] of Object.entries(comparison.screenshotHashes))assert.equal(sha256(await readFile(`${directory}/${file}`)),hash);
    assert.ok((await layoutFile(directory,'15-four-entities')).some(n=>n.id==='composer-format-summary'&&n.text==='已保留 4 项文字格式'));
    assert.ok((await layoutFile(directory,'23-sent-bold')).some(n=>n.id==='message-text-1-1049624576'&&n.text==='Format_native'));
    assert.ok((await layoutFile(directory,'32-edited-message')).some(n=>n.text==='已编辑'));
    assert.ok((await layoutFile(directory,'40-caption')).some(n=>n.id==='message-text-2-741343232'&&n.text==='共享媒体文档 · 原创离线说明'));
    assert.ok((await layoutFile(directory,'43-draft-restored')).some(n=>n.type==='TextArea'&&n.text==='Styled_draft'));
    assert.ok((await layoutFile(selection,'23-forward-result')).some(n=>n.text.startsWith('转发：已提交 2 条，未成功 0 条，结果未确认 0 条')));
    assert.ok((await layoutFile(selection,'56-source-deleted')).some(n=>n.type==='TextArea'&&n.text==='Selection_draft_stays'));
  }
});
