import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
const files = ['README.md', 'docs/PROGRESS.md', 'docs/BUILD.md', 'docs/ARCHITECTURE.md', 'docs/VALIDATION.md', 'docs/FEATURE_GAP.md', 'docs/SETTINGS_CONNECTION.md', 'docs/OUTGOING_MEDIA.md', 'docs/PROXY_LINKS.md', 'docs/GROUPS_QR.md', 'docs/INCOMING_LINKS.md', 'docs/SEARCH_MUSIC_READ.md', 'docs/SEARCH_DISCOVERY.md', 'docs/MUSIC_MODES.md', 'docs/MEDIA.md', 'docs/ALBUM_QR.md', 'docs/SHARED_MEDIA.md'];
files.push('docs/MEDIA_PROGRESS_LINKS.md');
files.push('docs/FORUM_UPDATE_SCOPE.md');
files.push('docs/VOICE_SHORT_RECORDING.md');
files.push('docs/FORUM_TOPIC_READS.md');
files.push('docs/FORWARD_OPTIONS.md');
files.push('docs/VOICE_FORWARD_QUEUE.md');
files.push('docs/INLINE_CODE.md');
files.push('docs/MESSAGE_READ_DATE.md');
files.push('docs/NEXT_STEPS.md');
files.push('docs/BLOCK_CODE.md');
files.push('docs/POLL_READONLY.md');
files.push('docs/POLL_VOTING.md');
files.push('docs/POLL_CLOSING.md');
files.push('docs/POLL_CREATION.md');
files.push('docs/POLL_QUIZ.md');
files.push('docs/BLOCK_QUOTE.md');
files.push('docs/EXPANDABLE_QUOTES.md');
files.push('docs/CACHE.md');
files.push('docs/CHAT_PINS.md');
files.push('docs/CONTACTS.md');
files.push('docs/CHAT_UNREAD.md');
files.push('docs/CHAT_NOTIFICATIONS.md');
files.push('docs/CHAT_ARCHIVE.md');
files.push('docs/LATEST_MESSAGES.md');
files.push('docs/CHAT_BULK_READ.md');
files.push('docs/CHAT_HISTORY.md');
files.push('docs/MESSAGE_PINS.md');
files.push('docs/REACTIONS.md');
files.push('docs/REACTION_MEMBERS.md');
files.push('docs/MESSAGE_SELECTION.md');
files.push('docs/CHAT_ACTIVITY.md');
files.push('docs/TEXT_STYLES.md');
files.push('docs/CONTENT_EXPORTS.md');
files.push('docs/MESSAGE_LINKS.md');
files.push('docs/CURRENT_STATUS.md');
files.push('docs/SERVICE_MESSAGES_PENDING.md');
files.push('docs/SERVICE_MESSAGES.md');
files.push('docs/ACCOUNT_DEVICES.md');
files.push('docs/SELF_PROFILE.md');
files.push('docs/MESSAGE_BLOCKING.md');
files.push('docs/PEER_PROFILES.md');
files.push('docs/PHONE_PRIVACY.md');
files.push('docs/AVATAR_IDENTITY.md');
files.push('docs/EMULATOR_TDLIB.md');
files.push('docs/NATIVE.md');
files.push('docs/WEB_PREVIEWS.md');
files.push('docs/LOGIN_CODES.md');
files.push('docs/GROUP_IDENTITY.md');
files.push('docs/GROUP_AVATARS_NEXT.md');
files.push('docs/GROUP_AVATARS.md');
files.push('docs/ACCOUNT_SESSION.md');
files.push('docs/MESSAGE_DEEP_LINKS.md');
files.push('docs/HANDOFF.md');
files.push('docs/FORUM_READER.md');
files.push('docs/CONTENT_WINDOW_NEXT.md');
files.push('docs/SCREEN_PRIVACY.md');
files.push('docs/AUTOMATIC_PRIVACY.md');
files.push('docs/FORUM_TOPICS.md');
files.push('docs/TOPIC_TEXT.md');
files.push('docs/SYSTEM_MUSIC_PRIVACY.md');
files.push('docs/TOPIC_COMPOSER_NEXT.md');
files.push('docs/TOPIC_REPLIES.md');
files.push('docs/TOPIC_ATTACHMENTS.md');
files.push('docs/TOPIC_MANAGEMENT.md');
files.push('docs/CHAT_PHOTOS.md');
files.push('docs/SEARCH_IDENTITIES.md');
files.push('docs/VIDEO_TIMESTAMP_NEXT.md');
files.push('docs/VIDEO_TIMESTAMPS.md');
files.push('docs/AUDIO_TIMESTAMPS.md');
files.push('docs/PLAYBACK_CONTROLS.md');
files.push('docs/SEARCH_SENDERS.md');
files.push('docs/TOPIC_SEARCH.md');
files.push('docs/VOICE_PLAYBACK.md');
files.push('docs/VOICE_OPUS.md');
files.push('docs/DELIVERY_RECORDS.md');
files.push('docs/VOICE_SPEED_NEXT.md');
files.push('docs/VOICE_SPEED.md');
files.push('docs/VOICE_RECORDING.md');
files.push('docs/MEDIA_TIME_FORMATS.md');
files.push('docs/RECORDER_DEMO.md');
files.push('docs/VOICE_TIMESTAMPS.md');
// Public notification implementation records are separate from the ignored
// local handoff notes. Keep their relative links in the same validation scope.
for (const name of ['PROJECT_PROGRESS', 'NOTIFICATION_DEFAULTS', 'NOTIFICATION_CLICK_INTENT', 'NOTIFICATION_CLICK_INTEGRATION',
  'MESSAGE_NOTIFICATION_RECOVERY', 'LOCAL_NOTIFICATION_TEST_RESOURCES', 'LOCAL_NOTIFICATION_SOUND_TEST',
  'GENERIC_MESSAGE_NOTIFICATION_INTEGRATION', 'GENERIC_MESSAGE_NOTIFICATION', 'DEMO_NOTIFICATION_TRIGGER',
  'SYSTEM_NOTIFICATION_SETUP', 'SAVED_NOTIFICATION_SOUND_DOWNLOAD', 'SAVED_NOTIFICATION_SOUNDS', 'NOTIFICATION_PREFERENCES',
  'NOTIFICATION_NATIVE_VALIDATION', 'NOTIFICATION_INBOX', 'NOTIFICATION_GROUPS', 'NOTIFICATION_DELIVERY_SOURCE',
  'NOTIFICATION_DELIVERY_METADATA', 'NOTIFICATION_SOUND_PLAN', 'NOTIFICATION_SOUND_CACHE_INSPECTION',
  'NOTIFICATION_SOUND_CACHE_CLEAR', 'PREPARED_NOTIFICATION_SOUNDS', 'NOTIFICATION_WAV_VERIFICATION']) {
  const file = `docs/${name}.md`; if (!files.includes(file)) files.push(file);
}
let checked = 0;
for (const file of files) {
  const contents = await readFile(file, 'utf8');
  for (const match of contents.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const target = match[1].split('#')[0];
    if (!target || /^(https?:|mailto:)/.test(target)) continue;
    await access(path.resolve(path.dirname(file), target)); checked++;
  }
}
console.log(`Checked ${checked} local documentation links.`);
