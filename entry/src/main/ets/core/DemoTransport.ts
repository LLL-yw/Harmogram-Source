import { DEMO_NOTIFICATION_SOUND_FILES } from './DemoNotificationSounds';
import { localEmojis } from './EmojiPicker';
import {animationSendTarget} from './AnimationSendTarget';
import {savedAnimationContent} from './SavedAnimationContent';
import {decodeSavedAnimations} from './SavedAnimations';
import type { JsonTransport } from './TdClient';
import type { TdObject } from './Models';
import { asObject, numberValue, textValue, messageText } from './Models';
import type { DemoFileSource } from './DemoFileSource';
import { DEMO_VOICE } from './DemoVoice';
import { demoPolls, answerDemoPoll, createDemoPoll, liveDemoQuiz } from './DemoPolls';
import { demoQuoteContent } from './DemoQuoteSamples';
import { DEMO_ANIMATIONS, demoAnimation } from './DemoAnimations';
import { DEMO_MEDIA } from './DemoMediaCatalog';
import { DEMO_EPHEMERAL_PHOTO, DEMO_EPHEMERAL_PLAYABLES } from './DemoEphemeralPhoto';
import { DEMO_CHAT_PHOTOS } from './DemoChatPhotos';
import { DemoSocial } from './DemoSocial';
import { DemoFolders } from './DemoFolders';
import { DemoReactions } from './DemoReactions';
import { DemoProxies } from './DemoProxies';
import { DemoDevices } from './DemoDevices';
import { DemoPhonePrivacy } from './DemoPhonePrivacy';
import { DemoPasswordSettings } from './DemoPasswordSettings';
import { parseMessageDeepLink } from './MessageDeepLink';
import { scheduledServerIdentity, scheduledMessageId, requireFutureSchedule } from './ScheduledMessageIdentity';
import { scheduledCreationAccess, scheduledCreationText } from './ScheduledCreationProof';

// Explicit offline demo: synthetic messages only, no phone numbers, accounts or network calls.
export class DemoTransport implements JsonTransport {
  readonly synthetic: boolean = true;
  private callback: ((event: string) => void) | undefined;
  private loaded: boolean = false;
  private authorizationState: string = 'authorizationStateReady';
  private notificationGroupLimit = 0;
  private notificationReplaySent = false;
  private notificationGroupActive = false;
  private notificationScopeStart = 0;
  private demoNotificationSequence = 100;
  private activeDemoNotification = 0;
  private archiveLoaded: boolean = false;
  private reactions: DemoReactions = new DemoReactions();
  private unreadAnchors = new Map<number, number[]>();
  private sequence: number = 1000;
  private messages = new Map<number, TdObject[]>();
  private ownedPolls = new Set<string>();
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private activityTimers = new Set<ReturnType<typeof setTimeout>>();
  private fileSource: DemoFileSource | undefined;
  private files = new Map<number, TdObject>();
  private savedAnimationIds = new Set<number>(DEMO_ANIMATIONS.map(item => item.id));
  private fileEpochs = new Map<number, number>();
  private fileJobs = new Set<Promise<void>>();
  private readOutbox = new Map<number, number>();
  private social = new DemoSocial();
  private folders = new DemoFolders((chatId:number)=>this.social.folderState(chatId));
  private proxies = new DemoProxies();
  private devices = new DemoDevices();
  private phonePrivacy = new DemoPhonePrivacy();
  private passwords = new DemoPasswordSettings();
  private readonly titles: string[] = ['收藏夹 · 演示', '鸿蒙开发交流 · 演示', 'Telegram X 研究 · 演示', '周末计划 · 演示'];

  constructor(fileSource?: DemoFileSource) { this.fileSource = fileSource; }
  simulateNotification(): boolean {
    if (!this.callback || this.authorizationState !== 'authorizationStateReady' || this.notificationGroupLimit <= 0 || this.demoNotificationSequence >= 2147483647) return false;
    const message = this.messages.get(4)?.find(row => row.id === 200 * 1048576);
    if (!message || message.is_outgoing !== false || message.sending_state !== null || message.can_be_saved !== true) return false;
    const before = this.activeDemoNotification, id = ++this.demoNotificationSequence;
    this.activeDemoNotification = id;
    this.emit({ '@type': 'updateNotificationGroup', notification_group_id: 2, type: { '@type': 'notificationGroupTypeMessages' }, chat_id: 4,
      notification_settings_chat_id: 4, notification_sound_id: '-1', total_count: 1, removed_notification_ids: before ? [before] : [],
      added_notifications: [{ '@type': 'notification', id, date: Math.floor(Date.now() / 1000), is_silent: false,
        type: { '@type': 'notificationTypeNewMessage', message, show_preview: false } }] });
    return true;
  }
  private topicChanges = new Map<number, TdObject>();
  private topicReadInbox = new Map<number, number>();
  private createdTopicId: number = 499;
  private forumTopic(topicId: number): TdObject | undefined {
    if (topicId !== 7 && topicId !== 8 && (topicId < 100 || topicId > 132) && !this.topicChanges.has(topicId)) return undefined;
    const changes = this.topicChanges.get(topicId) || {};
    const slot = topicId === 7 ? 99 : topicId === 8 ? 98 : 97 - (topicId - 100);
    return { '@type': 'forumTopic', info: { '@type': 'forumTopicInfo', chat_id: 11, forum_topic_id: topicId,
      name: topicId === 7 ? '界面设计' : topicId === 8 ? '其他讨论' : `Topic_demo_${String(topicId - 99).padStart(2, '0')}`,
      icon: { '@type': 'forumTopicIcon', color: 7322096, custom_emoji_id: '0' }, creation_date: 1791000000 + topicId,
      creator_id: { '@type': 'messageSenderUser', user_id: 1000 }, is_general: false, is_outgoing: false,
      is_closed: topicId === 104, is_hidden: false, is_name_implicit: false, ...changes },
      order: topicId >= 500 ? `9007199254740993${topicId}` : `9007199254740993${String(slot).padStart(2, '0')}`, is_pinned: topicId === 7, unread_count: topicId === 7 ? Math.min(3, (this.messages.get(11) || []).filter(row => asObject(row.topic_id).forum_topic_id === topicId && row.is_outgoing !== true && !row.sending_state && numberValue(row.id) > (this.topicReadInbox.get(topicId) || 0)).length) : 0,
      last_message: this.messages.get(11)?.filter(row => asObject(row.topic_id).forum_topic_id === topicId).slice(-1)[0] || null,
      last_read_inbox_message_id: this.topicReadInbox.get(topicId) || 0, last_read_outbox_message_id: 0, unread_mention_count: 0, unread_reaction_count: 0, unread_poll_vote_count: 0,
      notification_settings: { '@type': 'chatNotificationSettings', use_default_mute_for: true, mute_for: 0 }, draft_message: null };
  }

  start(onEvent: (event: string) => void): void {
    this.callback = onEvent;
    this.authorizationState = 'authorizationStateReady';
    this.notificationGroupLimit = 0; this.notificationReplaySent = false; this.notificationGroupActive = false;
    this.notificationScopeStart = Date.now();
    this.demoNotificationSequence = 100; this.activeDemoNotification = 0;
    this.loaded = false; this.archiveLoaded = false; this.unreadAnchors.clear();
    this.messages.clear();this.scheduledRows.clear();this.scheduledCreated=950;
    this.ownedPolls.clear(); this.ownedPolls.add('9007199254740993');
    this.topicChanges.clear(); this.topicReadInbox.clear(); this.createdTopicId = 499;
    this.readOutbox.clear();
    this.files.clear();
    this.fileEpochs.clear();
    this.social.reset(this.titles);
    this.folders.reset();
    this.proxies.reset();
    this.devices.reset();
    this.phonePrivacy.reset();
    this.passwords.reset();
    DEMO_MEDIA.concat(DEMO_CHAT_PHOTOS, DEMO_VOICE, DEMO_ANIMATIONS, DEMO_NOTIFICATION_SOUND_FILES, [DEMO_EPHEMERAL_PHOTO], DEMO_EPHEMERAL_PLAYABLES).forEach((fixture) => this.files.set(fixture.id, {
      '@type': 'file', id: fixture.id, size: fixture.size, expected_size: fixture.size,
      local: { '@type': 'localFile', path: '', can_be_downloaded: true, can_be_deleted: true,
        is_downloading_active: false, is_downloading_completed: false, download_offset: 0,
        downloaded_prefix_size: 0, downloaded_size: 0 }
    }));
    this.titles.forEach((title, index) => {
      const chatId = index + 1;
      this.messages.set(chatId, [
        this.message(chatId, 100, '欢迎来到 Harmogram 的离线演示。', false),
        this.message(chatId, 200, '这里可以查看会话、切换聊天并发送演示文本。', false),
        this.message(chatId, 300, '离线演示使用模拟消息。真实连接请在登录入口填写自己的 API 配置。', true)
      ]);
      this.readOutbox.set(chatId, 300 * 1048576);
      if (index === 1 && this.fileSource) {
        const photo = this.message(chatId, 400, '', false);
        photo.can_be_saved = false;
        photo.content = { '@type': 'messagePhoto', photo: { '@type': 'photo', has_stickers: false,
          sizes: [{ '@type': 'photoSize', type: 'x', photo: this.files.get(101), width: 640, height: 400 }] },
          caption: { '@type': 'formattedText', text: '图片样例：下载后点击查看，可缩放并保存到文件。', entities: [] },
          has_spoiler: false, is_secret: false };
        const video = this.message(chatId, 500, '', false);
        video.content = { '@type': 'messageVideo', video: { '@type': 'video', video: this.files.get(102),
          width: 480, height: 270, duration: 8, file_name: 'video-102.mp4', mime_type: 'video/mp4', supports_streaming: false },
          caption: { '@type': 'formattedText', text: '视频样例：8 秒动态测试画面，可播放、暂停和保存。', entities: [] },
          has_spoiler: false, is_secret: false };
        this.messages.get(chatId)?.push(photo, video);
        for (const fixture of DEMO_ANIMATIONS) {
          const animation = this.message(chatId, fixture.id + 410, '', false);
          animation.content = { '@type':'messageAnimation', animation:demoAnimation(fixture, this.files.get(fixture.id)!), caption:{'@type':'formattedText',text:fixture.id===401?'动图样例 · 原创静音循环画面，明确播放后开始':'GIF样例 · 原创两帧画面，下载后手动播放',entities:[]},show_caption_above_media:false,has_spoiler:fixture.id===402,is_secret:false };
          this.messages.get(chatId)?.push(animation);
        }
        for (const fixture of DEMO_MEDIA.filter(value => value.id >= 105)) {
          const shared = this.message(chatId, fixture.id + 600, '', false);
          // Distinct months exercise grouping and pagination with original local assets.
          if (fixture.kind === 'photo') shared.date = fixture.id === 105 ? 1750000000 : 1740000000;
          shared.content = fixture.kind === 'photo' ? { '@type': 'messagePhoto', photo: { sizes: [
            { type: 'x', photo: this.files.get(fixture.id), width: fixture.width, height: fixture.height }] },
            caption: { text: `共享媒体图片 ${fixture.id} · 原创合成`, entities: [] }, has_spoiler: fixture.id === 106, is_secret: false } :
            { '@type': 'messageDocument', document: { document: this.files.get(fixture.id), file_name: fixture.fileName, mime_type: 'text/plain' },
              caption: { text: '共享媒体文档 · 原创离线说明', entities: [] } };
          this.messages.get(chatId)?.push(shared);
        }
        const link = this.message(chatId, 708, '共享链接 https://t.me/telegram · 仅作为离线原消息定位样例', false);
        this.messages.get(chatId)?.push(link);
        for (const fixture of DEMO_MEDIA.filter(value => value.kind === 'audio')) {
          const music = this.message(chatId, fixture.id + 600, '', false);
          music.content = { '@type': 'messageAudio', audio: { '@type': 'audio', audio: this.files.get(fixture.id), duration: fixture.duration,
            title: fixture.title, performer: fixture.performer, file_name: fixture.fileName, mime_type: 'audio/mp4' },
            caption: { '@type': 'formattedText', text: `${fixture.title} · 原创低音量测试音，离线播放与系统播控验证。`, entities: [] } };
          this.messages.get(chatId)?.push(music);
        }
      }
      if (chatId === 3) {
        for (let old = 0; old < 65; old++) this.messages.get(chatId)?.push(this.message(chatId, 10 + old, `深层搜索样例 ${old.toString().padStart(2, '0')}：这条历史消息用于验证远程搜索和准确定位。`, false));
        this.messages.get(chatId)?.sort((left, right) => numberValue(left.id) - numberValue(right.id));
      }
      if (chatId === 4) {
        const failed = this.message(chatId, 600, '这是一条发送失败的演示消息，可长按重试。', true);
        failed.sending_state = { '@type': 'messageSendingStateFailed', error: { '@type': 'error', code: 500, message: '离线演示：模拟网络中断' },
          can_retry: true, retry_after: 0, need_another_sender: false, need_another_reply_quote: false, need_drop_reply: false,
          required_paid_message_star_count: 0 };
        this.messages.get(chatId)!.push(failed);
      }
    });
    const events: TdObject[] = [
      { '@type': 'messageBasicGroupChatCreate', title: '服务消息样例', member_user_ids: [1000, 1001] },
      { '@type': 'messageChatChangeTitle', title: '服务消息 · 演示' },
      { '@type': 'messageChatAddMembers', member_user_ids: [1001] },
      { '@type': 'messagePinMessage', message_id: 80 * 1048576 },
      { '@type': 'messageChatSetMessageAutoDeleteTime', message_auto_delete_time: 86400, from_user_id: 1001 },
      { '@type': 'messageChatUpgradeFrom', title: '鸿蒙开发交流 · 演示', basic_group_id: 20 },
      { '@type': 'messageChatUpgradeTo', supergroup_id: 30 }
    ];
    this.messages.set(8, [this.message(8, 80, '服务消息引用的原文：这是一条普通消息，可从置顶事件准确定位。', false),
      ...events.map((content, index) => ({ ...this.message(8, (index + 1) * 100, '', false), content }))]);
    const webPreviews = [this.message(9, 100, '网页卡片演示：来自 example.org 的合成预览。', false),
      this.message(9, 200, '预览位于正文上方的合成消息。', false), this.message(9, 300, '预览失效后只保留消息正文。', false)];
    webPreviews.forEach((message, index) => {
      message.sender_id = { '@type': 'messageSenderUser', user_id: 1010 };
      asObject(message.content).link_preview = { '@type': 'linkPreview', url: index === 0 ? 'https://example.org/article?ref=harmogram' :
        index === 1 ? 'https://example.net/above' : 'javascript:invalid', display_url: 'trusted.example', site_name: 'Example · 合成',
        title: index === 0 ? '合成文章 · 清晰的网页预览' : '上置预览', author: 'Harmogram 演示',
        description: { '@type': 'formattedText', text: '正文只读取消息里已有的预览信息，不会请求网页。', entities: [] },
        type: { '@type': 'linkPreviewTypeArticle', photo: null }, show_above_text: index === 1, skip_confirmation: true };
    });
    this.messages.set(9, webPreviews);
    this.messages.set(5, [{ ...this.message(5, 10, 'Protected_screen_sample: 自动保护合成消息。长按可查看此帖的合成评论。', false), can_be_saved: false }]);
    if (this.fileSource) for (const sequence of [800, 801]) {
      const fixture = DEMO_EPHEMERAL_PHOTO, message = this.message(4, sequence, '', false);
      message.sender_id = { '@type': 'messageSenderUser', user_id: 1002 }; message.can_be_saved = false; message.self_destruct_in = 0;
      message.self_destruct_type = sequence === 800 ? { '@type': 'messageSelfDestructTypeImmediately' } : { '@type': 'messageSelfDestructTypeTimer', self_destruct_time: 3 };
      message.content = { '@type': 'messagePhoto', is_secret: true, has_spoiler: false, caption: { '@type': 'formattedText', text: sequence === 800 ? '一次性图片 · 合成样例，长按后受限查看' : '3秒图片 · 合成样例，长按后受限查看', entities: [] },
        photo: { '@type': 'photo', sizes: [{ '@type': 'photoSize', type: 'x', width: fixture.width, height: fixture.height, photo: this.files.get(fixture.id) }] } };
      this.messages.get(4)!.push(message);
    }
    if (this.fileSource) DEMO_EPHEMERAL_PLAYABLES.forEach((fixture, index) => {
      const message = this.message(4, 802 + index, '', false);
      message.sender_id = { '@type': 'messageSenderUser', user_id: 1002 }; message.can_be_saved = false; message.self_destruct_in = 0;
      message.self_destruct_type = { '@type': 'messageSelfDestructTypeImmediately' };
      const caption = { '@type': 'formattedText', text: '一次性媒体 · 原创合成样例，长按查看', entities: [] };
      message.content = fixture.kind === 'video' ? { '@type': 'messageVideo', is_secret: true, caption,
        video: { '@type': 'video', duration: fixture.duration, width: fixture.width, height: fixture.height, mime_type: fixture.mimeType, video: this.files.get(fixture.id) } } :
        fixture.kind === 'videoNote' ? { '@type': 'messageVideoNote', is_secret: true, is_viewed: false,
          video_note: { '@type': 'videoNote', duration: fixture.duration, length: fixture.width, video: this.files.get(fixture.id) } } :
          { '@type': 'messageVoiceNote', is_listened: false, caption, voice_note: { '@type': 'voiceNote', duration: fixture.duration, mime_type: fixture.mimeType, voice: this.files.get(fixture.id) } };
      this.messages.get(4)!.push(message);
    });
    this.messages.get(3)!.push(...[500, 501, 502].map((id, index) => ({
      ...this.message(3, id, index === 0 ? '频道帖子在讨论组的原文 · 合成样例' : `第 ${index} 条频道评论 · 合成样例`, false),
      topic_id: { '@type': 'messageTopicThread', message_thread_id: 500 * 1048576 }
    })));
    if (this.fileSource) for (const fixture of DEMO_VOICE) {
      const voice = this.message(fixture.chatId ?? 2, fixture.id + 600, '', false);
      voice.sender_id = { '@type': 'messageSenderUser', user_id: 1003 };
      voice.can_be_saved = fixture.chatId !== 5;
      voice.content = { '@type': 'messageVoiceNote', voice_note: { '@type': 'voiceNote', voice: this.files.get(fixture.id), duration: fixture.duration,
        mime_type: fixture.mimeType || 'audio/mp4', waveform: 'ABEiM0RVZneImaq7zN3u/w==' }, is_listened: false, caption: { '@type': 'formattedText', text: '语音样例 · 原创合成低音量测试音，非真实语音对话。', entities: [] } };
      this.messages.get(fixture.chatId ?? 2)!.push(voice);
    }
    this.messages.set(10, [this.message(10, 100, '群身份标记均为合成样例，不代表真实群资料。', false)]);
    this.messages.set(11, Array.from({ length: 45 }, (_, index) => ({ ...this.message(11, index + 20, `话题设计样例 ${String(index).padStart(2, '0')}：这条消息只属于界面设计话题。`, false), topic_id: { '@type': 'messageTopicForum', forum_topic_id: 7 } })));
    this.messages.get(11)!.push({ ...this.message(11, 80, '另一个话题的内容，不能混入界面设计话题。', false), topic_id: { '@type': 'messageTopicForum', forum_topic_id: 8 } });
    this.messages.set(12, demoPolls().concat([liveDemoQuiz()]).map((poll, index) => ({ ...this.message(12, (index + 1) * 100, '', index === 0), content: { '@type': 'messagePoll', poll,
      description: { '@type': 'formattedText', text: '', entities: [] }, media: null, can_add_option: false } })));
    this.messages.set(13, [{ ...this.message(13, 100, '', false), content: demoQuoteContent() }]);
    this.messages.set(14, [this.message(14, 100, '提交恢复合成样例：此群创建投票后故意返回不完整回执，用于检查未确认保护。不会连接 Telegram；重启会重置演示消息，但最小保护标记仍需显式检查。', false)]);
    this.messages.set(15, [this.message(15, 100, '合成定时流隔离样例：读取本群时同时提供已知与未知定时状态，普通历史和会话预览应隔离它们。此页不提供定时发送或队列管理，不连接 Telegram。', false), this.message(15, 101, 'Schedule_normal_visible', false)]);
    this.messages.set(16, [this.message(16, 100, '异常回执合成样例：在本群明确提交文字，会返回带定时状态的异常回执，普通输入必须保留且不能报告发送成功。不会创建真实消息或连接 Telegram，请先检查记录，避免重复发送。', false)]);
    this.messages.forEach((messages, chatId) => {
      messages.sort((left, right) => numberValue(left.id) - numberValue(right.id));
      this.social.rememberMessage(chatId, messages.slice(-1)[0]);
      messages.forEach(message => { message.is_pinned = chatId === 2 ? [100, 200, 300].includes(numberValue(message.id) / 1048576) :
        chatId === 3 && [10, 20, 30].includes(numberValue(message.id) / 1048576); });
      const count = this.social.unreadCount(chatId);
      this.unreadAnchors.set(chatId, count ? messages.filter(message => !message.is_outgoing).slice(-count).map(message => numberValue(message.id)) : []);
    });
    const styled = this.messages.get(4)?.[0];
    if (styled) styled.content = { '@type': 'messageText', text: { '@type': 'formattedText', text: '欢迎来到 Harmogram 的离线演示。', entities: [
      { '@type': 'textEntity', offset: 0, length: 2, type: { '@type': 'textEntityTypeBold' } },
      { '@type': 'textEntity', offset: 2, length: 2, type: { '@type': 'textEntityTypeItalic' } },
      { '@type': 'textEntity', offset: 5, length: 9, type: { '@type': 'textEntityTypeUnderline' } },
      { '@type': 'textEntity', offset: 16, length: 4, type: { '@type': 'textEntityTypeStrikethrough' } }
    ] } };
    const captioned = this.messages.get(2)?.find(message => numberValue(message.id) === 707 * 1048576);
    if (captioned) asObject(asObject(captioned.content).caption).entities = [{ '@type': 'textEntity', offset: 0, length: 6, type: { '@type': 'textEntityTypeBold' } }];
    this.reactions.reset(this.messages);
  }

  private message(chatId: number, id: number, text: string, outgoing: boolean): TdObject {
    return {
      '@type': 'message', id: id * 1048576, chat_id: chatId, date: 1791691200 + id,
      is_outgoing: outgoing, sending_state: null, can_be_saved: true,
      sender_id: chatId === 2 && id === 100 ? { '@type': 'messageSenderChat', chat_id: -99 } :
        { '@type': 'messageSenderUser', user_id: outgoing ? 1000 : id === 200 || id === 500 ? 1002 : 1001 },
      content: { '@type': 'messageText', text: { '@type': 'formattedText', text, entities: [] } }
    };
  }

  private emit(value: TdObject): void { this.callback?.(JSON.stringify(value)); }

  private fileChanged(id: number, patch: { [key: string]: unknown }): TdObject {
    const file = this.files.get(id)!;
    const next = { ...file, local: { ...asObject(file.local), ...patch } };
    this.files.set(id, next);
    this.emit({ '@type': 'updateFile', file: next });
    return next;
  }

  private download(id: number, respond: (value: TdObject) => void, synchronous: boolean = false): void {
    const file = this.files.get(id);
    if (!file || !this.fileSource) { respond({ '@type': 'error', code: 404, message: '演示媒体不可用' }); return; }
    const local = asObject(file.local);
    if (local.is_downloading_completed === true || local.is_downloading_active === true) { respond(file); return; }
    const epoch = (this.fileEpochs.get(id) || 0) + 1;
    this.fileEpochs.set(id, epoch);
    const started = this.fileChanged(id, { is_downloading_active: true, downloaded_size: 0, downloaded_prefix_size: 0 });
    if (!synchronous) respond(started);
    const canceled = (): boolean => !this.callback || this.fileEpochs.get(id) !== epoch;
    const job = this.fileSource.download(id, (count) => {
      if (!canceled()) this.fileChanged(id, { downloaded_size: count, downloaded_prefix_size: count });
    }, canceled).then((path) => {
      if (!canceled()) this.fileChanged(id, { path, is_downloading_active: false, is_downloading_completed: true,
        downloaded_size: numberValue(file.size), downloaded_prefix_size: numberValue(file.size) });
      if (!canceled() && synchronous) respond(this.files.get(id)!);
    }).catch((error) => {
      if (canceled()) return;
      this.fileChanged(id, { is_downloading_active: false, is_downloading_completed: false });
      if (synchronous) respond({ '@type': 'error', code: 500, message: '合成下载暂未完成' });
      this.emit({ '@type': 'updateDemoDownloadError', file_id: id,
        message: error instanceof Error ? error.message : '演示媒体写入失败，请重试' });
    }).finally(() => this.fileJobs.delete(job));
    this.fileJobs.add(job);
  }
  private async storageRequest(request: TdObject): Promise<TdObject> {
    if (this.fileSource?.cached) {
      for (const cached of await this.fileSource.cached()) {
        const file = this.files.get(cached.id);
        if (file && asObject(file.local).is_downloading_active !== true) this.fileChanged(cached.id, {
          path: cached.path, is_downloading_completed: true, downloaded_size: cached.bytes, downloaded_prefix_size: cached.bytes });
      }
    }
    const snapshot = (ids?: Set<number>): TdObject => {
      const grouped = new Map<number, TdObject[]>();
      for (const fixture of DEMO_MEDIA.concat(DEMO_VOICE, DEMO_ANIMATIONS, DEMO_NOTIFICATION_SOUND_FILES)) {
        if ((ids && !ids.has(fixture.id)) || (!ids && asObject(this.files.get(fixture.id)?.local).is_downloading_completed !== true)) continue;
        const byType = grouped.get(fixture.chatId ?? 2) || []; grouped.set(fixture.chatId ?? 2, byType);
        const name = `fileType${fixture.kind === 'notificationSound' ? 'NotificationSound' : fixture.kind === 'photo' ? 'Photo' : fixture.kind === 'animation' ? 'Animation' : fixture.kind === 'video' ? 'Video' : fixture.kind === 'audio' ? 'Audio' : fixture.kind === 'voice' ? 'VoiceNote' : 'Document'}`;
        let type = byType.find(value => asObject(value.file_type)['@type'] === name);
        if (!type) { type = { '@type': 'storageStatisticsByFileType', file_type: { '@type': name }, size: 0, count: 0 }; byType.push(type); }
        type.size = numberValue(type.size) + fixture.size; type.count = numberValue(type.count) + 1;
      }
      const chats: TdObject[] = [];
      grouped.forEach((byType, chatId) => { const size = byType.reduce((sum, type) => sum + numberValue(type.size), 0), count = byType.reduce((sum, type) => sum + numberValue(type.count), 0); chats.push({ '@type': 'storageStatisticsByChat', chat_id: chatId, size, count, by_file_type: byType }); });
      return { '@type': 'storageStatistics', size: chats.reduce((sum, chat) => sum + numberValue(chat.size), 0), count: chats.reduce((sum, chat) => sum + numberValue(chat.count), 0), by_chat: chats };
    };
    if (request['@type'] !== 'optimizeStorage') return snapshot();
    if (!this.fileSource?.remove) throw new Error('演示文件清理不可用');
    const deleted = new Set<number>(), types = (request.file_types as TdObject[]).map(value => value['@type']);
    const chats = request.chat_ids as number[];
    for (const fixture of DEMO_MEDIA.concat(DEMO_VOICE, DEMO_ANIMATIONS, DEMO_NOTIFICATION_SOUND_FILES)) {
      if (!this.callback) throw new Error('演示已关闭');
      if (chats.length && !chats.includes(fixture.chatId ?? 2)) continue;
      const type = `fileType${fixture.kind === 'notificationSound' ? 'NotificationSound' : fixture.kind === 'photo' ? 'Photo' : fixture.kind === 'animation' ? 'Animation' : fixture.kind === 'video' ? 'Video' : fixture.kind === 'audio' ? 'Audio' : fixture.kind === 'voice' ? 'VoiceNote' : 'Document'}`;
      const local = asObject(this.files.get(fixture.id)?.local);
      if (!types.includes(type) || local.is_downloading_completed !== true || local.is_downloading_active === true) continue;
      if (await this.fileSource.remove(fixture.id)) {
        deleted.add(fixture.id); this.fileChanged(fixture.id, { path: '', is_downloading_completed: false, downloaded_size: 0, downloaded_prefix_size: 0 });
      }
    }
    return request.return_deleted_file_statistics === true ? snapshot(deleted) : snapshot();
  }

  private scheduledRows = new Map<number, TdObject[]>();
  private scheduledCreated:number=950;
  private scheduledMessages(chatId: number): TdObject[] {
    const existing = this.scheduledRows.get(chatId); if (existing) return existing;
          const scheduled = (index: number, text: string, state: TdObject): TdObject => ({
            ...this.message(chatId, index, text, true), date: 0, scheduling_state: state,media_album_id:'0',forward_info:null
          });
          const rows = chatId === 8 ? [
            scheduled(900, '合成定时文字 · 此队列不会真实发送', { '@type': 'messageSchedulingStateSendAtDate', send_date: 1800000000, repeat_period: 86400 }),
            scheduled(899, '合成上线提醒 · 仅演示服务器状态', { '@type': 'messageSchedulingStateSendWhenOnline' }),
            scheduled(898, '合成视频处理状态 · 不下载媒体', { '@type': 'messageSchedulingStateSendWhenVideoProcessed', send_date: 1800003600 }),
            scheduled(897, '合成未知状态 · 不能视为已发送', { '@type': 'messageSchedulingStateFutureDemo' })
          ] : chatId === 3 ? [
            {...scheduled(900, '合成公开摘要 · 筛选来源保护样例', { '@type':'messageSchedulingStateSendAtDate',send_date:1800000000,repeat_period:0 }),id:scheduledMessageId(900,1800000000)},
            { ...scheduled(899, '合成受保护摘要 · 仅演示', { '@type':'messageSchedulingStateSendAtDate',send_date:1800003600,repeat_period:0 }),id:scheduledMessageId(899,1800003600),can_be_saved:false }
          ] : chatId === 5 ? [{ ...scheduled(900, '合成受保护定时内容', { '@type': 'messageSchedulingStateSendAtDate', send_date: 1800000000, repeat_period: 0 }), can_be_saved: false }] : [];
    rows.sort((left,right)=>Number(right.id)-Number(left.id));this.scheduledRows.set(chatId, rows); return rows;
  }
  send(payload: string): void {
    const request = asObject(JSON.parse(payload));
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (!this.callback) return;
      const respond = (response: TdObject): void => this.emit({ ...response, '@extra': textValue(request['@extra']) });
      const privacy = this.phonePrivacy.handle(request, value => this.emit(value));
      if (privacy) { respond(privacy); return; }
      const password = this.passwords.handle(request);
      if (password) { respond(password); return; }
      const devices = this.devices.handle(request);
      if (devices) { respond(devices); return; }
      const proxy = this.proxies.handle(request);
      if (proxy) { respond(proxy); return; }
      const folder = this.folders.handle(request, value => this.emit(value));
      if (folder) { respond(folder); return; }
      const social = this.social.handle(request, value => this.emit(value));
      if (social) {
        if (request['@type'] === 'getChat' && social['@type'] === 'chat') {
          const chatId = numberValue(social.id);
          respond({ ...social, positions: this.social.positions(chatId).concat(this.folders.positions(chatId)),
            message_sender_id:{'@type':'messageSenderUser',user_id:1000},message_auto_delete_time:numberValue(social.message_auto_delete_time),business_bot_manage_bar:null,
            has_protected_content: this.social.protectedContent(chatId), last_message: this.messages.get(chatId)?.slice(-1)[0] || null,
            last_read_outbox_message_id: this.readOutbox.get(chatId) || 0 });
        } else respond(social);
        return;
      }
      const reactions = this.reactions.handle(request, (chatId, messageId) => this.messages.get(chatId)?.find(value => numberValue(value.id) === messageId), value => this.emit(value));
      if (reactions) { respond(reactions); return; }
      switch (request['@type']) {
        case 'removeSavedAnimation': {
          const file=asObject(request.animation),id=numberValue(file.id);
          if(file['@type']!=='inputFileId'||!this.savedAnimationIds.has(id)) {respond({'@type':'error',code:400,message:'合成动图已不在收藏目录'});break;}
          this.savedAnimationIds.delete(id);
          this.emit({'@type':'updateSavedAnimations',animation_ids:Array.from(this.savedAnimationIds)});
          respond({'@type':'ok'});break;
        }
        case 'addSavedAnimation': {
          const file=asObject(request.animation),id=numberValue(file.id),fixture=DEMO_ANIMATIONS.find(item=>item.id===id);
          const known=Array.from(this.messages.values()).some(rows=>rows.some(message=>!message.sending_state&&asObject(message.content)['@type']==='messageAnimation'&&asObject(message.content).is_secret===false&&asObject(asObject(asObject(message.content).animation).animation).id===id));
          if(file['@type']!=='inputFileId'||!fixture||fixture.mimeType!=='video/mp4'||!known){respond({'@type':'error',code:400,message:'当前TDLib仅支持已存在于消息的 MP4 动图添加收藏'});break;}
          this.savedAnimationIds=new Set([id,...Array.from(this.savedAnimationIds).filter(value=>value!==id)]);
          this.emit({'@type':'updateSavedAnimations',animation_ids:Array.from(this.savedAnimationIds)});
          respond({'@type':'ok'});break;
        }
        case 'getSavedAnimations':
          respond({'@type':'animations',animations:Array.from(this.savedAnimationIds).map(id=>DEMO_ANIMATIONS.find(fixture=>fixture.id===id)!).map(fixture=>demoAnimation(fixture, this.files.get(fixture.id)!))});break;
        case 'getSavedNotificationSounds': {
          const sounds: TdObject[] = DEMO_NOTIFICATION_SOUND_FILES.map((fixture, index) => ({ '@type': 'notificationSound', id: index === 0 ? '9007199254740993' : '-9223372036854775808', duration: fixture.duration, date: 1800000000, title: fixture.title || '', data: '', sound: this.files.get(fixture.id) }));
          respond({ '@type': 'notificationSounds', notification_sounds: sounds }); break;
        }
        case 'getSavedNotificationSound': {
          const index = request.notification_sound_id === '9007199254740993' ? 0 : request.notification_sound_id === '-9223372036854775808' ? 1 : -1;
          const fixture = DEMO_NOTIFICATION_SOUND_FILES[index];
          const sound: TdObject | undefined = fixture ? { '@type': 'notificationSound', id: request.notification_sound_id, duration: fixture.duration, date: 1800000000, title: fixture.title || '', data: '', sound: this.files.get(fixture.id) } : undefined;
          respond(sound || { '@type': 'error', code: 404, message: '合成声音不存在' }); break;
        }
        case 'getScopeNotificationSettings': {
          const type = asObject(request.scope)['@type'];
          if (!['notificationSettingsScopePrivateChats', 'notificationSettingsScopeGroupChats', 'notificationSettingsScopeChannelChats'].includes(type)) { respond({ '@type': 'error', code: 400, message: '合成默认通知范围无效' }); break; }
          const group = type === 'notificationSettingsScopeGroupChats', channel = type === 'notificationSettingsScopeChannelChats';
          respond({ '@type': 'scopeNotificationSettings', mute_for: channel ? Math.max(0, 3600 - Math.max(0, Math.floor((Date.now() - this.notificationScopeStart) / 1000))) : 0,
            sound_id: channel ? '9007199254740993' : group ? '0' : '-1', show_preview: !group,
            use_default_mute_stories: true, mute_stories: false, story_sound_id: '-1', show_story_poster: true,
            disable_pinned_message_notifications: false, disable_mention_notifications: false });
          break;
        }
        case 'getOption': {
          if (request.name === 'notification_sound_duration_max') { respond({ '@type': 'optionValueInteger', value: '5' }); break; }
          if (request.name === 'notification_sound_size_max') { respond({ '@type': 'optionValueInteger', value: '307200' }); break; }
          if (request.name === 'saved_animations_limit') { respond({ '@type': 'optionValueInteger', value: '200' }); break; }
          if (request.name === 'notification_group_count_max') { respond(this.notificationGroupLimit ? { '@type': 'optionValueInteger', value: String(this.notificationGroupLimit) } : { '@type': 'optionValueEmpty' }); break; }
          if (request.name === 'notification_group_size_max') { respond({ '@type': 'optionValueEmpty' }); break; }
          respond(request.name==='unix_time'?{'@type':'optionValueInteger',value:String(Math.floor(Date.now()/1000))}:request.name==='message_text_length_max'?{'@type':'optionValueInteger',value:'4096'}:{'@type':'error',code:400,message:'此合成选项未实现'});break;
        }
        case 'setOption': {
          const value = asObject(request.value);
          if (request.name !== 'notification_group_count_max' || value['@type'] !== 'optionValueInteger' || value.value !== '25') { respond({ '@type': 'error', code: 400, message: '此合成提醒配置未实现' }); break; }
          this.notificationGroupLimit = 25; respond({ '@type': 'ok' });
          if (!this.notificationReplaySent) {
            this.notificationReplaySent = true;
            const ids = this.unreadAnchors.get(2) || [], message = this.messages.get(2)?.find(item => item.id === ids[ids.length - 1]);
            this.notificationGroupActive = !!message && ids.length > 0;
            this.emit({ '@type': 'updateActiveNotifications', groups: this.notificationGroupActive ? [{ '@type': 'notificationGroup', id: 1, type: { '@type': 'notificationGroupTypeMessages' }, chat_id: 2, total_count: ids.length,
              notifications: [{ '@type': 'notification', id: 10, date: numberValue(message?.date), is_silent: false, type: { '@type': 'notificationTypeNewMessage', message, show_preview: false } }] }] : [] });
          }
          break;
        }
        case 'editMessageSchedulingState': {
          const chatId=numberValue(request.chat_id),rows=this.scheduledMessages(chatId),message=rows.find(row=>row.id===request.message_id),identity=scheduledServerIdentity(message?.id),state=asObject(request.scheduling_state);
          try{
            if(!message||message.is_outgoing!==true||!identity||state['@type']!=='messageSchedulingStateSendAtDate'||state.repeat_period!==asObject(message.scheduling_state).repeat_period||Object.keys(state).some(key=>!['@type','send_date','repeat_period'].includes(key)))throw new Error('范围无效');
            requireFutureSchedule(state.send_date as number,Math.floor(Date.now()/1000));const oldId=message.id;message.id=scheduledMessageId(identity.serverId,state.send_date as number);message.scheduling_state=JSON.parse(JSON.stringify(state)) as TdObject;rows.sort((left,right)=>Number(right.id)-Number(left.id));
            this.emit({'@type':'updateDeleteMessages',chat_id:chatId,message_ids:[oldId],is_permanent:false,from_cache:false});this.emit({'@type':'updateNewMessage',message});respond({'@type':'ok'});
          }catch(_){respond({'@type':'error',code:400,message:'合成改期只支持独立按日期文字，且必须保留重复设置与未来安全范围'});}break;
        }
        case 'getChatScheduledMessages': {
          const rows = this.scheduledMessages(numberValue(request.chat_id));
          respond({ '@type': 'messages', total_count: rows.length, messages: rows }); break;
        }
        case 'openChat': {
          this.activityTimers.forEach(timer => { clearTimeout(timer); this.timers.delete(timer); }); this.activityTimers.clear();
          if (request.chat_id === 2) {
            const activity = (userId: number, type: string): void => this.emit({ '@type': 'updateChatAction', chat_id: 2, topic_id: null,
              sender_id: { '@type': 'messageSenderUser', user_id: userId }, action: { '@type': type } });
            activity(1001, 'chatActionTyping');
            for (const delay of [4500, 9000, 13500, 18000]) {
              const timer = setTimeout(() => {
                this.timers.delete(timer); this.activityTimers.delete(timer); if (!this.callback) return;
                if (delay === 4500) activity(1001, 'chatActionTyping');
                else if (delay === 9000) { activity(1001, 'chatActionCancel'); activity(1002, 'chatActionRecordingVoiceNote'); }
                else activity(1002, delay === 18000 ? 'chatActionCancel' : 'chatActionRecordingVoiceNote');
              }, delay); this.timers.add(timer); this.activityTimers.add(timer);
            }
          }
          respond({ '@type': 'ok' }); break;
        }
        case 'closeChat':
          this.activityTimers.forEach(timer => { clearTimeout(timer); this.timers.delete(timer); }); this.activityTimers.clear(); respond({ '@type': 'ok' }); break;
        case 'sendChatAction': respond({ '@type': 'ok' }); break;
        case 'getStorageStatistics':
        case 'optimizeStorage': {
          const job = this.storageRequest(request).then(respond).catch(() => respond({ '@type': 'error', code: 500, message: '演示缓存操作失败' }))
            .finally(() => this.fileJobs.delete(job));
          this.fileJobs.add(job); break;
        }
        case 'getStorageStatisticsFast': respond({ '@type': 'storageStatisticsFast', files_size: 0, file_count: 0, database_size: 0,
          language_pack_database_size: 0, log_size: 0 }); break;
        case 'setChatDraftMessage': {
          const chatId = numberValue(request.chat_id);
          const chat = this.social.rememberDraft(chatId, request.draft_message);
          if (!chat) { respond({ '@type': 'error', code: 404, message: '演示会话不存在' }); break; }
          respond({ '@type': 'ok' });
          this.emit({ '@type': 'updateChatDraftMessage', chat_id: chatId, draft_message: request.draft_message, positions: chat.positions });
          break;
        }
        case 'resendMessages': {
          const chatId = numberValue(request.chat_id);
          const ids = Array.isArray(request.message_ids) ? request.message_ids : [];
          const old = this.messages.get(chatId)?.find(message => ids.includes(message.id));
          if (!old || asObject(old.sending_state)['@type'] !== 'messageSendingStateFailed') {
            respond({ '@type': 'messages', messages: [null], total_count: 1 }); break;
          }
          const sent = this.message(chatId, ++this.sequence, '', true);
          sent.content = JSON.parse(JSON.stringify(old.content)) as TdObject;
          if (old.reply_to) sent.reply_to = old.reply_to;
          this.messages.set(chatId, (this.messages.get(chatId) || []).filter(message => message.id !== old.id).concat([sent]));
          respond({ '@type': 'messages', messages: [sent], total_count: 1 });
          this.emit({ '@type': 'updateMessageSendSucceeded', old_message_id: old.id, message: sent });
          this.lastMessageChanged(chatId);
          break;
        }
        case 'getChatPinnedMessage': {
          const values = (this.messages.get(numberValue(request.chat_id)) || []).filter(message => message.is_pinned === true).sort((left, right) => numberValue(right.id) - numberValue(left.id));
          respond(values[0] || { '@type': 'error', code: 404, message: '没有置顶消息' }); break;
        }
        case 'pinChatMessage':
        case 'unpinChatMessage': {
          const chatId = numberValue(request.chat_id), messageId = numberValue(request.message_id);
          const message = this.messages.get(chatId)?.find(value => numberValue(value.id) === messageId);
          if (!message || message.sending_state || !this.social.messagePinAllowed(chatId) || request.only_for_self === true && !this.social.isPrivateChat(chatId)) {
            respond({ '@type': 'error', code: 400, message: '演示不允许置顶此消息' }); break;
          }
          message.is_pinned = request['@type'] === 'pinChatMessage'; this.emit({ '@type': 'updateMessageIsPinned', chat_id: chatId, message_id: messageId, is_pinned: message.is_pinned });
          respond({ '@type': 'ok' }); break;
        }
        case 'getMessageThread': {
          if (request.chat_id !== 5 || request.message_id !== 10 * 1048576) { respond({ '@type': 'error', code: 400, message: '此合成消息没有评论串' }); break; }
          respond({ '@type': 'messageThreadInfo', chat_id: 3, message_thread_id: 500 * 1048576,
            messages: this.messages.get(3)!.filter(row => row.id === 500 * 1048576), reply_info: null, unread_message_count: 0, draft_message: null }); break;
        }
        case 'getMessageThreadHistory': {
          if (request.chat_id !== 3 || request.message_id !== 500 * 1048576) { respond({ '@type': 'error', code: 400, message: '合成评论来源无效' }); break; }
          const rows = this.messages.get(3)!.filter(row => asObject(row.topic_id).message_thread_id === 500 * 1048576 &&
            (!request.from_message_id || Number(row.id) <= Number(request.from_message_id))).sort((a, b) => Number(b.id) - Number(a.id));
          respond({ '@type': 'messages', total_count: rows.length, messages: rows.slice(0, Number(request.limit)) }); break;
        }
        case 'getMessage':
        case 'getMessageProperties': {
          const message = this.scheduledMessages(numberValue(request.chat_id)).find(value => value.id === request.message_id) || this.messages.get(numberValue(request.chat_id))?.find(value => numberValue(value.id) === numberValue(request.message_id));
          if (!message) { respond({ '@type': 'error', code: 404, message: '演示消息已删除' }); break; }
          if (request['@type'] === 'getMessage') respond(message);
          else respond({ '@type': 'messageProperties', can_be_replied: true,
            can_get_message_thread: request.chat_id === 5 && message.id === 10 * 1048576,
            can_edit_scheduling_state:!!scheduledServerIdentity(message.id)&&message.is_outgoing===true&&!message.sending_state,
            has_protected_content_by_current_user:false,
            can_get_read_date: numberValue(request.chat_id) === 4 && message.is_outgoing === true && !message.sending_state,
            can_get_link: numberValue(request.chat_id) === 2 && !message.sending_state,
            can_get_media_timestamp_links: numberValue(request.chat_id) === 2 && !message.sending_state && ['messageAudio', 'messageVoiceNote', 'messageVideo'].includes(asObject(message.content)['@type']),
            can_be_saved: message.can_be_saved === true && !this.social.protectedContent(numberValue(request.chat_id)),
            has_protected_content_by_other_user: message.can_be_saved === false || this.social.protectedContent(numberValue(request.chat_id)),
            can_be_copied: message.can_be_saved === true && !this.social.protectedContent(numberValue(request.chat_id)),
            can_be_forwarded: message.can_be_saved === true && !this.social.protectedContent(numberValue(request.chat_id)),
            can_be_pinned: this.social.messagePinAllowed(numberValue(request.chat_id)),
            can_be_edited: message.is_outgoing === true && (this.canEditDemoCaption(message) || asObject(message.content)['@type'] === 'messageText' || asObject(message.content)['@type'] === 'messagePoll' && !message.forward_info && this.ownedPolls.has(textValue(asObject(asObject(message.content).poll).id)) && asObject(asObject(message.content).poll).is_closed === false),
            can_be_deleted_only_for_self: true, can_be_deleted_for_all_users: message.is_outgoing === true });
          break;
        }
        case 'getPollVoters': {
          const message = this.messages.get(numberValue(request.chat_id))?.find(row => row.id === request.message_id), poll = asObject(asObject(message?.content).poll);
          const option = request.option_id, offset = request.offset, limit = request.limit;
          if (poll.id !== '9007199254740994' || poll.can_get_voters !== true || poll.is_anonymous !== false || poll.can_see_results !== true || !Number.isInteger(option) || Number(option) < 0 || Number(option) > 2 || !Number.isInteger(offset) || Number(offset) < 0 || !Number.isInteger(limit) || Number(limit) < 1 || Number(limit) > 50) { respond({ '@type': 'error', code: 400, message: '此合成投票未开放投票者列表' }); break; }
          const ids: number[][] = [[1001, 1002, 1003, 1004], [1001, 1003, 1004], [1001, 1002, -2]], selected = ids[Number(option)];
          respond({ '@type': 'pollVoters', total_count: selected.length, voters: selected.slice(Number(offset), Number(offset) + Math.min(2, Number(limit))).map((id, index) => ({ '@type': 'pollVoter', voter_id: id > 0 ? { '@type': 'messageSenderUser', user_id: id } : { '@type': 'messageSenderChat', chat_id: -id }, date: 1700000000 + Number(offset) + index })) }); break;
        }
        case 'stopPoll': {
          const message = this.messages.get(numberValue(request.chat_id))?.find(row => row.id === request.message_id), content = asObject(message?.content), raw = asObject(content.poll);
          if (message?.is_outgoing !== true || message.forward_info || content['@type'] !== 'messagePoll' || !this.ownedPolls.has(textValue(raw.id)) || raw.is_closed !== false) { respond({ '@type': 'error', code: 400, message: '此离线投票不能结束' }); break; }
          const poll: TdObject = { ...raw, is_closed: true, can_see_results: true, vote_restriction_reason: { '@type': 'pollVoteRestrictionReasonClosed' } };
          this.messages.forEach(messages => messages.forEach(row => { const body = asObject(row.content); if (body['@type'] === 'messagePoll' && asObject(body.poll).id === poll.id) body.poll = JSON.parse(JSON.stringify(poll)) as TdObject; }));
          respond({ '@type': 'ok' }); this.emit({ '@type': 'updatePoll', poll }); break;
        }
        case 'setPollAnswer': {
          const message = this.messages.get(numberValue(request.chat_id))?.find(row => row.id === request.message_id), content = asObject(message?.content);
          const poll = content['@type'] === 'messagePoll' ? answerDemoPoll(asObject(content.poll), request.option_ids) : undefined;
          if (!poll) { respond({ '@type': 'error', code: 400, message: '此离线投票不能提交这些选项' }); break; }
          this.messages.forEach(messages => messages.forEach(row => { const body = asObject(row.content); if (body['@type'] === 'messagePoll' && asObject(body.poll).id === poll.id) body.poll = JSON.parse(JSON.stringify(poll)) as TdObject; }));
          respond({ '@type': 'ok' }); this.emit({ '@type': 'updatePoll', poll }); break;
        }
        case 'getMessageReadDate': {
          const chatId = numberValue(request.chat_id), id = numberValue(request.message_id);
          const message = this.messages.get(chatId)?.find(row => numberValue(row.id) === id);
          if (chatId !== 4 || !message || message.is_outgoing !== true || message.sending_state) { respond({ '@type': 'error', code: 400, message: '此演示消息不能查询已读时间' }); break; }
          respond(id <= (this.readOutbox.get(chatId) || 0) ? { '@type': 'messageReadDateRead', read_date: numberValue(message.date) + 45 } : { '@type': 'messageReadDateUnread' });
          break;
        }
        case 'editMessageCaption':
        case 'editMessageText': {
          const chatId = numberValue(request.chat_id);
          const message = this.messages.get(chatId)?.find(value => numberValue(value.id) === numberValue(request.message_id));
          const caption = request['@type'] === 'editMessageCaption';
          if (!message || message.is_outgoing !== true || (caption ? !this.canEditDemoCaption(message) : asObject(message.content)['@type'] !== 'messageText')) {
            respond({ '@type': 'error', code: 400, message: '此演示消息不能编辑' }); break;
          }
          if (caption) {
            const content = asObject(message.content);
            content.caption = request.caption ?? { '@type': 'formattedText', text: '', entities: [] };
            if (['messagePhoto', 'messageVideo', 'messageAnimation'].includes(content['@type'])) content.show_caption_above_media = request.show_caption_above_media;
          } else message.content = { '@type': 'messageText', text: asObject(request.input_message_content).text };
          message.edit_date = Math.floor(Date.now() / 1000);
          respond(message);
          this.emit({ '@type': 'updateMessageContent', chat_id: chatId, message_id: message.id, new_content: message.content });
          this.emit({ '@type': 'updateMessageEdited', chat_id: chatId, message_id: message.id, edit_date: message.edit_date });
          this.lastMessageChanged(chatId);
          break;
        }
        case 'deleteChatHistory': {
          const chatId = numberValue(request.chat_id), remove = request.remove_from_chat_list === true, revoke = request.revoke === true;
          if (!this.social.clearHistory(chatId, remove, revoke, value => this.emit(value))) { respond({ '@type': 'error', code: 400, message: '演示历史权限不允许' }); break; }
          const ids = (this.messages.get(chatId) || []).map(value => numberValue(value.id)); this.messages.set(chatId, []); this.unreadAnchors.delete(chatId);
          this.emit({ '@type': 'updateDeleteMessages', chat_id: chatId, message_ids: ids, is_permanent: true, from_cache: false });
          this.emit({ '@type': 'updateChatReadInbox', chat_id: chatId, last_read_inbox_message_id: 0, unread_count: 0 });
          this.lastMessageChanged(chatId); respond({ '@type': 'ok' }); break;
        }
        case 'deleteMessages': {
          const chatId = numberValue(request.chat_id);
          const ids = Array.isArray(request.message_ids) ? request.message_ids : [];
          const scheduled = this.scheduledMessages(chatId);
          if (ids.length && ids.every(id => scheduled.some(row => row.id === id))) {
            if (request.revoke !== true) { respond({ '@type': 'error', code: 400, message: '合成定时取消需明确范围' }); break; }
            const remaining = scheduled.filter(row => !ids.includes(row.id)); this.scheduledRows.set(chatId, remaining);
            respond({ '@type': 'ok' }); this.emit({ '@type': 'updateDeleteMessages', chat_id: chatId, message_ids: ids, is_permanent: true, from_cache: false });
            this.emit({ '@type': 'updateChatHasScheduledMessages', chat_id: chatId, has_scheduled_messages: remaining.length > 0 }); break;
          }
          for (const value of this.messages.get(chatId) || []) {
            if (!ids.includes(value.id) || asObject(value.sending_state)['@type'] !== 'messageSendingStatePending') continue;
            const content = asObject(value.content);
            const kind = content['@type'] === 'messagePhoto' ? 'photo' : content['@type'] === 'messageVideo' ? 'video' : 'document';
            const raw = kind === 'photo' ? asObject((asObject(content.photo).sizes as unknown[] || [])[0]).photo : asObject(content[kind])[kind];
            const fileId = numberValue(asObject(raw).id), file = this.files.get(fileId);
            if (file) { const next: TdObject = { ...file, remote: { ...asObject(file.remote), is_uploading_active: false } };
              this.files.set(fileId, next); this.emit({ '@type': 'updateFile', file: next }); }
          }
          this.messages.set(chatId, (this.messages.get(chatId) || []).filter(value => !ids.includes(value.id)));
          respond({ '@type': 'ok' });
          this.emit({ '@type': 'updateDeleteMessages', chat_id: chatId, message_ids: ids, is_permanent: true, from_cache: false });
          this.lastMessageChanged(chatId);
          break;
        }
        case 'forwardMessages': {
          const ids = Array.isArray(request.message_ids) ? request.message_ids : [];
          if (!ids.length || ids.length > 100 || ids.some((id, index) => !Number.isSafeInteger(id) || numberValue(id) <= 0 || index > 0 && numberValue(id) <= numberValue(ids[index - 1]))) {
            respond({ '@type': 'error', code: 400, message: '演示转发消息顺序或数量无效' }); break;
          }
          const chatId = numberValue(request.chat_id);
          const destination = this.social.listChats().find(chat => numberValue(chat.id) === chatId);
          if (!destination || asObject(destination.type).is_channel === true) {
            respond({ '@type': 'error', code: 403, message: '目标演示会话不存在或为只读频道' }); break;
          }
          const messages = ids.map(id => {
            const source = this.messages.get(numberValue(request.from_chat_id))?.find(value => value.id === id);
            if (!source || source.sending_state || source.can_be_saved !== true || this.social.protectedContent(numberValue(request.from_chat_id))) return null;
            const message = this.message(chatId, ++this.sequence, '', true);
            message.content = JSON.parse(JSON.stringify(source.content)) as TdObject;
            // A new outgoing voice has a new recipient receipt. Listening to
            // the original cannot make a newly forwarded/copied voice heard.
            if (asObject(message.content)['@type'] === 'messageVoiceNote') asObject(message.content).is_listened = false;
            if (request.send_copy !== true) message.forward_info = source.forward_info || { '@type': 'messageForwardInfo', date: source.date,
            origin: asObject(source.sender_id)['@type'] === 'messageSenderChat' ?
              { '@type': 'messageOriginChat', sender_chat_id: asObject(source.sender_id).chat_id, author_signature: '匿名发送者' } :
              { '@type': 'messageOriginUser', sender_user_id: asObject(source.sender_id).user_id } };
            if (request.send_copy === true && request.remove_caption === true && asObject(message.content).caption != null) {
              asObject(message.content).caption = { '@type': 'formattedText', text: '', entities: [] };
            }
            if (!this.messages.has(chatId)) this.messages.set(chatId, []);
            this.messages.get(chatId)!.push(message);
            this.social.rememberMessage(chatId, message); return message;
          });
          respond({ '@type': 'messages', messages, total_count: messages.length });
          messages.forEach(message => { if (message) this.emit({ '@type': 'updateNewMessage', message }); });
          this.lastMessageChanged(chatId);
          break;
        }
        case 'getFile': respond(this.files.get(numberValue(request.file_id)) || { '@type': 'error', code: 404, message: '演示文件不存在' }); break;
        case 'deleteFile': {
          const id = numberValue(request.file_id), file = this.files.get(id), local = asObject(file?.local);
          if (!(id === DEMO_EPHEMERAL_PHOTO.id || DEMO_EPHEMERAL_PLAYABLES.some(item => item.id === id) || DEMO_NOTIFICATION_SOUND_FILES.some(item => item.id === id)) || !file || !this.fileSource?.remove || local.is_downloading_active === true || local.can_be_deleted !== true) {
            respond({ '@type': 'error', code: 400, message: '当前声音缓存不能清理' }); break;
          }
          if (local.path === '' && local.is_downloading_completed === false) { respond({ '@type': 'ok' }); break; }
          const callback = this.callback;
          const job = this.fileSource.remove(id).then(removed => {
            if (this.callback !== callback) return;
            if (!removed) throw new Error();
            this.fileChanged(id, { path: '', is_downloading_active: false, is_downloading_completed: false, downloaded_size: 0, downloaded_prefix_size: 0 });
            respond({ '@type': 'ok' });
          }).catch(() => { if (this.callback === callback) respond({ '@type': 'error', code: 500, message: '合成声音缓存清理未确认' }); })
            .finally(() => this.fileJobs.delete(job));
          this.fileJobs.add(job); break;
        }
        case 'downloadFile': this.download(numberValue(request.file_id), respond, request.synchronous === true); break;
        case 'cancelDownloadFile': {
          const id = numberValue(request.file_id);
          this.fileEpochs.set(id, (this.fileEpochs.get(id) || 0) + 1);
          if (this.files.has(id)) this.fileChanged(id, { is_downloading_active: false });
          respond({ '@type': 'ok' }); break;
        }
        case 'getAuthorizationState':
          respond({ '@type': this.authorizationState });
          this.emit({ '@type': 'updateConnectionState', state: { '@type': 'connectionStateReady' } }); break;
        case 'getMessageLink': {
          const chatId = numberValue(request.chat_id), messageId = numberValue(request.message_id), seconds = numberValue(request.media_timestamp);
          const message = this.messages.get(chatId)?.find(value => value.id === messageId);
          const content = asObject(message?.content), raw = asObject(content['@type'] === 'messageAudio' ? content.audio : content['@type'] === 'messageVoiceNote' ? content.voice_note : content.video);
          if (chatId !== 2 || !message || message.sending_state || message.scheduling_state || message.topic_id || message.can_be_saved !== true || this.social.protectedContent(chatId) ||
            !['messageAudio', 'messageVoiceNote', 'messageVideo'].includes(content['@type']) || !Number.isInteger(seconds) || seconds < 1 || seconds >= numberValue(raw.duration) ||
            request.checklist_task_id !== 0 || request.poll_option_id !== '' || request.for_album !== false || request.in_message_thread !== false) {
            respond({ '@type': 'error', code: 400, message: '该演示媒体不能生成进度链接' }); break;
          }
          respond({ '@type': 'messageLink', link: `https://t.me/media_demo/${messageId / 1048576}?single&t=${seconds}`, is_public: true }); break;
        }
        case 'getMessageLinkInfo': {
          try {
            const parsed = parseMessageDeepLink(textValue(request.url));
            const chatId = parsed.owner === 'u:tgx_demo' || parsed.owner === 'c:30' ? 3 : parsed.owner === 'u:forum_demo' || parsed.owner === 'c:110' ? 11 : parsed.owner === 'u:protected_demo' || parsed.owner === 'c:50' ? 5 : parsed.owner === 'u:media_demo' || parsed.owner === 'c:20' ? 2 : 0;
            const message = this.messages.get(chatId)?.find(value => value.id === Number(parsed.post) * 1048576);
            if (!chatId || !message && !(chatId === 11 && parsed.post === '7')) { respond({ '@type': 'error', code: 404, message: 'Synthetic message link unavailable' }); break; }
            respond({ '@type': 'messageLinkInfo', is_public: parsed.owner[0] === 'u', chat_id: chatId,
              topic_id: parsed.thread || chatId === 11 && parsed.post === '7' ? { '@type': 'messageTopicForum', forum_topic_id: Number(parsed.thread || 7) } : /[?&]comment=/.test(parsed.url) ? { '@type': 'messageTopicThread', message_thread_id: message?.id || 0 } : null,
              message: message || null, media_timestamp: parsed.mediaTimestamp,
              checklist_task_id: Number(/[?&]task=(\d+)/.exec(parsed.url)?.[1] || 0),
              poll_option_id: /[?&]option=([A-Za-z0-9_-]+)/.exec(parsed.url)?.[1] || '', for_album: false });
          } catch (_) { respond({ '@type': 'error', code: 400, message: 'Synthetic message link invalid' }); }
          break;
        }
        case 'logOut': {
          if (this.authorizationState !== 'authorizationStateReady') { respond({ '@type': 'error', code: 500, message: 'Demo client is closing' }); break; }
          respond({ '@type': 'ok' }); this.authorizationState = 'authorizationStateLoggingOut';
          this.emit({ '@type': 'updateAuthorizationState', authorization_state: { '@type': this.authorizationState } });
          const closed = setTimeout(() => { this.timers.delete(closed); this.authorizationState = 'authorizationStateClosed';
            this.emit({ '@type': 'updateAuthorizationState', authorization_state: { '@type': this.authorizationState } }); }, 80);
          this.timers.add(closed); break;
        }
        case 'loadChats': {
          const archived = asObject(request.chat_list)['@type'] === 'chatListArchive';
          if (archived ? this.archiveLoaded : this.loaded) { respond({ '@type': 'error', code: 404, message: '所有演示会话已加载' }); break; }
          if (archived) this.archiveLoaded = true; else this.loaded = true;
          this.social.listChats(archived ? 'chatListArchive' : 'chatListMain').forEach((chat) => {
            const id = numberValue(chat.id);
            this.emit({ '@type': 'updateNewChat', chat: {
              ...chat, last_message: this.messages.get(id)?.slice(-1)[0], last_read_outbox_message_id: this.readOutbox.get(id) || 0
            } });
          });
          this.social.updates(value => this.emit(value));
          this.emit(this.folders.update());
          respond({ '@type': 'ok' }); break;
        }
        case 'createForumTopic':
        case 'editForumTopic':
        case 'toggleForumTopicIsClosed': {
          if (!this.social.forumManagementAllowed(numberValue(request.chat_id))) { respond({ '@type': 'error', code: 403, message: 'Synthetic topic permission denied' }); break; }
          let topicId = numberValue(request.forum_topic_id);
          const create = request['@type'] === 'createForumTopic', rename = request['@type'] === 'editForumTopic';
          const name = textValue(request.name);
          if ((create || rename) && (!name.trim() || name.length > 128 || /[\u0000-\u001f]/.test(name))) { respond({ '@type': 'error', code: 400, message: 'Invalid synthetic topic name' }); break; }
          if (create) topicId = ++this.createdTopicId;
          else if (!this.forumTopic(topicId)) { respond({ '@type': 'error', code: 404, message: 'Synthetic topic unavailable' }); break; }
          const changes: TdObject = { ...(this.topicChanges.get(topicId) || {}), '@type': 'forumTopicInfo' };
          if (create || rename) changes.name = name;
          if (create) { changes.is_outgoing = true; changes.is_closed = false; }
          if (!create && !rename) { if (typeof request.is_closed !== 'boolean') { respond({ '@type': 'error', code: 400, message: 'Invalid close state' }); break; } changes.is_closed = request.is_closed; }
          this.topicChanges.set(topicId, changes);
          const info = asObject(this.forumTopic(topicId)!.info);
          respond(create ? info : { '@type': 'ok' }); this.emit({ '@type': 'updateForumTopicInfo', info }); break;
        }
        case 'getForumTopics': {
          if (request.chat_id !== 11) { respond({ '@type': 'error', code: 404, message: 'Synthetic forum unavailable' }); break; }
          const query = textValue(request.query).toLocaleLowerCase();
          const all = Array.from(new Set([7, 8].concat(Array.from({ length: 33 }, (_, index) => index + 100), Array.from(this.topicChanges.keys())))).map(id => this.forumTopic(id)!)
            .filter(row => textValue(asObject(row.info).name).toLocaleLowerCase().includes(query));
          const offset = numberValue(request.offset_forum_topic_id), start = offset ? all.findIndex(row => asObject(row.info).forum_topic_id === offset) + 1 : 0;
          if (offset && start === 0) { respond({ '@type': 'error', code: 400, message: 'Synthetic topic cursor mismatch' }); break; }
          const rows = all.slice(start, start + Math.min(20, numberValue(request.limit))), last = rows[rows.length - 1], more = start + rows.length < all.length;
          respond({ '@type': 'forumTopics', total_count: all.length, topics: rows, next_offset_date: more ? numberValue(asObject(last?.info).creation_date) : 0,
            next_offset_message_id: more ? numberValue(asObject(last?.last_message).id) : 0, next_offset_forum_topic_id: more ? numberValue(asObject(last?.info).forum_topic_id) : 0 }); break;
        }
        case 'getForumTopic': {
          const topicId = numberValue(request.forum_topic_id);
          const row = this.forumTopic(topicId);
          if (request.chat_id !== 11 || !row) { respond({ '@type': 'error', code: 404, message: 'Synthetic topic unavailable' }); break; }
          respond(row); break;
        }
        case 'getForumTopicHistory': {
          if (request.chat_id !== 11 || !this.forumTopic(numberValue(request.forum_topic_id))) { respond({ '@type': 'error', code: 404, message: 'Synthetic topic unavailable' }); break; }
          const all = (this.messages.get(11) || []).filter(m => asObject(m.topic_id).forum_topic_id === request.forum_topic_id), from = numberValue(request.from_message_id), limit = numberValue(request.limit, 30);
          const anchor = all.findIndex(m => m.id === from), start = Math.max(0, anchor - (limit + numberValue(request.offset) - 1));
          const messages = from && numberValue(request.offset) < 0 && anchor >= 0 ? all.slice(start, start + limit).reverse() : all.filter(m => !from || numberValue(m.id) < from).slice(-limit).reverse();
          respond({ '@type': 'messages', total_count: all.length, messages }); break;
        }
        case 'searchEmojis': {
          const choices = localEmojis(textValue(request.text));
          respond({ '@type': 'emojiKeywords', emoji_keywords: choices.map(choice => ({ '@type': 'emojiKeyword', emoji: choice.emoji, keyword: choice.label })) });
          break;
        }
        case 'getChatHistory': {
          const chatId = numberValue(request.chat_id);
          if (chatId === 16100 && !this.messages.has(chatId)) {
            const message = this.message(chatId, 850, '离线机器人按钮样例。长按后查看按钮；命令从会话工具栏打开。', false);
            message.sender_id = { '@type': 'messageSenderUser', user_id: 6100 };
            message.reply_markup = { '@type': 'replyMarkupInlineKeyboard', rows: [[
              { '@type': 'inlineKeyboardButton', text: '合成下一步', type: { '@type': 'inlineKeyboardButtonTypeCallback', data: 'bmV4dA==' } },
              { '@type': 'inlineKeyboardButton', text: '密码按钮样例', type: { '@type': 'inlineKeyboardButtonTypeCallbackWithPassword', data: 'cHc=' } }]] };
            const keyboard = this.message(chatId, 851, '点工具栏的回复键盘，把按钮文字填入草稿。', false);
            keyboard.sender_id = message.sender_id;
            keyboard.reply_markup = { '@type': 'replyMarkupShowKeyboard', is_persistent: false, resize_keyboard: true,
              one_time: true, is_personal: true, force_reply: false, input_field_placeholder: '', rows: [
                [{ '@type': 'keyboardButton', text: '继续演示 😀', type: { '@type': 'keyboardButtonTypeText' } }],
                [{ '@type': 'keyboardButton', text: '分享手机号', type: { '@type': 'keyboardButtonTypeRequestPhoneNumber' } },
                 { '@type': 'keyboardButton', text: '分享位置', type: { '@type': 'keyboardButtonTypeRequestLocation' } }]] };
            this.messages.set(chatId, [message, keyboard]);
            this.social.rememberReplyKeyboard(chatId, numberValue(keyboard.id));
          }
          const from = numberValue(request.from_message_id);
          const all = this.messages.get(chatId) || [], limit = numberValue(request.limit, 40);
          const anchor = all.findIndex(message => numberValue(message.id) === from);
          const centered = from && numberValue(request.offset) < 0 && anchor >= 0;
          const start = Math.max(0, anchor - (limit + numberValue(request.offset) - 1));
          const messages = centered ? all.slice(start, start + limit).reverse() :
            all.filter(message => !from || numberValue(message.id) < from).slice(-limit).reverse();
          // File state in an older message object must follow the current download state.
          const refreshed = messages.map((message) => {
            const content = asObject(message.content);
            if (content['@type'] === 'messagePhoto') {
              const photo = asObject(content.photo);
              const sizes = Array.isArray(photo.sizes) ? photo.sizes.map((value) => {
                const size = asObject(value);
                return { ...size, photo: this.files.get(numberValue(asObject(size.photo).id)) || size.photo };
              }) : [];
              return { ...message, content: { ...content, photo: { ...photo, sizes } } };
            }
            if (content['@type'] === 'messageVideo') {
              const video = asObject(content.video);
              return { ...message, content: { ...content, video: { ...video,
                video: this.files.get(numberValue(asObject(video.video).id)) || video.video } } };
            }
            if (content['@type'] === 'messageAudio') {
              const audio = asObject(content.audio);
              return { ...message, content: { ...content, audio: { ...audio, audio: this.files.get(numberValue(asObject(audio.audio).id)) || audio.audio } } };
            }
            if (content['@type'] === 'messageDocument') {
              const document = asObject(content.document);
              return { ...message, content: { ...content, document: { ...document,
                document: this.files.get(numberValue(asObject(document.document).id)) || document.document } } };
            }
            return message;
          });
          if (request.chat_id === 15) {
            const atDate = { ...this.message(15, 200, 'Schedule_hidden_at_date', true), scheduling_state: { '@type': 'messageSchedulingStateSendAtDate', send_date: 1800000000, repeat_period: 0 } };
            const unknown = { ...this.message(15, 201, 'Schedule_hidden_unknown', true), scheduling_state: { '@type': 'messageSchedulingStateFuture' } };
            this.emit({ '@type': 'updateNewMessage', message: atDate }); this.emit({ '@type': 'updateNewMessage', message: unknown });
            this.emit({ '@type': 'updateMessageSendSucceeded', old_message_id: numberValue(this.messages.get(15)?.[1].id), message: atDate });
            this.emit({ '@type': 'updateChatLastMessage', chat_id: 15, last_message: unknown, positions: this.social.positions(15) });
          }
          respond({ '@type': 'messages', messages: refreshed, total_count: messages.length }); break;
        }
        case 'viewMessages': {
          const chatId = numberValue(request.chat_id), ids = Array.isArray(request.message_ids) ? request.message_ids.map(value => numberValue(value)) : [];
          const valid = (this.messages.get(chatId) || []).filter(message => ids.includes(numberValue(message.id)) && !message.sending_state);
          if (!valid.length) { respond({ '@type': 'error', code: 400, message: '演示消息不存在' }); break; }
          if (asObject(request.source)['@type'] === 'messageSourceForumTopicHistory') {
            const topicId = numberValue(asObject(valid[0].topic_id).forum_topic_id);
            if (chatId !== 11 || !topicId || valid.length !== ids.length || valid.some(message => asObject(message.topic_id)['@type'] !== 'messageTopicForum' || asObject(message.topic_id).forum_topic_id !== topicId)) { respond({ '@type': 'error', code: 400, message: 'Synthetic forum read scope mismatch' }); break; }
            if (request.force_read === true) {
              this.topicReadInbox.set(topicId, Math.max(this.topicReadInbox.get(topicId) || 0, ...ids));
              const value = this.forumTopic(topicId)!;
              this.emit({ '@type': 'updateForumTopic', chat_id: chatId, forum_topic_id: topicId, is_pinned: value.is_pinned, last_read_inbox_message_id: value.last_read_inbox_message_id,
                last_read_outbox_message_id: value.last_read_outbox_message_id, unread_mention_count: value.unread_mention_count, unread_reaction_count: value.unread_reaction_count,
                unread_poll_vote_count: value.unread_poll_vote_count, notification_settings: value.notification_settings, draft_message: value.draft_message });
            }
            respond({ '@type': 'ok' }); break;
          }
          if (request.force_read === true || asObject(request.source)['@type'] === 'messageSourceChatHistory') {
            const through = Math.max(...valid.map(message => numberValue(message.id)));
            const remaining = (this.unreadAnchors.get(chatId) || []).filter(id => id > through);
            this.unreadAnchors.set(chatId, remaining); this.social.rememberUnread(chatId, remaining.length);
            this.emit({ '@type': 'updateChatReadInbox', chat_id: chatId, last_read_inbox_message_id: through, unread_count: remaining.length });
            if (chatId === 2 && this.notificationGroupActive) {
              this.emit({ '@type': 'updateNotificationGroup', notification_group_id: 1, type: { '@type': 'notificationGroupTypeMessages' }, chat_id: 2, notification_settings_chat_id: 2, notification_sound_id: '0', total_count: remaining.length, added_notifications: [], removed_notification_ids: remaining.length ? [] : [10] });
              if (!remaining.length) this.notificationGroupActive = false;
            }
            if (chatId === 4 && through >= 200 * 1048576 && this.activeDemoNotification) {
              this.emit({ '@type': 'updateNotificationGroup', notification_group_id: 2, type: { '@type': 'notificationGroupTypeMessages' }, chat_id: 4,
                notification_settings_chat_id: 4, notification_sound_id: '-1', total_count: 0, added_notifications: [], removed_notification_ids: [this.activeDemoNotification] });
              this.activeDemoNotification = 0;
            }
          }
          respond({ '@type': 'ok' }); break;
        }
        case 'getCallbackQueryAnswer': {
          if (request.chat_id !== 16100 || request.message_id !== 850 * 1048576 || asObject(request.payload)['@type'] !== 'callbackQueryPayloadData' || asObject(request.payload).data !== 'bmV4dA==') respond({ '@type': 'error', code: 400, message: '合成按钮不支持' });
          else respond({ '@type': 'callbackQueryAnswer', text: '离线合成按钮已确认，未发送真实机器人请求。', show_alert: false, url: '' });
          break;
        }
        case 'sendMessageAlbum': {
          const contents = request.input_message_contents;
          if (!Array.isArray(contents) || contents.length < 2 || contents.length > 10 || contents.some(value => !['inputMessagePhoto', 'inputMessageVideo'].includes(asObject(value)['@type']) || asObject(value).self_destruct_type != null) || request.topic_id != null || request.reply_to != null || request.options != null) {
            respond({ '@type': 'error', code: 400, message: '合成相册范围不支持' }); break;
          }
          const rows: TdObject[] = [], album = `900719925474${++this.sequence}`;
          const work = (async () => {
            try {
              for (const content of contents) await this.sendMedia({ ...request, input_message_content: content }, value => { rows.push(value); }, album);
              respond({ '@type': 'messages', total_count: rows.length, messages: rows });
            } catch (_) { respond({ '@type': 'error', code: 500, message: '合成相册结果未确认' }); }
          })();
          this.fileJobs.add(work); void work.finally(() => this.fileJobs.delete(work));
          break;
        }
        case 'openMessageContent': {
          const message = this.messages.get(numberValue(request.chat_id))?.find(item => item.id === request.message_id);
          const content = asObject(message?.content);
          if (message && ['messagePhoto', 'messageVideo', 'messageVoiceNote', 'messageVideoNote'].includes(content['@type']) && message.self_destruct_type != null && message.self_destruct_in === 0) {
            const expiredType = content['@type'] === 'messageVideo' ? 'messageExpiredVideo' : content['@type'] === 'messageVoiceNote' ? 'messageExpiredVoiceNote' : content['@type'] === 'messageVideoNote' ? 'messageExpiredVideoNote' : 'messageExpiredPhoto';
            const expire = (): void => { message.content = { '@type': expiredType }; message.self_destruct_in = 0;
              this.emit({ '@type': 'updateMessageContent', chat_id: request.chat_id, message_id: request.message_id, new_content: message.content }); };
            const ttl = asObject(message.self_destruct_type);
            if (ttl['@type'] === 'messageSelfDestructTypeImmediately') expire();
            else { message.self_destruct_in = numberValue(ttl.self_destruct_time); const timer = setTimeout(() => { this.timers.delete(timer); expire(); }, Number(ttl.self_destruct_time) * 1000); this.timers.add(timer); }
            this.emit({ '@type': 'updateMessageContentOpened', chat_id: request.chat_id, message_id: request.message_id }); respond({ '@type': 'ok' }); break;
          }
          if (!message || content['@type'] !== 'messageVoiceNote') { respond({ '@type': 'error', code: 404, message: 'Synthetic voice unavailable' }); break; }
          if (message.is_outgoing === true || message.sending_state != null || message.scheduling_state != null) { respond({ '@type': 'ok' }); break; }
          content.is_listened = true; this.emit({ '@type': 'updateMessageContentOpened', chat_id: request.chat_id, message_id: request.message_id }); respond({ '@type': 'ok' }); break;
        }
        case 'searchMessages':
        case 'searchChatMessages': {
          const local = request['@type'] === 'searchChatMessages', query = textValue(request.query).toLocaleLowerCase();
          const values = (local ? this.messages.get(numberValue(request.chat_id)) || [] : Array.from(this.messages.values()).flat())
            .filter(message => messageText(message.content).toLocaleLowerCase().includes(query))
            .filter(message => !local || !request.sender_id || JSON.stringify(message.sender_id) === JSON.stringify(request.sender_id))
            .filter(message => !local || !request.topic_id || JSON.stringify(message.topic_id) === JSON.stringify(request.topic_id))
            .filter(message => {
              const filter = asObject(request.filter)['@type'], content = asObject(message.content);
              const types: { [key: string]: string } = { searchMessagesFilterPhoto: 'messagePhoto', searchMessagesFilterVideo: 'messageVideo',
                searchMessagesFilterAnimation: 'messageAnimation', searchMessagesFilterAudio: 'messageAudio', searchMessagesFilterDocument: 'messageDocument', searchMessagesFilterVoiceNote: 'messageVoiceNote' };
              if (types[filter] && content['@type'] !== types[filter]) return false;
              if (filter === 'searchMessagesFilterUrl' && !/https?:\/\/|t\.me\//i.test(messageText(content))) return false;
              if (filter === 'searchMessagesFilterPinned' && message.is_pinned !== true) return false;
              if (!local) {
                const date = numberValue(message.date), min = numberValue(request.min_date), max = numberValue(request.max_date);
                if ((min && date < min) || (max && date > max)) return false;
                const type = asObject(this.social.listChats().find(chat => chat.id === message.chat_id)?.type);
                const chatFilter = asObject(request.chat_type_filter)['@type'];
                if (chatFilter === 'searchMessagesChatTypeFilterPrivate' && type['@type'] !== 'chatTypePrivate') return false;
                if (chatFilter === 'searchMessagesChatTypeFilterGroup' && !['chatTypeBasicGroup', 'chatTypeSupergroup'].includes(type['@type'])) return false;
                if (chatFilter === 'searchMessagesChatTypeFilterGroup' && type.is_channel === true) return false;
                if (chatFilter === 'searchMessagesChatTypeFilterChannel' && type.is_channel !== true) return false;
              }
              return true;
            })
            .sort((left, right) => numberValue(right.date) - numberValue(left.date) || numberValue(right.chat_id) - numberValue(left.chat_id) || numberValue(right.id) - numberValue(left.id));
          const offset = local ? Math.max(0, values.findIndex(message => numberValue(message.id) === numberValue(request.from_message_id))) : Number(textValue(request.offset) || '0');
          // TDLib may return short pages. Small fixture pages exercise cursor pagination.
          const page = values.slice(offset, offset + Math.min(2, numberValue(request.limit, 40))), next = offset + page.length;
          respond(local ? { '@type': 'foundChatMessages', total_count: values.length, messages: page,
            next_from_message_id: next < values.length ? numberValue(values[next].id) : 0 } :
            { '@type': 'foundMessages', total_count: values.length, messages: page, next_offset: next < values.length ? `${next}` : '' });
          break;
        }
        case 'sendMessage': {
          const chatId = numberValue(request.chat_id);
          const topic = asObject(request.topic_id), topicId = numberValue(topic.forum_topic_id), threadId = numberValue(topic.message_thread_id);
          const validTopic = topic['@type'] === 'messageTopicThread' ? chatId === 3 && threadId === 500 * 1048576 :
            topic['@type'] === 'messageTopicForum' && chatId === 11 && !!this.forumTopic(topicId) && asObject(this.forumTopic(topicId)!.info).is_closed !== true;
          if (request.topic_id != null && !validTopic) { respond({ '@type': 'error', code: 400, message: 'Synthetic topic cannot receive messages' }); break; }
          const content = asObject(request.input_message_content);
          const options=asObject(request.options),schedule=asObject(options.scheduling_state);
          if(options.scheduling_state!=null){
            try{
              const clock=Math.floor(Date.now()/1000),chat=this.social.handle({'@type':'getChat',chat_id:chatId},value=>this.emit(value));
              if(!chat)throw new Error('合成目标不存在');
              const type=asObject(chat.type),basic=type['@type']==='chatTypeBasicGroup',peer=numberValue(basic?type.basic_group_id:type.supergroup_id);
              const group=this.social.handle(basic?{'@type':'getBasicGroup',basic_group_id:peer}:{'@type':'getSupergroup',supergroup_id:peer},value=>this.emit(value));
              if(!group)throw new Error('合成普通群不存在');
              const access=scheduledCreationAccess({...chat,message_sender_id:{'@type':'messageSenderUser',user_id:1000},message_auto_delete_time:0,business_bot_manage_bar:null,has_protected_content:this.social.protectedContent(chatId)},group,1000,clock,{'@type':'optionValueInteger',value:'4096'});
              const body=asObject(content.text),preview=asObject(content.link_preview_options);
              if(content['@type']!=='inputMessageText'||body['@type']!=='formattedText'||!Array.isArray(body.entities)||body.entities.length!==0||content.clear_draft!==false||preview['@type']!=='linkPreviewOptions'||preview.is_disabled!==true||request.topic_id!=null||request.reply_to!=null||request.reply_markup!=null||options['@type']!=='messageSendOptions'||schedule['@type']!=='messageSchedulingStateSendAtDate'||schedule.repeat_period!==0||options.only_preview!==false||options.paid_message_star_count!==0||options.allow_paid_broadcast!==false||options.protect_content!==false||options.from_background!==false||options.suggested_post_info!=null||!Number.isInteger(options.sending_id)||Number(options.sending_id)<=0)throw new Error('合成定时创建范围无效');
              const text=scheduledCreationText(body.text as string,access.limit),date=schedule.send_date as number;requireFutureSchedule(date,clock);
              const rows=this.scheduledMessages(chatId);if(rows.some(row=>asObject(row.scheduling_state).send_date===date)||this.scheduledCreated>=262143)throw new Error('合成定时时间或服务器身份冲突');
              const terminal:TdObject={...this.message(chatId,++this.sequence,text,true),id:scheduledMessageId(++this.scheduledCreated,date),date:0,media_album_id:'0',scheduling_state:{'@type':'messageSchedulingStateSendAtDate',send_date:date,repeat_period:0},content:{'@type':'messageText',text:body,link_preview:null}};
              const pending:TdObject={...terminal,id:this.sequence*1048576,sending_state:{'@type':'messageSendingStatePending',sending_id:options.sending_id}};
              rows.push(terminal);rows.sort((left,right)=>Number(right.id)-Number(left.id));this.emit({'@type':'updateNewMessage',message:pending});respond(pending);
              if(chatId!==14){const sent=setTimeout(()=>{this.timers.delete(sent);this.emit({'@type':'updateMessageSendSucceeded',old_message_id:pending.id,message:terminal});},30);this.timers.add(sent);}
            }catch(error){respond({'@type':'error',code:400,message:error instanceof Error?error.message:'合成定时创建失败'});}
            break;
          }
          if (chatId === 16 && content['@type'] === 'inputMessageText') {
            respond({ ...this.message(16, 200, textValue(asObject(content.text).text), true),
              scheduling_state: { '@type': 'messageSchedulingStateSendAtDate', send_date: 1800000000, repeat_period: 0 } });
            break;
          }
          if (content['@type'] === 'inputMessageAnimation') {
            try {
              const input=asObject(content.animation),reference=asObject(input.animation),id=numberValue(reference.id),fixture=DEMO_ANIMATIONS.find(item=>item.id===id),body=asObject(content.caption);
              if(reference['@type']!=='inputFileId'||!fixture||(fixture.mimeType!=='video/mp4'&&fixture.mimeType!=='image/gif')||!this.savedAnimationIds.has(id)||request.topic_id!=null||request.reply_to!=null||request.options!=null||request.reply_markup!=null||body['@type']!=='formattedText'||typeof body.text!=='string'||!Array.isArray(body.entities)||body.entities.length!==0)throw new Error('合成收藏动图来源或目标范围无效');
              const raw=demoAnimation(fixture,this.files.get(id)!),media=decodeSavedAnimations({'@type':'animations',animations:[raw]})[0],expected=savedAnimationContent(media,body.text);
              if(JSON.stringify(input)!==JSON.stringify(expected.animation)||content.has_spoiler!==false||content.show_caption_above_media!==false)throw new Error('合成动图内容结构无效');
              const target=this.social.handle({'@type':'getChat',chat_id:chatId},()=>{});if(!target||target['@type']!=='chat')throw new Error('目标不存在');
              const type=asObject(target.type),peer=type['@type']==='chatTypePrivate'?this.social.handle({'@type':'getUser',user_id:type.user_id},()=>{}):this.social.handle(type['@type']==='chatTypeBasicGroup'?{'@type':'getBasicGroup',basic_group_id:type.basic_group_id}:{'@type':'getSupergroup',supergroup_id:type.supergroup_id},()=>{}),full=type['@type']==='chatTypePrivate'?this.social.handle({'@type':'getUserFullInfo',user_id:type.user_id},()=>{}):{'@type':''};
              animationSendTarget({...target,message_sender_id:{'@type':'messageSenderUser',user_id:1000},message_auto_delete_time:0,business_bot_manage_bar:null,has_protected_content:this.social.protectedContent(chatId)},peer||{'@type':''},full||{'@type':''},1000,Math.floor(Date.now()/1000));
              const message=this.message(chatId,++this.sequence,'',true);message.content={'@type':'messageAnimation',animation:raw,caption:body,show_caption_above_media:false,has_spoiler:false,is_secret:false};
              if(!this.messages.has(chatId))this.messages.set(chatId,[]);this.messages.get(chatId)!.push(message);this.social.rememberMessage(chatId,message);respond(message);this.emit({'@type':'updateNewMessage',message});this.lastMessageChanged(chatId);this.readLater(chatId,numberValue(message.id));
            }catch(_){respond({'@type':'error',code:400,message:'合成收藏动图发送未完成'});}break;
          }
          if (['inputMessagePhoto', 'inputMessageVideo', 'inputMessageDocument', 'inputMessageVoiceNote'].includes(content['@type'])) {
            const job = this.sendMedia(request, respond).catch(error => respond({ '@type': 'error', code: 400,
              message: error instanceof Error ? error.message : '演示附件发送失败' })).finally(() => this.fileJobs.delete(job));
            this.fileJobs.add(job); break;
          }
          const message = this.message(chatId, ++this.sequence, textValue(asObject(content.text).text), true);
          if (topicId) message.topic_id = { '@type': 'messageTopicForum', forum_topic_id: topicId };
          if (threadId) message.topic_id = { '@type': 'messageTopicThread', message_thread_id: threadId };
          if (content['@type'] === 'inputMessagePoll') {
            const poll = createDemoPoll(content, String(8000000000 + this.sequence));
            if (!poll) { respond({ '@type': 'error', code: 400, message: '演示投票内容无效' }); break; }
            this.ownedPolls.add(textValue(poll.id));
            message.content = { '@type': 'messagePoll', poll, description: { '@type': 'formattedText', text: '', entities: [] }, media: null, can_add_option: false };
          } else message.content = { '@type': 'messageText', text: content.text };
          const reply = asObject(request.reply_to);
          if (reply['@type'] === 'inputMessageReplyToMessage') {
            const original = this.messages.get(chatId)?.find(value => numberValue(value.id) === numberValue(reply.message_id));
            if (!original || topicId && asObject(original.topic_id).forum_topic_id !== topicId) { respond({ '@type': 'error', code: 404, message: '回复的演示消息已删除或不属于此话题' }); break; }
            message.reply_to = { '@type': 'messageReplyToMessage', chat_id: chatId, message_id: original.id,
              content: JSON.parse(JSON.stringify(original.content)) as TdObject };
          }
          if (!this.messages.has(chatId)) this.messages.set(chatId, []);
          this.messages.get(chatId)!.push(message);
          this.social.rememberMessage(chatId, message);
          respond(chatId === 14 && content['@type'] === 'inputMessagePoll' ? { '@type': 'ok' } : message);
          this.emit({ '@type': 'updateNewMessage', message });
          this.lastMessageChanged(chatId);
          this.readLater(chatId, numberValue(message.id));
          break;
        }
        default: respond({ '@type': 'ok' });
      }
    }, 10);
    this.timers.add(timer);
  }

  private canEditDemoCaption(message: TdObject): boolean {
    const content = asObject(message.content);
    return !message.sending_state && !message.self_destruct_type && message.can_be_saved === true && content.is_secret !== true &&
      ['messagePhoto', 'messageVideo', 'messageAnimation', 'messageDocument', 'messageAudio', 'messageVoiceNote'].includes(content['@type']);
  }
  private lastMessageChanged(chatId: number): void {
    const messages = this.messages.get(chatId) || [];
    const last = messages.length ? messages[messages.length - 1] : null;
    if (last) this.social.rememberMessage(chatId, last);
    this.emit({ '@type': 'updateChatLastMessage', chat_id: chatId, last_message: last,
      positions: this.social.positions(chatId) });
  }
  private readLater(chatId: number, messageId: number): void {
    if (chatId === 1 || chatId === 5) return;
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (!this.callback) return;
      this.readOutbox.set(chatId, Math.max(this.readOutbox.get(chatId) || 0, messageId));
      this.emit({ '@type': 'updateChatReadOutbox', chat_id: chatId, last_read_outbox_message_id: this.readOutbox.get(chatId) });
    }, 3500);
    this.timers.add(timer);
  }

  private async sendMedia(request: TdObject, respond: (value: TdObject) => void, album: string = ''): Promise<void> {
    const content = asObject(request.input_message_content), chatId = numberValue(request.chat_id);
    const topic = asObject(request.topic_id), topicId = numberValue(topic.forum_topic_id);
    const kind = content['@type'] === 'inputMessagePhoto' ? 'photo' : content['@type'] === 'inputMessageVideo' ? 'video' : content['@type'] === 'inputMessageVoiceNote' ? 'voice' : 'document';
    const key = kind === 'voice' ? 'voice_note' : kind;
    const input = asObject(content[key]), local = asObject(input[key]);
    if (local['@type'] !== 'inputFileLocal' || !this.fileSource?.describe) throw new Error('演示附件来源不可用');
    const info = await this.fileSource.describe(textValue(local.path));
    if (!this.callback) return;
    if (!Number.isSafeInteger(info.size) || info.size <= 0) throw new Error('演示附件文件为空');
    const message = this.message(chatId, ++this.sequence, '', true);
    if (album) message.media_album_id = album;
    if (topicId) message.topic_id = { '@type': 'messageTopicForum', forum_topic_id: topicId };
    const fileId = 20000 + this.sequence;
    const file: TdObject = { '@type': 'file', id: fileId, size: info.size, expected_size: info.size,
      local: { '@type': 'localFile', path: local.path, can_be_downloaded: false, is_downloading_active: false, is_downloading_completed: true,
        downloaded_size: info.size, downloaded_prefix_size: info.size },
      remote: { '@type': 'remoteFile', id: '', unique_id: `demo-upload-${fileId}`, is_uploading_active: true, is_uploading_completed: false, uploaded_size: 0 } };
    this.files.set(fileId, file);
    if (kind === 'photo') message.content = { '@type': 'messagePhoto', photo: { '@type': 'photo', sizes: [
      { '@type': 'photoSize', type: 'x', photo: file, width: input.width, height: input.height }] }, caption: content.caption, has_spoiler: false };
    else if (kind === 'video') message.content = { '@type': 'messageVideo', video: { '@type': 'video', video: file,
      width: input.width, height: input.height, duration: input.duration, file_name: info.fileName, mime_type: 'video/mp4' }, caption: content.caption, has_spoiler: false };
    else if (kind === 'voice') message.content = { '@type': 'messageVoiceNote', voice_note: { '@type': 'voiceNote', voice: file,
      duration: input.duration, mime_type: 'audio/mp4', waveform: textValue(input.waveform) }, caption: content.caption, is_listened: false };
    else message.content = { '@type': 'messageDocument', document: { '@type': 'document', document: file, file_name: info.fileName, mime_type: 'application/octet-stream' }, caption: content.caption };
    if (this.social.protectedContent(chatId)) message.can_be_saved = false;
    if (content.self_destruct_type != null) {
      message.self_destruct_type = content.self_destruct_type; message.self_destruct_in = 0; message.can_be_saved = false;
      if (kind === 'photo' || kind === 'video') asObject(message.content).is_secret = true;
    }
    const reply = asObject(request.reply_to);
    if (reply['@type'] === 'inputMessageReplyToMessage') {
      const original = this.messages.get(chatId)?.find(value => numberValue(value.id) === numberValue(reply.message_id));
      if (!original || topicId && asObject(original.topic_id).forum_topic_id !== topicId) throw new Error('回复的演示消息已删除或不属于此话题');
      message.reply_to = { '@type': 'messageReplyToMessage', chat_id: chatId, message_id: original.id, content: original.content };
    }
    message.sending_state = { '@type': 'messageSendingStatePending', sending_id: this.sequence };
    if (!this.messages.has(chatId)) this.messages.set(chatId, []);
    this.messages.get(chatId)!.push(message); this.social.rememberMessage(chatId, message);
    respond(message); this.emit({ '@type': 'updateNewMessage', message }); this.lastMessageChanged(chatId);
    // Only the offline transport synthesizes network progress; NativeTransport uses real TDLib updates.
    for (let step = 1; step <= 4; step++) {
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        if (!this.callback || !this.messages.get(chatId)?.some(value => numberValue(value.id) === numberValue(message.id))) return;
        const next: TdObject = { ...file, remote: { ...asObject(file.remote), uploaded_size: Math.floor(info.size * step / 4),
          is_uploading_active: step < 4, is_uploading_completed: step === 4 } };
        this.files.set(fileId, next); this.emit({ '@type': 'updateFile', file: next });
        if (step === 4) {
          const oldId = numberValue(message.id);
          message.id = ++this.sequence * 1048576; message.sending_state = null;
          this.social.rememberMessage(chatId, message);
          this.emit({ '@type': 'updateMessageSendSucceeded', old_message_id: oldId, message }); this.lastMessageChanged(chatId);
        }
      }, step * 700);
      this.timers.add(timer);
    }
  }

  async stop(): Promise<void> {
    this.callback = undefined;
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
    this.activityTimers.clear();
    await Promise.allSettled(Array.from(this.fileJobs));
    this.files.clear();
    this.fileEpochs.clear();
    this.messages.clear();
  }
}

