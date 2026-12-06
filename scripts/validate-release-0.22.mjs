import assert from 'node:assert/strict';
import { validateRelease, layoutFile } from './release-validation.mjs';
const directory = 'dist/runtime-tests/chat-notifications-0.22.0-final-run2';
await validateRelease({ version:'0.22.0', versionCode:23, coreCount:254, schemaSites:139,
  runtime:[{ key:'chatNotifications', directory, count:13 }],
  scope:'Per-chat mute and preview settings passed native duration/default/cancel/unread/draft acceptance',
  extra:{ device:'HarmonyOS 7 / API 26 / x86_64 / 1320x2848 / HDC 127.0.0.1:5555 / default density',
    realNotificationSyncTested:false, notificationDeliveryImplemented:false, historicalLayoutValidation:'dist/runtime-tests/Harmogram-0.21.0-validation.json' },
  verify:async () => {
    assert.ok((await layoutFile(directory,'09-preview-off')).some(n => /^静音中 · 约 (1 小时|60 分钟) · 隐藏内容预览$/.test(n.text)));
    assert.ok((await layoutFile(directory,'21-forever-state')).some(n => n.text === '长期静音 · 显示内容预览'));
    const off = await layoutFile(directory,'23-unmuted'); assert.ok(!off.some(n => n.id === 'chat-muted-2')); assert.ok(off.some(n => n.text === '3'));
    assert.ok((await layoutFile(directory,'29-default-restored')).some(n => n.text === '跟随默认通知 · 内容预览跟随默认'));
    assert.ok((await layoutFile(directory,'40-draft-kept')).some(n => n.type === 'TextArea' && n.text === 'Notification_draft_stays'));
  }
});
