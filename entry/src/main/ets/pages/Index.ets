import {FirstInviteSubmissionJournal} from '../core/FirstInviteSubmissionJournal';
import { NativeNotificationSoundByteReader } from '../platform/NotificationSoundByteReader';
import { NativePreparedNotificationSoundStore } from '../platform/PreparedNotificationSoundStore';
import {FirstInviteSubmissionAssets} from '../platform/FirstInviteSubmissionAssets';
import { FirstInviteStorageDiagnostic } from '../ui/FirstInviteStorageDiagnostic';
import { common } from '@kit.AbilityKit';
import { ContentWindowState } from '../core/ContentWindowPolicy';
import { LockSnapshot, emptyLock } from '../core/AppLock';
import { AppLockGate } from '../ui/AppLockGate';
import { SecretChatPanel } from '../ui/SecretChatPanel';
import { EphemeralPhotoPanel } from '../ui/EphemeralPhotoPanel';
import { AlbumComposerPanel } from '../ui/AlbumComposerPanel';
import { MessageRow, messageAlbumRows, albumRowFingerprint, albumRowIndex, albumVisibleIds } from '../core/MessageAlbumRows';
import { MediaAlbumBubble } from '../ui/MediaAlbumBubble';
import { BotInteractionsPanel } from '../ui/BotInteractionsPanel';
import { ComposerEmojiPanel } from '../ui/ComposerEmojiPanel';
import { UnsupportedContentCard } from '../ui/UnsupportedContentCard';
import { ProfilesSnapshot, emptyProfiles } from '../core/AccountProfiles';
import { prepareAccountSwitch } from '../core/AccountSwitch';
import { AccountProfilesPanel } from '../ui/AccountProfilesPanel';
import { AccountCredentials } from '../platform/AccountCredentials';
import { prepareAccountPaths } from '../platform/AccountProfileStore';
import { ContentProtection, ContentScope, chatPreview, messageSources } from '../core/ContentProtection';
import { isForumChat } from '../core/ForumTopics';
import { ForumTopicsPanel } from '../ui/ForumTopicsPanel';
import { KeyboardAvoidMode, window } from '@kit.ArkUI';
import { pasteboard, systemDateTime } from '@kit.BasicServicesKit';
import { ChatSummary, ClientConfig, MessageSummary, MediaSummary, TdObject } from '../core/Models';
import { serviceMessageLabel } from '../core/ServiceMessageText';
import { serviceReferenceLabel } from '../core/ServiceMessages';
import { readDateLabel } from '../core/MessageReadDate';
import { blockLanguage } from '../core/BlockCode';
import { ChannelCommentsPanel } from '../ui/ChannelCommentsPanel';
import { PollCard } from '../ui/PollCard';
import { PollVotePanel } from '../ui/PollVotePanel';
import { PollClosePanel } from '../ui/PollClosePanel';
import { PollCreationPanel } from '../ui/PollCreationPanel';
import { PollVotersPanel } from '../ui/PollVotersPanel';
import { PollStorageDiagnostic } from '../ui/PollStorageDiagnostic';
import { FolderStorageDiagnostic } from '../ui/FolderStorageDiagnostic';
import { ScheduledStorageDiagnostic } from '../ui/ScheduledStorageDiagnostic';
import { ScheduledSubmissionJournal } from '../core/ScheduledSubmissionJournal';
import { ScheduledSubmissionAssets } from '../platform/ScheduledSubmissionAssets';
import { FolderSubmissionJournal } from '../core/FolderSubmissionJournal';
import { FolderSubmissionAssets } from '../platform/FolderSubmissionAssets';
import { PollSubmissionJournal } from '../core/PollSubmissionJournal';
import { PollSubmissionAssets } from '../platform/PollSubmissionAssets';
import { TdClient } from '../core/TdClient';
import { DemoTransport } from '../core/DemoTransport';
import { DemoLoginTransport } from '../core/DemoLoginTransport';
import { LoginCodeSnapshot, emptyLoginCodeSnapshot } from '../core/LoginCodes';
import { LoginCodePanel } from '../ui/LoginCodePanel';
import { RegistrationPanel } from '../ui/RegistrationPanel';
import { LoginRecoveryPanel } from '../ui/LoginRecoveryPanel';
import { LoginParametersSnapshot, emptyLoginParameters } from '../core/LoginParameters';
import { ApiCredentials, LoginPreparation, emptyLoginPreparation, inspectLoginPreparation, parseApiCredentials } from '../core/LoginPreparation';
import { TelegramService } from '../core/TelegramService';
import { NativeTransport } from '../platform/NativeTransport';
import { TdlibDiagnostics, TdlibDiagnosticResult } from '../core/TdlibDiagnostics';
import { KeyVault } from '../platform/KeyVault';
import { AppSession } from '../platform/AppSession';
import { KeyedDataSource } from '../ui/KeyedDataSource';
import { DemoMediaSource, MediaFiles } from '../platform/MediaFiles';
import { MediaViewer } from '../ui/MediaViewer';
import { MediaCard } from '../ui/MediaCard';
import { GlassStyle } from '../ui/GlassStyle';
import { AmbientBackdrop } from '../ui/AmbientBackdrop';
import { SocialPanel } from '../ui/SocialPanel';
import { UserAvatar } from '../ui/UserAvatar';
import { GroupAvatar } from '../ui/GroupAvatar';
import { MessageLinkPanel } from '../ui/MessageLinkPanel';
import { UserSummary } from '../core/SocialModels';
import { ActionTarget } from '../core/MessageActions';
import { ComposerSnapshot, emptyComposer } from '../core/ComposerController';
import { OutgoingAttachment } from '../core/OutgoingAttachment';
import { ChatStore } from '../core/ChatStore';
import { formatBytes } from '../core/Models';
import { AttachmentFiles } from '../platform/AttachmentFiles';
import { LocalSettings } from '../platform/LocalSettings';
import { SettingsPanel } from '../ui/SettingsPanel';
import { ProxyImportPanel } from '../ui/ProxyImportPanel';
import { IncomingLinkSnapshot } from '../core/IncomingLinks';
import { readReceipt } from '../core/ReadReceipt';
import { musicTrack } from '../core/MusicPlayer';
import { SearchPanel } from '../ui/SearchPanel';
import { MusicPanel } from '../ui/MusicPanel';
import { VoiceRecorderPanel } from '../ui/VoiceRecorderPanel';
import { SharedMediaPanel } from '../ui/SharedMediaPanel';
import { ChatFoldersPanel } from '../ui/ChatFoldersPanel';
import { ScheduledMessagesPanel } from '../ui/ScheduledMessagesPanel';
import { chatMuteLabel, remainingMute } from '../core/ChatNotifications';
import { HistoryActionPreview } from '../core/ChatHistoryActions';
import { MessagePinSnapshot } from '../core/MessagePins';
import { PinnedMessagesPanel } from '../ui/PinnedMessagesPanel';
import { ReactionPanel } from '../ui/ReactionPanel';
import { NotificationInboxPanel } from '../ui/NotificationInboxPanel';
import { NotificationPreferencesPanel } from '../ui/NotificationPreferencesPanel';
import { ReactionSummary } from '../core/ReactionModels';
import { SelectionPlan } from '../core/MessageSelection';
import { MessageText } from '../ui/MessageText';
import { TextStyle, textRuns } from '../core/TextStyles';
import { MessageLink, messageLinks, messageLinkLabel, messageLinkDisplay } from '../core/MessageLinks';
import { WebPreviewCard } from '../ui/WebPreviewCard';

@Entry
@Component
struct Index {
  @State private connected: boolean = false;
  private accountViewCleared: boolean = false;
  @State private loginDemo: boolean = false;
  @State private parameterDemo: boolean = false;
  @State private parameters: LoginParametersSnapshot = emptyLoginParameters();
  @State private codeState: LoginCodeSnapshot = emptyLoginCodeSnapshot();
  private codeTimer: number = -1;
  private authorizationInput: TextInputController = new TextInputController();
  @State private nativeProbe: TdlibDiagnosticResult = { version: '', commit: '', state: '', closed: false };
  @State private nativeProbeError: string = '';
  @State private loginPreparation: LoginPreparation = emptyLoginPreparation();
  private diagnostics: TdlibDiagnostics = new TdlibDiagnostics(() => new NativeTransport());
  @State private demo: boolean = false;
  @State private busy: boolean = false;
  @State private settingsOpen: boolean = false;
  @State private notificationInboxOpen: boolean = false;
  private notificationInboxBack: (() => void) | undefined;
  @State private notificationPreferencesChat: number = 0;
  private notificationPreferencesBack: (() => void) | undefined;
  private settingsBack: (() => void) | undefined;
  private socialBack: (() => void) | undefined;
  private searchBack: (() => void) | undefined;
  @State private searchOpen: boolean = false;
  @State private searchScopeId: number = 0;
  @State private searchOpening: boolean = false;
  @State private musicOpen: boolean = false;
  @State private libraryOpen: boolean = false;
  private libraryBack: (() => void) | undefined = undefined;
  @State private pinBusyIds: number[] = [];
  @State private unreadBusyIds: number[] = [];
  @State private notificationBusyIds: number[] = [];
  @State private archiveBusyIds: number[] = [];
  @State private archiveOpen: boolean = false;
  @State private foldersOpen: boolean = false;
  @State private scheduledChat: number = 0;
  private scheduledBack: (() => void) | undefined;
  private foldersBack: (() => void) | undefined;
  @State private folderReturnId: number = 0;
  private folderReturnQuery: string = '';
  private folderReturnChatId: number = 0;
  private folderReturnOwner: TelegramService | undefined;
  private folderInitialId: number = 0;
  private folderInitialQuery: string = '';
  @State private bulkReadBusy: boolean = false;
  @State private historyBusyIds: number[] = [];
  @State private pinState: MessagePinSnapshot = { chatId: 0, busy: false, error: '' };
  @State private pinnedListOpen: boolean = false;
  @State private pinnedOpening: boolean = false;
  @State private pinNotify: boolean = false;
  @State private pinOnlySelf: boolean = false;
  @State private reactionOpen: boolean = false;
  @State private reactionOpening: boolean = false;
  @State private reactionChatId: number = 0;
  @State private reactionMessageId: number = 0;
  @State private reactionBusyKeys: string[] = [];
  private reactionWasAtBottom: boolean = false;
  @State private reactionStartMembers: boolean = false;
  @State private reactionFilterEmoji: string = '';
  private reactionBack: (() => void) | undefined = undefined;
  @State private pinNotice: string = '';
  @State private focusedMessageId: number = 0;
  @State private showLatest: boolean = false;
  @State private latestBusy: boolean = false;
  @State private selectedUnread: number = 0;
  @State private settingsReady: boolean = false;
  @State private incomingState: IncomingLinkSnapshot = { count: 0, nextKind: '', active: false, notice: '' };
  @State private incomingKind: string = '';
  @State private incomingUri: string = '';
  @State private incomingBusy: boolean = false;
  private incomingId: number = 0;
  private incomingUnsubscribe: (() => void) | undefined = undefined;
  @State private autoScroll: boolean = true;
  @State private wide: boolean = false;
  @State private messageListWidth: number = 390;
  @State private socialMode: string = '';
  @State private socialUserId: number = 0;
  @State private selectedKind: string = 'private';
  @State private selectedProtected: boolean = false;
  @State private selectedPeerId: number = 0;
  @State private selectedBlock: string = '';
  @State private canSend: boolean = true;
  @State private sendReason: string = '';
  @State private groupCount: number = 0;
  @State private noticeText: string = '';
  @State private apiId: string = '';
  @State private apiHash: string = '';
  @State private authState: string = 'idle';
  @State private authHint: string = '';
  @State private authLink: string = '';
  @State private authInput: string = '';
  @State private status: string = '未连接';
  @State private errorText: string = '';
  @State private search: string = '';
  @State @Watch('syncContentPrivacy') private selectedId: number = 0;
  private contentOwner: ContentProtection | undefined;
  private contentScope: ContentScope | undefined;
  @State private selectedTitle: string = '';
  @State private selectedForum: boolean = false;
  @State private topicsOpen: boolean = false;
  private topicsBack: (() => void) | undefined;
  @State private compose: ComposerSnapshot = emptyComposer();
  @State private attachmentMenu: boolean = false;
  @State private attachmentBusy: boolean = false;
  @State private attachmentAllowed: boolean = false;
  @State private voiceRecordChat: number = 0;
  private voiceRecordBack: (() => void) | undefined;
  private voiceRecordOwner: TelegramService | undefined;
  private voiceRecordFiles: AttachmentFiles | undefined;
  private voiceRecordPage: number = 0;
  private voiceRecordNavigation: number = 0;
  @State private anyMediaAllowed: boolean = false;
  @State private actionMode: string = '';
  @State private actionBusy: boolean = false;
  @State private actionError: string = '';
  @State private readDateText: string = '';
  @State private formatError: string = '';
  @State private formatLanguage: string = '';
  @State private commentsPost: number = 0;
  @State private secretInfoChat: number = 0;
  @State private ephemeralMessage: number = 0;
  @State private albumChat: number = 0;
  @State private botChat: number = 0;
  @State private botKeyboard: boolean = false;
  @State private botMessage: number = 0;
  @State private selectedBot: boolean = false;
  private botBack: (() => void) | undefined;
  private albumBack: (() => void) | undefined;
  private ephemeralChat: number = 0;
  private ephemeralBack: (() => void) | undefined;
  private secretInfoBack: (() => void) | undefined;
  private commentsChannel: number = 0;
  private commentsBack: (() => void) | undefined;
  @State private pollCreateChat: number = 0;
  @State private pollVotersMessage: number = 0;
  private pollVotersChat: number = 0;
  private pollVotersBack: (() => void) | undefined;
  private pollCreateBack: (() => void) | undefined;
  @State private pollCloseMessage: number = 0;
  private pollCloseChat: number = 0;
  private pollCloseBack: (() => void) | undefined;
  @State private pollVoteMessage: number = 0;
  private pollVoteChat: number = 0;
  private pollVoteBack: (() => void) | undefined;
  @State private messageLinkChoices: MessageLink[] = [];
  @State private selectedMessageLink: MessageLink = { url: '', label: '', host: '', kind: 'unsupported' };
  @State private selectionChatId: number = 0;
  @State private selectionIds: number[] = [];
  @State private selectionBusy: boolean = false;
  @State private activityLabel: string = '';
  @State private formatOpen: boolean = false;
  @State private emojiOpen: boolean = false;
  private emojiStart: number = 0;
  private emojiEnd: number = 0;
  private selectionText: string = '';
  @State private formatStart: number = 0;
  @State private formatEnd: number = 0;
  private formatText: string = '';
  private formatChatId: number = 0;
  private formatEditingId: number = 0;
  private selectionStart: number = 0;
  private selectionEnd: number = 0;
  @State private selectionPlan: SelectionPlan = { id: 0, chatId: 0, ids: [], count: 0, preview: '', canCopy: false, canForward: false, canDeleteSelf: false, canDeleteAll: false };
  @State private actionTarget: ActionTarget = { message: { id: 0, chatId: 0, date: 0, text: '', outgoing: false, state: 'sent' },
    canReply: false, canEdit: false, canDeleteSelf: false, canDeleteAll: false, canForward: false, canCopy: false };
  @State private forwardChats: ChatSummary[] = [];
  @State private forwardQuery: string = '';
  @State private forwardChatId: number = 0;
  @State private forwardTitle: string = '';
  @State private forwardCopy: boolean = false;
  @State private forwardRemoveCaption: boolean = false;
  @State private deleteAll: boolean = false;
  @State private chatCount: number = 0;
  @State private messageCount: number = 0;
  @State private chatsLoading: boolean = false;
  @State private chatsExhausted: boolean = false;
  @State private historyLoading: boolean = false;
  @State private historyExhausted: boolean = false;
  @State private historyLimited: boolean = false;
  @State private viewing: boolean = false;
  @State private safeTop: number = 40;
  @State private safeBottom: number = 24;
  @State private safeLeft: number = 0;
  @State private safeRight: number = 0;
  @State private previewMedia: MediaSummary = { kind: 'photo', width: 0, height: 0, duration: 0, caption: '', fileName: '', spoiler: false,
    file: { id: 0, size: 0, expectedSize: 0, downloadedSize: 0, path: '', canDownload: false, downloading: false, completed: false, error: '' } };
  private service: TelegramService | undefined = undefined;
  private stateUnsubscribe: (() => void) | undefined = undefined;
  private storeUnsubscribe: (() => void) | undefined = undefined;
  private composeUnsubscribe: (() => void) | undefined = undefined;
  private chats = new KeyedDataSource<ChatSummary>((chat: ChatSummary) => `${chat.id}`);
  private messages = new KeyedDataSource<MessageRow>((row: MessageRow) => row.rowKey, albumRowFingerprint);
  @State private serviceOpening: string = '';
  @State private windowDark: boolean = false;
  private toneUnsubscribe: (() => void) | undefined;
  private messageScroller: Scroller = new Scroller();
  private atBottom: boolean = true;
  private stickToBottom: boolean = true;
  private userScrolling: boolean = false;
  private firstVisible: number = 0;
  private lastMessageId: number = 0;
  private anchorId: number = 0;
  private pageGeneration: number = 0;
  private chatGeneration: number = 0;
  private viewerScrollY: number = 0;
  private headerGlass: GlassStyle = new GlassStyle(false, false, 26);
  private composerGlass: GlassStyle = new GlassStyle(false, false, 30);
  private welcomeGlass: GlassStyle = new GlassStyle(false, false, 32);
  private avoidCallback: () => void = () => { this.updateSafeArea(); };
  private socialScrollY: number = 0;
  private actionEpoch: number = 0;
  private composerController: TextAreaController = new TextAreaController();
  private chatListQueryController: TextInputController = new TextInputController();
  private attachmentFiles: AttachmentFiles | undefined = undefined;
  private localSettings: LocalSettings | undefined = undefined;
  private active: boolean = false;
  private muteTimer: number = -1;

  @State private privacy: ContentWindowState = AppSession.privacy.snapshot();
  @State private appLock: LockSnapshot = emptyLock();
  @State private profileState: ProfilesSnapshot = emptyProfiles();
  @State private profilesOpen: boolean = false;
  private profilesBack: (() => void) | undefined;
  private profilesUnsubscribe: (() => void) | undefined;
  private apiReadFor: string = '';
  private apiReadEpoch: number = 0;
  private appLockUnsubscribe: (() => void) | undefined;
  private privacyUnsubscribe: (() => void) | undefined;
  aboutToAppear(): void {
    this.active = true;
    this.appLock = AppSession.lock?.snapshot() || emptyLock();
    this.appLockUnsubscribe = AppSession.lock?.subscribe(() => {
      if (!this.active) return;
      this.appLock = AppSession.lock!.snapshot();
      if (this.appLock.locked) {
        this.emojiOpen = false;
        ++this.apiReadEpoch; this.apiReadFor = ''; this.apiId = ''; this.apiHash = ''; this.profilesOpen = false;
        this.authInput = '';
        this.composerController.stopEditing(); this.authorizationInput.stopEditing(); this.chatListQueryController.stopEditing();
        this.viewing = false; this.musicOpen = false; this.libraryOpen = false; this.voiceRecordChat = 0;
        this.settingsOpen = false; this.socialMode = ''; this.searchOpen = false; this.pinnedListOpen = false; this.reactionOpen = false;
        this.botChat = 0; this.botKeyboard = false; this.botMessage = 0; this.albumChat = 0; this.ephemeralMessage = 0; this.secretInfoChat = 0; this.commentsPost = 0; this.topicsOpen = false; this.pollVoteMessage = 0; this.pollCloseMessage = 0; this.pollCreateChat = 0; this.pollVotersMessage = 0;
        this.scheduledChat = 0; this.foldersOpen = false; this.formatOpen = false; this.attachmentMenu = false; this.closeActions(); this.closeIncoming();
      } else if (AppSession.visible && !this.connected) this.readAccountCredentials();
    });
    this.profileState = AppSession.profiles?.snapshot() || this.profileState;
    this.profilesUnsubscribe = AppSession.profiles?.subscribe(() => {
      if (!this.active) return;
      const next = AppSession.profiles!.snapshot();
      if (next.active !== this.profileState.active) { ++this.apiReadEpoch; this.apiReadFor = ''; this.apiId = ''; this.apiHash = ''; }
      this.profileState = next;
      if (!this.connected && !next.busy) this.readAccountCredentials();
    });
    this.privacy = AppSession.privacy.snapshot();
    this.privacyUnsubscribe = AppSession.privacy.subscribe(() => { if (this.active) { this.privacy = AppSession.privacy.snapshot(); if (AppSession.visible && !this.connected) this.readAccountCredentials(); } });
    this.windowDark = AppSession.darkWindow;
    this.toneUnsubscribe = AppSession.subscribeTone((dark: boolean) => { if (this.active) this.windowDark = dark; });
    this.muteTimer = setInterval(() => {
      if (this.active && this.service && this.service.store.listChats().some((chat: ChatSummary) => chat.notificationSettings?.use_default_mute_for === false)) {
        this.chats.replace(this.listedChats());
      }
    }, 30000);
    this.incomingState = AppSession.incoming.snapshot();
    this.incomingUnsubscribe = AppSession.incoming.subscribe(() => {
      if (this.active) { this.incomingState = AppSession.incoming.snapshot(); this.tryNotificationIncoming(); }
    });
    const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    if (context) {
      this.localSettings = new LocalSettings(context);
      this.localSettings.load().then(options => { if (this.active) { this.autoScroll = options.autoScroll; this.settingsReady = true; } })
        .catch(() => { if (this.active) { this.errorText = '本地偏好读取失败，可继续连接'; this.settingsReady = true; } });
    }
    this.readAccountCredentials();
    this.getUIContext().setKeyboardAvoidMode(KeyboardAvoidMode.RESIZE);
    this.updateSafeArea();
    try { AppSession.mainWindow?.on('avoidAreaChange', this.avoidCallback); } catch (_) {}
  }

  private updateSafeArea(): void {
    try {
      const mainWindow = AppSession.mainWindow;
      if (!mainWindow) return;
      const system = mainWindow.getWindowAvoidArea(window.AvoidAreaType.TYPE_SYSTEM);
      const gesture = mainWindow.getWindowAvoidArea(window.AvoidAreaType.TYPE_NAVIGATION_INDICATOR);
      const cutout = mainWindow.getWindowAvoidArea(window.AvoidAreaType.TYPE_CUTOUT);
      const ui = this.getUIContext();
      this.safeTop = ui.px2vp(Math.max(system.topRect.height, cutout.topRect.height));
      this.safeBottom = Math.max(12, ui.px2vp(Math.max(system.bottomRect.height, gesture.bottomRect.height)));
      this.safeLeft = ui.px2vp(Math.max(system.leftRect.width, cutout.leftRect.width));
      this.safeRight = ui.px2vp(Math.max(system.rightRect.width, cutout.rightRect.width));
    } catch (_) { /* Conservative insets keep controls clear when avoidance APIs are unavailable. */ }
  }

  onBackPress(): boolean {
    if (!this.appLock.ready || this.appLock.locked) return true;
    if (this.ephemeralMessage) { this.ephemeralBack?.(); return true; }
    if (this.albumChat) { this.albumBack?.(); return true; }
    if (this.botChat) { this.botBack?.(); return true; }
    if (this.secretInfoChat) { this.secretInfoBack?.(); return true; }
    if (this.profilesOpen) { this.profilesBack?.(); return true; }
    if (this.service?.logout.snapshot().locked) return true;
    if (this.notificationPreferencesChat) { this.notificationPreferencesBack?.(); return true; }
    if (this.notificationInboxOpen) { this.notificationInboxBack?.(); return true; }
    if (this.scheduledChat) { if (this.scheduledBack) this.scheduledBack(); else this.scheduledChat = 0; return true; }
    if (this.foldersOpen) { this.foldersBack?.(); return true; }
    if (this.commentsPost) { this.commentsBack?.(); return true; }
    if (this.pollVotersMessage) { this.pollVotersBack?.(); return true; }
    if (this.pollCreateChat) { this.pollCreateBack?.(); return true; }
    if (this.pollCloseMessage) { this.pollCloseBack?.(); return true; }
    if (this.pollVoteMessage) { this.pollVoteBack?.(); return true; }
    if (this.voiceRecordChat) { if (this.voiceRecordBack) this.voiceRecordBack(); else this.voiceRecordChat = 0; return true; }
    if (this.topicsOpen) { this.topicsBack?.(); return true; }
    if (this.musicOpen) { this.musicOpen = false; return true; }
    if (this.libraryOpen) { this.libraryBack?.(); return true; }
    if (this.pinnedListOpen) { if (!this.pinnedOpening) this.pinnedListOpen = false; return true; }
    if (this.reactionOpen) { if (!this.reactionOpening) { if (this.reactionBack) this.reactionBack(); else this.closeReactions(); } return true; }
    if (this.searchOpen) { if (!this.searchOpening) { if (this.searchBack) this.searchBack(); else this.searchOpen = false; } return true; }
    if (this.incomingKind === 'notification') { this.closeIncoming(); return true; }
    if (this.incomingKind) { if (!this.incomingBusy) { if (this.socialBack) this.socialBack(); else this.closeIncoming(); } return true; }
    if (this.settingsOpen) { if (this.settingsBack) this.settingsBack(); else this.settingsOpen = false; return true; }
    if (this.actionMode) { this.closeActions(); return true; }
    if (this.formatOpen) { this.formatOpen = false; return true; }
    if (this.emojiOpen) { this.emojiOpen = false; return true; }
    if (this.selectionChatId) { this.service?.selection.clear(); return true; }
    if (this.socialMode) { if (this.socialBack) this.socialBack(); else this.closeSocial(); return true; }
    if (this.viewing) { this.closeMedia(); return true; }
    if (this.selectedId && this.canReturnFolder()) { this.backConversation(); return true; }
    return false;
  }

  private closeMedia(): void {
    this.viewing = false;
    const generation = this.pageGeneration;
    const navigation = this.chatGeneration;
    const offset = this.viewerScrollY;
    setTimeout(() => {
      if (!this.viewing && generation === this.pageGeneration && navigation === this.chatGeneration) {
        this.messageScroller.scrollTo({ xOffset: 0, yOffset: offset });
      }
    }, 50);
  }

  aboutToDisappear(): void {
    this.active = false;
    this.appLockUnsubscribe?.();
    this.profilesUnsubscribe?.(); ++this.apiReadEpoch;
    if (AppSession.attachments === this.attachmentFiles) AppSession.attachments = undefined;
    this.contentScope?.close(); this.contentScope = undefined; this.contentOwner = undefined;
    this.privacyUnsubscribe?.();
    this.clearLoginCodeState();
    this.diagnostics.stop().catch(() => undefined);
    this.toneUnsubscribe?.(); this.toneUnsubscribe = undefined;
    if (this.muteTimer !== -1) clearInterval(this.muteTimer);
    this.muteTimer = -1;
    this.incomingUnsubscribe?.();
    this.closeIncoming();
    try { AppSession.mainWindow?.off('avoidAreaChange', this.avoidCallback); } catch (_) {}
    ++this.pageGeneration;
    ++this.chatGeneration;
    this.stateUnsubscribe?.();
    this.storeUnsubscribe?.();
    this.stateUnsubscribe = undefined;
    this.storeUnsubscribe = undefined;
    AppSession.stop().catch(() => undefined);
    this.service = undefined;
  }

  private requireConversation(chatId: number): void {
    if (this.contentOwner !== AppSession.content) { this.contentScope?.close(); this.contentOwner = AppSession.content; this.contentScope = this.contentOwner?.open(); }
    this.contentScope?.update(chatId ? [chatId].concat(messageSources(this.service?.store.listMessages(chatId) || [])) : []);
  }
  private syncContentPrivacy(): void { this.requireConversation(this.selectedId); }
  private async leaveProtectedContent(): Promise<void> {
    this.clearFolderReturn();
    this.scheduledChat = 0; this.foldersOpen = false; this.service?.folders.suspend();
    this.voiceRecordChat = 0; AppSession.recordingCancel?.();
    this.botChat = 0; this.botKeyboard = false; this.botMessage = 0; this.albumChat = 0; this.ephemeralMessage = 0; this.secretInfoChat = 0; this.commentsPost = 0; this.topicsOpen = false; this.pollVoteMessage = 0; this.pollCloseMessage = 0; this.pollCreateChat = 0; this.pollVotersMessage = 0;
    try { await AppSession.music?.stop(); } catch (_) {}
    this.service?.selection.clear(); this.closeActions(); this.service?.closeChat(); ++this.chatGeneration;
    this.selectedId = 0; this.messages.replace([]); this.viewing = false; this.searchOpen = false;
    this.libraryOpen = false; this.musicOpen = false; this.incomingKind = ''; this.socialMode = '';
    this.settingsOpen = false; this.notificationInboxOpen = false; this.notificationInboxBack = undefined; this.notificationPreferencesChat = 0; this.notificationPreferencesBack = undefined; this.reactionOpen = false; this.pinnedListOpen = false; this.formatOpen = false;
    this.syncContentPrivacy();
  }
  private report(error: Error): void { this.errorText = error.message || '操作失败，请重试'; }
  private composerErrorText(): string {
    return this.compose.error && this.compose.error !== this.errorText ? this.compose.error : this.compose.syncError && this.compose.syncError !== this.errorText ? this.compose.syncError : '';
  }
  private listedChats(): ChatSummary[] {
    const service = this.service;
    if (!service) return [];
    return service.store.listChats(this.search, this.archiveOpen ? 'archive' : 'main').map((chat: ChatSummary) => {
      const draft = service.drafts.get(chat.id);
      chat.draftText = !draft.supported ? '此草稿暂不支持' : draft.text || (draft.replyId ? '回复消息' : '');
      return chat;
    });
  }
  private refreshComposer(): void {
    const previousText = this.compose.text, previousEditing = this.compose.editingId;
    this.compose = this.service?.composer.snapshot() || emptyComposer();
    if (this.compose.text !== previousText || this.compose.editingId !== previousEditing || !AppSession.visible || !this.compose.chatId) {
      this.formatOpen = false; this.emojiOpen = false;
    }
    this.attachmentAllowed = !!this.compose.attachment && (this.service?.social.mediaAccess(this.selectedId, this.compose.attachment.kind).allowed || false);
    this.anyMediaAllowed = ['photo', 'video', 'document', 'voice'].some((kind: string) => this.service?.social.mediaAccess(this.selectedId, kind).allowed || false);
    if (this.wide || !this.selectedId) this.chats.replace(this.listedChats());
  }

  private profileLabel(): string { return this.profileState.profiles.find(profile => profile.id === this.profileState.active)?.label || '账号配置未确认'; }
  private async readAccountCredentials(): Promise<void> {
    if (!this.active || !AppSession.visible || this.connected || this.busy || !this.profileState.loaded || this.profileState.busy || this.apiReadFor === this.profileState.active) return;
    const id = this.profileState.active, epoch = ++this.apiReadEpoch, beforeId = this.apiId, beforeHash = this.apiHash;
    this.apiReadFor = id;
    try {
      const value = await AccountCredentials.read(id);
      if (!this.active || !AppSession.visible || this.connected || this.busy || epoch !== this.apiReadEpoch || this.profileState.active !== id) return;
      if (this.apiId === beforeId && this.apiHash === beforeHash && value) { this.apiId = String(value.apiId); this.apiHash = value.apiHash; this.loginPreparation = emptyLoginPreparation(); }
    } catch (_) { if (this.active && epoch === this.apiReadEpoch) this.errorText = '此账号的 API 配置未能读取，请重新检查系统安全存储'; }
  }
  private async beforeProfileSwitch(): Promise<void> {
    const service = this.service;
    if (this.busy || this.attachmentBusy) throw new Error('请等待当前操作完成');
    await prepareAccountSwitch(service, () => AppSession.stop(), () => this.active && this.profilesOpen && AppSession.visible && this.service === service);
    await this.disconnect();
    ++this.apiReadEpoch; this.apiReadFor = ''; this.apiId = ''; this.apiHash = '';
  }
  private async connect(useDemo: boolean, loginSimulation: boolean = false, parameterSimulation: boolean = false): Promise<void> {
    if (this.busy) return;
    const retained = AppSession.current?.ephemeralPhotos;
    if (retained?.hasResource()) {
      const pending = retained.snapshot(); this.ephemeralChat = pending.chatId; this.ephemeralMessage = pending.messageId;
      this.settingsOpen = false; this.demo = AppSession.current?.synthetic || false; this.errorText = '请先关闭并清理上次受限查看'; return;
    }
    this.busy = true;
    this.errorText = '';
    this.accountViewCleared = false; this.clearFolderReturn();
    const generation = ++this.pageGeneration;
    try {
      if (!AppSession.visible || !useDemo && (!this.profileState.loaded || this.profileState.busy)) throw new Error('请先解锁并读取账号配置');
      const profileId = this.profileState.loaded ? this.profileState.active : 'legacy';
      const credentials: ApiCredentials = useDemo ? { apiId: 1, apiHash: '00000000000000000000000000000000' } : parseApiCredentials(this.apiId, this.apiHash);
      if (!useDemo && !NativeTransport.isAvailable()) {
        throw new Error('尚未打包鸿蒙版 libtdjson.so。请按 README 接入原生库，或先体验离线演示。');
      }
      const hostContext = this.getUIContext().getHostContext();
      if (!hostContext) throw new Error('页面上下文不可用，请重新打开应用');
      const context = hostContext as common.UIAbilityContext;
      if (!useDemo) await AccountCredentials.save(profileId, credentials);
      const key = useDemo ? 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=' : await KeyVault.databaseKey(profileId);
      if (generation !== this.pageGeneration || !AppSession.visible || this.profileState.loaded && this.profileState.active !== profileId) return;
      const paths = prepareAccountPaths(context, profileId, useDemo);
      const config: ClientConfig = {
        apiId: credentials.apiId, apiHash: credentials.apiHash,
        databaseDirectory: paths.database, filesDirectory: paths.media,
        databaseEncryptionKey: key
      };
      const client: TdClient = useDemo ? new TdClient(loginSimulation ? new DemoLoginTransport(new DemoTransport(new DemoMediaSource(context, profileId, useDemo)), () => Date.now(),
        parameterSimulation ? { parameterFailures: 1, parameterDelayMs: 5000 } : {}) :
        new DemoTransport(new DemoMediaSource(context, profileId, useDemo))) : new TdClient(new NativeTransport());
      const attachmentFiles = new AttachmentFiles(context, new LocalSettings(context, profileId, useDemo), profileId, useDemo);
      const service = new TelegramService(client, config, new ChatStore(), attachmentFiles, new PollSubmissionJournal(new PollSubmissionAssets('submission')), new FolderSubmissionJournal(new FolderSubmissionAssets('submission')), new ScheduledSubmissionJournal(new ScheduledSubmissionAssets('submission')),new FirstInviteSubmissionJournal(new FirstInviteSubmissionAssets('submission')), () => systemDateTime.getUptime(systemDateTime.TimeType.STARTUP), undefined,
        new NativeNotificationSoundByteReader(client.synthetic ? `${context.filesDir}/media-demo` : config.filesDirectory), new NativePreparedNotificationSoundStore(context), () => AppSession.privacy.snapshot().canRevealProtected);
      this.attachmentFiles = attachmentFiles;
      AppSession.attachments = attachmentFiles;
      this.service = service;
      service.setVisible(AppSession.visible);
      this.demo = useDemo;
      this.loginDemo = useDemo && loginSimulation;
      this.parameterDemo = this.loginDemo && parameterSimulation;
      this.stateUnsubscribe = service.subscribe(() => this.refresh());
      this.storeUnsubscribe = service.store.subscribe(() => this.refresh());
      this.composeUnsubscribe = service.composer.subscribe(() => this.refreshComposer());
      await AppSession.connect(service);
      if (generation !== this.pageGeneration) return;
      AppSession.musicPlayer(context);
      this.connected = true;
      this.refresh();
    } catch (error) {
      if (generation === this.pageGeneration) {
        this.stateUnsubscribe?.();
        this.storeUnsubscribe?.();
        this.composeUnsubscribe?.();
        this.service = undefined;
        this.clearLoginCodeState();
        this.connected = false;
        await AppSession.stop().catch(() => undefined);
        this.report(error as Error);
      }
    } finally {
      if (generation === this.pageGeneration) this.busy = false;
    }
  }

  private refresh(): void {
    const service = this.service;
    if (!service) return;
    const retainedPhoto = service.ephemeralPhotos.snapshot();
    if (retainedPhoto.cleanupRequired && AppSession.visible) { this.ephemeralChat = retainedPhoto.chatId; this.ephemeralMessage = retainedPhoto.messageId; this.settingsOpen = false; }
    if (this.voiceRecordChat && (service !== this.voiceRecordOwner || this.selectedId !== this.voiceRecordChat ||
      service.auth.state !== 'authorizationStateReady' || !service.social.mediaAccess(this.voiceRecordChat, 'voice').allowed)) {
      this.voiceRecordChat = 0; AppSession.recordingCancel?.();
    }
    this.syncContentPrivacy();
    if (!this.accountViewCleared && (service.logout.snapshot().locked || ['authorizationStateLoggingOut', 'authorizationStateClosing', 'authorizationStateClosed'].includes(service.auth.state))) {
      this.accountViewCleared = true; this.clearFolderReturn(); ++this.chatGeneration;
      this.voiceRecordChat = 0; AppSession.recordingCancel?.();
      this.botChat = 0; this.botKeyboard = false; this.botMessage = 0; this.albumChat = 0; this.ephemeralMessage = 0; this.secretInfoChat = 0; this.commentsPost = 0; this.topicsOpen = false; this.pollVoteMessage = 0; this.pollCloseMessage = 0; this.pollCreateChat = 0; this.pollVotersMessage = 0;
      this.selectedId = 0; this.selectedTitle = ''; this.selectedPeerId = 0;
      this.scheduledChat = 0; this.foldersOpen = false; this.viewing = false; this.socialMode = ''; this.incomingKind = ''; this.actionMode = ''; this.formatOpen = false;
      this.musicOpen = false; this.libraryOpen = false; this.searchOpen = false; this.pinnedListOpen = false; this.reactionOpen = false;
      this.compose = emptyComposer(); this.messages.replace([]); this.chats.replace([]);
      AppSession.incoming.clear(); AppSession.stopPlayback().catch(() => undefined);
      if (!service.logout.snapshot().locked) { this.settingsOpen = false; this.settingsBack = undefined; }
    }
    const selection = service.selection.snapshot();
    this.selectionChatId = selection.chatId; this.selectionIds = selection.ids; this.selectionBusy = selection.busy;
    const activity = service.activity.snapshot(); this.activityLabel = activity.chatId === this.selectedId ? activity.label : '';
    if (this.authState !== service.auth.state) this.authInput = '';
    this.authState = service.auth.state;
    if (this.authState !== 'authorizationStateReady') this.notificationInboxOpen = false;
    if (this.authState !== 'authorizationStateReady') this.notificationPreferencesChat = 0;
    this.parameters = service.loginParameters.snapshot();
    this.authHint = service.auth.hint;
    this.authLink = service.auth.link;
    this.refreshLoginCodeState();
    this.status = this.demo ? '离线演示' : service.connection;
    this.pinState = service.messagePins.snapshot();
    this.chatsLoading = this.archiveOpen ? service.archive.loading : service.chatsLoading;
    this.chatsExhausted = this.archiveOpen ? service.archive.exhausted : service.chatsExhausted;
    this.historyLoading = service.history.loading;
    this.historyExhausted = service.history.exhausted;
    this.historyLimited = service.history.limited;
    if (service.error) this.errorText = service.error;
    this.refreshComposer();
    const chats = this.listedChats();
    this.chatCount = chats.length;
    this.chats.replace(chats);
    this.tryNotificationIncoming();
    if (!this.selectedId) return;
    const selected = service.store.getChat(this.selectedId);
    this.selectedForum = isForumChat(service.store, this.selectedId);
    this.selectedUnread = selected?.unreadCount || 0;
    this.selectedTitle = selected?.title || this.selectedTitle;
    this.selectedKind = selected?.kind || 'private';
    this.selectedProtected = selected?.hasProtectedContent === true;
    this.selectedPeerId = selected?.peerId || 0; this.selectedBlock = selected?.blockList || '';
    this.selectedBot = this.selectedKind === 'private' && service.store.getUser(this.selectedPeerId)?.isBot === true;
    const access = service.social.access(this.selectedId);
    this.canSend = access.canSend;
    this.sendReason = access.reason;
    this.groupCount = service.social.cachedGroup(this.selectedId).count;
    const messages = service.store.listMessages(this.selectedId).map((message: MessageSummary) => {
      message.receipt = readReceipt(message, selected, service.social.meId); return message;
    });
    service.composer.reconcile(id => service.store.isDeleted(this.selectedId, id));
    const latest = messages.length > 0 ? messages[messages.length - 1].id : 0;
    this.messageCount = messages.length;
    const rows = messageAlbumRows(messages, this.focusedMessageId);
    this.messages.replace(rows);
    if (this.viewing) { this.lastMessageId = latest; return; }
    const selectedId = this.selectedId;
    const pageGeneration = this.pageGeneration;
    const chatGeneration = this.chatGeneration;
    if (this.anchorId && !this.historyLoading) {
      const index = albumRowIndex(rows, this.anchorId);
      this.anchorId = 0;
      if (index >= 0) setTimeout(() => {
        if (!this.viewing && pageGeneration === this.pageGeneration && chatGeneration === this.chatGeneration && this.selectedId === selectedId) {
          this.messageScroller.scrollToIndex(index, false, ScrollAlign.START);
        }
      }, 50);
    } else if (this.autoScroll && this.atBottom && latest !== this.lastMessageId) {
      setTimeout(() => {
        if (!this.viewing && pageGeneration === this.pageGeneration && chatGeneration === this.chatGeneration && this.selectedId === selectedId) {
          this.messageScroller.scrollEdge(Edge.Bottom);
        }
      }, 50);
    }
    this.lastMessageId = latest;
  }

  private clearFolderReturn(): void { this.folderReturnId = 0; this.folderReturnQuery = ''; this.folderReturnChatId = 0; this.folderReturnOwner = undefined; this.folderInitialId = 0; this.folderInitialQuery = ''; }
  private canReturnFolder(): boolean { return !!this.folderReturnId && this.folderReturnChatId === this.selectedId && this.folderReturnOwner === this.service && this.service?.auth.state === 'authorizationStateReady'; }
  private backConversation(): void {
    if (this.selectionBusy) return;
    const restore = this.canReturnFolder(), folderId = this.folderReturnId, query = this.folderReturnQuery;
    this.service?.selection.clear(); this.closeActions(); this.resetComposer(); ++this.chatGeneration; this.service?.closeChat(); this.selectedId = 0; this.syncContentPrivacy();
    this.clearFolderReturn();
    if (restore) { this.folderInitialId = folderId; this.folderInitialQuery = query; this.foldersOpen = true; }
  }
  private async selectChat(chat: ChatSummary, messageId: number = 0, fromFolder: boolean = false): Promise<void> {
    this.voiceRecordChat = 0; AppSession.recordingCancel?.();
    if (this.selectionBusy) return;
    if (!fromFolder) this.clearFolderReturn();
    this.botChat = 0; this.botKeyboard = false; this.botMessage = 0; this.albumChat = 0; this.ephemeralMessage = 0; this.secretInfoChat = 0; this.commentsPost = 0; this.topicsOpen = false; this.pollVoteMessage = 0; this.pollCloseMessage = 0; this.pollCreateChat = 0; this.pollVotersMessage = 0;
    this.requireConversation(chat.id);
    this.service?.serviceMessages.cancel();
    this.serviceOpening = '';
    this.service?.selection.clear();
    this.closeActions();
    this.resetComposer();
    this.viewing = false;
    const navigation = ++this.chatGeneration;
    const generation = this.pageGeneration;
    const service = this.service;
    this.selectedId = chat.id;
    this.selectedForum = service ? isForumChat(service.store, chat.id) : false;
    this.selectedTitle = chat.title;
    this.noticeText = '';
    this.selectedKind = chat.kind || 'private';
    this.selectedPeerId = chat.peerId || 0; this.selectedBlock = chat.blockList || '';
    this.errorText = '';
    this.atBottom = !messageId; this.focusedMessageId = messageId;
    this.stickToBottom = !messageId; this.userScrolling = false;
    this.showLatest = !!messageId; this.latestBusy = false;
    this.lastMessageId = 0;
    this.anchorId = 0;
    this.messages.replace([]);
    this.messageCount = 0;
    try {
      if (messageId) await service?.openSearchResult(chat.id, messageId); else await service?.openChat(chat.id);
    } catch (error) {
      if (generation === this.pageGeneration && navigation === this.chatGeneration && service === this.service) this.report(error as Error);
      if (messageId) throw new Error('无法定位这条消息');
    }
    if (generation === this.pageGeneration && navigation === this.chatGeneration && service === this.service) {
      this.refresh();
      setTimeout(() => {
        if (!this.viewing && generation === this.pageGeneration && navigation === this.chatGeneration) {
          if (messageId) {
            const index = this.rowIndex(messageId);
            if (index >= 0) this.messageScroller.scrollToIndex(index, false, ScrollAlign.CENTER);
          } else this.messageScroller.scrollEdge(Edge.Bottom);
        }
      }, 50);
    }
  }

  private async older(): Promise<void> {
    if (this.historyLoading || this.historyLimited || this.historyExhausted) return;
    this.atBottom = false;
    this.stickToBottom = false;
    const anchorIndex = Math.max(0, Math.min(this.firstVisible, this.messages.totalCount() - 1));
    this.anchorId = this.messages.totalCount() > 0 ? this.messages.getData(anchorIndex).id : 0;
    const navigation = this.chatGeneration;
    const generation = this.pageGeneration;
    const service = this.service;
    try { await service?.loadHistory(); } catch (error) {
      if (generation === this.pageGeneration && navigation === this.chatGeneration && service === this.service) this.report(error as Error);
    }
    if (generation === this.pageGeneration && navigation === this.chatGeneration && service === this.service) this.refresh();
  }

  private async latestMessages(): Promise<void> {
    if (this.latestBusy || !this.selectedId) return;
    const service = this.service, generation = this.pageGeneration, navigation = ++this.chatGeneration;
    this.latestBusy = true; this.composerController.stopEditing(); this.closeActions();
    try {
      await service?.returnToLatest();
      if (service !== this.service || generation !== this.pageGeneration || navigation !== this.chatGeneration) return;
      this.focusedMessageId = 0; this.anchorId = 0; this.atBottom = true; this.stickToBottom = true; this.showLatest = false; this.noticeText = ''; this.refresh();
      setTimeout(() => { if (service === this.service && generation === this.pageGeneration && navigation === this.chatGeneration) this.messageScroller.scrollEdge(Edge.Bottom); }, 50);
    } catch (error) { if (service === this.service && generation === this.pageGeneration && navigation === this.chatGeneration) this.report(error as Error); }
    finally { if (service === this.service && generation === this.pageGeneration && navigation === this.chatGeneration) this.latestBusy = false; }
  }

  private async send(): Promise<void> {
    if (this.compose.sending || this.attachmentBusy || (!this.compose.text.trim() && !this.compose.attachment && !this.compose.editingCaption)) return;
    const selectedId = this.selectedId;
    const generation = this.pageGeneration;
    const navigation = this.chatGeneration;
    const service = this.service;
    if (!service) return;
    const editingId = this.compose.editingId;
    this.errorText = '';
    try {
      await service.composer.submit();
      if (generation === this.pageGeneration && navigation === this.chatGeneration && service === this.service && this.selectedId === selectedId) {
        if (editingId) this.noticeText = '消息已编辑';
        if (!editingId) { this.atBottom = true; this.stickToBottom = true; }
        this.refresh();
      }
    } catch (error) {
      if (generation === this.pageGeneration && navigation === this.chatGeneration && service === this.service) this.report(error as Error);
    }
  }

  private async disconnect(): Promise<void> {
    const retained = AppSession.current?.ephemeralPhotos;
    if (retained?.hasResource()) {
      try { await retained.close(); }
      catch (_) { const pending = retained.snapshot(); this.ephemeralChat = pending.chatId; this.ephemeralMessage = pending.messageId; this.settingsOpen = false; this.errorText = '受限查看清理未确认，连接已保留供检查'; return; }
    }
    ++this.apiReadEpoch; this.apiReadFor = '';
    if (AppSession.attachments === this.attachmentFiles) AppSession.attachments = undefined;
    this.attachmentFiles = undefined;
    this.voiceRecordChat = 0; AppSession.recordingCancel?.();
    this.notificationInboxOpen = false; this.notificationInboxBack = undefined;
    this.notificationPreferencesChat = 0; this.notificationPreferencesBack = undefined;
    this.settingsOpen = false; this.settingsBack = undefined;
    this.service?.selection.clear(); this.selectionChatId = 0; this.selectionIds = []; this.selectionBusy = false;
    this.actionBusy = false;
    this.pinBusyIds = []; this.pinNotice = '';
    this.unreadBusyIds = [];
    this.notificationBusyIds = [];
    this.archiveBusyIds = []; this.archiveOpen = false;
    this.bulkReadBusy = false;
    this.historyBusyIds = [];
    this.pinnedListOpen = false; this.pinnedOpening = false;
    this.reactionOpen = false; this.reactionOpening = false; this.reactionBusyKeys = [];
    this.reactionBack = undefined;
    this.libraryOpen = false; this.libraryBack = undefined;
    this.searchOpen = false; this.musicOpen = false; this.searchOpening = false;
    this.closeActions();
    this.resetComposer();
    this.viewing = false;
    this.socialMode = '';
    const generation = ++this.pageGeneration;
    ++this.chatGeneration;
    this.stateUnsubscribe?.();
    this.storeUnsubscribe?.();
    this.composeUnsubscribe?.();
    this.service = undefined;
    this.clearLoginCodeState();
    this.attachmentBusy = false; this.attachmentMenu = false;
    this.clearFolderReturn(); this.scheduledChat = 0; this.foldersOpen = false; this.connected = false; this.botChat = 0; this.botKeyboard = false; this.botMessage = 0; this.albumChat = 0; this.ephemeralMessage = 0; this.secretInfoChat = 0; this.commentsPost = 0; this.topicsOpen = false; this.pollVoteMessage = 0; this.pollCloseMessage = 0; this.pollCreateChat = 0; this.pollVotersMessage = 0;
    this.selectedId = 0;
    this.authInput = '';
    this.chats.replace([]);
    this.messages.replace([]);
    this.busy = true;
    try { await AppSession.stop(); } catch (error) {
      if (generation === this.pageGeneration) this.report(error as Error);
    } finally { if (generation === this.pageGeneration) { this.busy = false; this.readAccountCredentials(); } }
  }

  private async refreshAuthorization(): Promise<void> {
    if (this.busy) return;
    const service = this.service, generation = this.pageGeneration;
    this.busy = true; this.errorText = ''; this.authorizationInput.stopEditing();
    try { await service?.refreshAuthorization(); }
    catch (_) { if (generation === this.pageGeneration) this.errorText = '无法刷新登录状态，请检查连接后重试'; }
    finally { if (generation === this.pageGeneration) this.busy = false; }
  }
  private async reconnectAuthorization(): Promise<void> {
    if (this.busy) return;
    const demo = this.demo, loginDemo = this.loginDemo, parameterDemo = this.parameterDemo;
    await this.disconnect(); await this.connect(demo, loginDemo, parameterDemo);
  }
  private async retryParameters(): Promise<void> {
    const service = this.service;
    if (this.busy || !service || !this.parameters.canRetry) return;
    this.errorText = '';
    try { await service.loginParameters.retry(); }
    catch (_) { if (service === this.service) this.refresh(); }
  }

  private async moreChats(archived: boolean = this.archiveOpen): Promise<void> {
    const generation = this.pageGeneration;
    const service = this.service;
    try { if (archived) await service?.archive.load(); else await service?.loadChats(); } catch (error) {
      if (generation === this.pageGeneration && service === this.service) this.report(error as Error);
    }
  }

  private time(date: number): string {
    if (!date) return '';
    const value = new Date(date * 1000);
    return `${value.getHours().toString().padStart(2, '0')}:${value.getMinutes().toString().padStart(2, '0')}`;
  }

  private openSocial(mode: string, userId: number = 0): void {
    this.socialScrollY = 0;
    if (this.selectedId && !this.socialMode) {
      try { this.socialScrollY = this.messageScroller.currentOffset().yOffset; } catch (_) {}
    }
    this.socialUserId = userId;
    this.socialMode = mode;
  }

  private closeActions(): void {
    if (this.actionBusy && this.actionMode.startsWith('bulk')) return;
    this.actionEpoch++;
    this.actionMode = ''; this.actionBusy = false; this.actionError = '';
    this.readDateText = '';
    this.forwardChatId = 0; this.forwardTitle = ''; this.forwardQuery = ''; this.forwardChats = [];
    this.forwardCopy = false; this.forwardRemoveCaption = false;
    this.messageLinkChoices = []; this.selectedMessageLink = { url: '', label: '', host: '', kind: 'unsupported' };
  }
  private async showReadDate(): Promise<void> {
    const service = this.service, target = this.actionTarget.message;
    if (!service || this.actionBusy || !this.active || !AppSession.visible || service.auth.state !== 'authorizationStateReady') return;
    const epoch = ++this.actionEpoch;
    this.actionMode = 'read-date'; this.actionBusy = true; this.actionError = ''; this.readDateText = '';
    try {
      const value = await service.actions.readDate(target.chatId, target.id);
      if (service === this.service && epoch === this.actionEpoch && this.active && AppSession.visible && this.selectedId === target.chatId && this.actionMode === 'read-date' && service.auth.state === 'authorizationStateReady') this.readDateText = readDateLabel(value);
    } catch (error) { if (service === this.service && epoch === this.actionEpoch && this.actionMode === 'read-date') this.actionError = (error as Error).message; }
    finally { if (epoch === this.actionEpoch) this.actionBusy = false; }
  }
  private resetComposer(): void {
    this.emojiOpen = false; this.selectionText = '';
    this.formatOpen = false; this.formatError = ''; this.selectionStart = 0; this.selectionEnd = 0;
    this.attachmentMenu = false;
    this.service?.composer.select(0);
    this.compose = emptyComposer();
  }
  private cancelEdit(): void {
    this.service?.composer.cancelEdit();
  }
  private toggleEmoji(): void {
    if (this.emojiOpen) { this.emojiOpen = false; return; }
    this.emojiStart = this.selectionText === this.compose.text ? this.selectionStart : this.compose.text.length;
    this.emojiEnd = this.selectionText === this.compose.text ? this.selectionEnd : this.compose.text.length;
    this.composerController.stopEditing(); this.attachmentMenu = false; this.formatOpen = false; this.emojiOpen = true;
  }
  private pickEmoji(emoji: string): void {
    const composer = this.service?.composer;
    if (!this.emojiOpen || !AppSession.visible || !composer || composer.snapshot().chatId !== this.selectedId) return;
    try {
      const caret = composer.insertEmoji(emoji, this.emojiStart, this.emojiEnd);
      this.emojiOpen = false; this.selectionStart = caret; this.selectionEnd = caret; this.selectionText = composer.snapshot().text;
      this.composerController.caretPosition(caret);
    } catch (error) { this.report(error as Error); }
  }
  private async pickAttachment(kind: string, sample: boolean): Promise<void> {
    const service = this.service, files = this.attachmentFiles, chatId = this.selectedId;
    if (!service || !files || !chatId || this.attachmentBusy || this.compose.sending) return;
    this.attachmentBusy = true; this.attachmentMenu = false; this.composerController.stopEditing();
    const generation = this.pageGeneration, navigation = this.chatGeneration;
    let file: OutgoingAttachment | undefined = undefined;
    try {
      file = sample ? await files.demo(kind) : await files.pick(kind);
      if (!file) return;
      if (generation !== this.pageGeneration || navigation !== this.chatGeneration || service !== this.service || chatId !== this.selectedId) {
        await files.release(file); file = undefined; return;
      }
      service.composer.attach(file); file = undefined;
    } catch (error) {
      if (file) await files.release(file);
      if (generation === this.pageGeneration && navigation === this.chatGeneration) this.report(error as Error);
    } finally { if (generation === this.pageGeneration) this.attachmentBusy = false; }
  }
  private openVoiceRecording(): void {
    if (!this.service || !this.attachmentFiles || !this.selectedId || this.attachmentBusy || this.compose.sending || this.compose.editingId ||
      this.compose.attachment || !this.compose.supported || this.compose.conflict || !this.service.social.mediaAccess(this.selectedId, 'voice').allowed) return;
    this.voiceRecordOwner = this.service; this.voiceRecordFiles = this.attachmentFiles;
    this.voiceRecordPage = this.pageGeneration; this.voiceRecordNavigation = this.chatGeneration;
    this.voiceRecordChat = this.selectedId; this.attachmentMenu = false; this.composerController.stopEditing();
  }
  private setMediaExpiry(seconds: number): void {
    try { this.service?.composer.setAttachmentSelfDestruct(seconds); }
    catch (error) { this.report(error as Error); }
  }
  private async useVoiceRecording(file: OutgoingAttachment): Promise<void> {
    const owner = this.voiceRecordOwner, files = this.voiceRecordFiles, chatId = this.voiceRecordChat;
    this.voiceRecordChat = 0;
    const current = owner && owner === this.service && files && files === this.attachmentFiles && chatId === this.selectedId &&
      this.voiceRecordPage === this.pageGeneration && this.voiceRecordNavigation === this.chatGeneration;
    try {
      if (!current || !owner.social.mediaAccess(chatId, 'voice').allowed) { await files?.release(file); return; }
      owner.composer.attach(file);
    } catch (error) { await files?.release(file); if (current) this.report(error as Error); }
  }
  @Builder
  private attachmentPicker() {
    if (this.attachmentMenu) {
      Column({ space: 6 }) {
        Text('选择一个附件').fontSize(14).fontColor('#41638C')
        if (this.selectedKind !== 'secret') { Button('发送相册 · 多图/视频').id('album-open').fontSize(13).enabled(!this.compose.sending && !this.attachmentBusy)
          .onClick(() => { this.composerController.stopEditing(); this.attachmentMenu = false; this.albumChat = this.selectedId; }) }
        if (this.selectedKind === 'secret') { Text('秘密聊天附件使用当前会话的销毁设置；发送前复核密钥与文件。').fontSize(11).fontColor('#62758E') }
        Row({ space: 6 }) {
          Button('选图片').fontSize(12).onClick(() => this.pickAttachment('photo', false))
          Button('选视频').fontSize(12).onClick(() => this.pickAttachment('video', false))
          Button('选文件').fontSize(12).onClick(() => this.pickAttachment('document', false))
          Button('收起附件').fontSize(12).onClick(() => { this.attachmentMenu = false; })
        }
        if (this.selectedKind === 'group' || this.selectedKind === 'supergroup') {
          Button('创建投票').id('open-poll-creation').fontSize(12).enabled(!this.compose.sending && !this.compose.editingId && !this.attachmentBusy)
            .onClick(() => { this.attachmentMenu = false; this.formatOpen = false; this.closeActions(); this.pollCreateChat = this.selectedId; })
        }
        Button('录制语音').id('open-voice-recorder').fontSize(12)
          .enabled(!this.compose.attachment && !this.compose.editingId && (this.service?.social.mediaAccess(this.selectedId, 'voice').allowed || false))
          .onClick(() => this.openVoiceRecording())
        if (this.demo) {
          Text('演示素材仅在本地模拟发送').fontSize(11).fontColor('#B87923')
          Row({ space: 6 }) {
            Button('演示图片').fontSize(12).onClick(() => this.pickAttachment('photo', true))
            Button('演示视频').fontSize(12).onClick(() => this.pickAttachment('video', true))
            Button('演示文件').fontSize(12).onClick(() => this.pickAttachment('document', true))
          }
          Button('演示语音').id('demo-voice-attachment').fontSize(12).onClick(() => this.pickAttachment('voice', true))
        }
      }.padding(10).width('100%').attributeModifier(this.composerGlass)
    }
    if (this.attachmentBusy) { Text('正在准备附件…').fontSize(12).fontColor('#187CFF').padding(8) }
    if (this.compose.attachment) {
      Row({ space: 8 }) {
        if (this.compose.attachment.kind === 'photo') {
          Image(MediaFiles.uri(this.compose.attachment.path)).width(48).height(48).objectFit(ImageFit.Cover).borderRadius(10)
        }
        Column({ space: 3 }) {
          Text(this.compose.attachment.fileName).fontSize(12).fontColor('#41638C').maxLines(1).id('attachment-name')
          Text(`${this.compose.attachment.kind === 'photo' ? '图片' : this.compose.attachment.kind === 'video' ? '视频' : this.compose.attachment.kind === 'voice' ? `语音 · ${this.compose.attachment.duration} 秒` : '文件'} · ${formatBytes(this.compose.attachment.size)}`)
            .fontSize(11).fontColor('#718298')
          if (!this.attachmentAllowed) { Text('此聊天暂不允许发送该附件').fontSize(11).fontColor('#B44739') }
          if (this.compose.attachment.selfDestruct !== undefined) { Text(this.compose.attachment.selfDestruct === -1 ? '一次查看' : `打开后 ${this.compose.attachment.selfDestruct} 秒销毁`).fontSize(11).fontColor('#187CFF') }
        }.layoutWeight(1).alignItems(HorizontalAlign.Start)
        Button('移除附件').fontSize(12).enabled(!this.compose.sending && !this.attachmentBusy).onClick(() => this.service?.composer.removeAttachment())
      }.padding(10).width('100%').attributeModifier(this.composerGlass)
      if (this.selectedKind === 'private' && ['photo', 'video', 'voice'].includes(this.compose.attachment.kind)) {
        Column({ space: 5 }) {
          Scroll() {
            Row({ space: 6 }) {
              ForEach([0, -1, 3, 10, 30, 60], (seconds: number) => {
                Button(seconds === 0 ? '普通' : seconds === -1 ? '一次查看' : `${seconds} 秒`).id(`attachment-expiry-${seconds}`)
                  .fontSize(12).height(30).fontColor((this.compose.attachment?.selfDestruct || 0) === seconds ? '#FFFFFF' : '#41638C')
                  .backgroundColor((this.compose.attachment?.selfDestruct || 0) === seconds ? '#187CFF' : '#EDF4FD')
                  .enabled(!this.compose.sending && !this.attachmentBusy).onClick(() => this.setMediaExpiry(seconds))
              }, (seconds: number) => seconds.toString())
            }
          }.scrollable(ScrollDirection.Horizontal).scrollBar(BarState.Off).width('100%')
          if (this.compose.attachment.selfDestruct !== undefined) {
            Text('仅普通个人会话可用，发送前重新核对收件人；销毁类型回执未确认时保留附件并阻止重复提交。').fontSize(11).fontColor('#62758E')
          }
        }.padding({ left: 10, right: 10, bottom: 6 }).width('100%')
      }
    }
  }
  private async openActions(message: MessageSummary): Promise<void> {
    if (this.selectionChatId) { this.toggleSelection(message); return; }
    if (this.compose.sending || !this.service || this.historyBusyIds.includes(message.chatId)) return;
    this.composerController.stopEditing();
    const epoch = ++this.actionEpoch;
    const chatId = this.selectedId;
    const service = this.service;
    this.actionMode = 'loading'; this.actionBusy = true; this.actionError = '';
    this.actionTarget = { message, canReply: false, canEdit: false, canDeleteSelf: false, canDeleteAll: false, canForward: false, canCopy: false };
    try {
      const target = await service.actions.inspect(message.chatId, message.id);
      if (epoch !== this.actionEpoch || chatId !== this.selectedId || service !== this.service) return;
      target.message.senderName = message.senderName;
      this.actionTarget = target; this.actionMode = 'menu';
    } catch (error) {
      if (epoch === this.actionEpoch) { this.actionError = (error as Error).message; this.actionMode = 'menu'; }
    } finally { if (epoch === this.actionEpoch) this.actionBusy = false; }
  }
  private beginReply(): void {
    this.service?.composer.reply(this.actionTarget.message);
    this.closeActions();
  }
  private openMessageLinks(message: MessageSummary): void {
    if (this.selectionChatId || this.compose.sending) return;
    const choices = messageLinks(message); if (!choices.length) return;
    this.composerController.stopEditing(); this.closeActions();
    this.actionTarget = { message, canReply: false, canEdit: false, canDeleteSelf: false, canDeleteAll: false, canForward: false, canCopy: false };
    this.messageLinkChoices = choices; this.actionMode = 'links';
  }
  private openWebPreview(message: MessageSummary): void {
    if (this.selectionChatId) { this.toggleSelection(message); return; }
    if (this.compose.sending || !message.webPreview) return;
    this.openMessageLinks(message);
    const link = this.messageLinkChoices.find(value => value.url === message.webPreview?.url);
    if (link) this.inspectMessageLink(link);
  }
  private async inspectMessageLink(link: MessageLink): Promise<void> {
    const service = this.service, epoch = this.actionEpoch, target = this.actionTarget.message;
    if (!service || this.actionBusy || link.kind === 'unsupported') return;
    this.actionBusy = true; this.actionError = '';
    try {
      const latest = await service.actions.inspect(target.chatId, target.id);
      const current = messageLinks(latest.message).find(value => value.url === link.url);
      if (!current) throw new Error('链接或原消息已变化，请重新打开');
      if (service === this.service && epoch === this.actionEpoch) { this.selectedMessageLink = current; this.actionMode = 'link-confirm'; }
    } catch (error) { if (service === this.service && epoch === this.actionEpoch) this.actionError = (error as Error).message; }
    finally { if (epoch === this.actionEpoch) this.actionBusy = false; }
  }
  private async openConfirmedMessageLink(): Promise<void> {
    const service = this.service, epoch = this.actionEpoch, target = this.actionTarget.message, link = this.selectedMessageLink;
    if (!service || this.actionBusy || !link.url || link.kind === 'unsupported') return;
    this.actionBusy = true; this.actionError = '';
    try {
      const latest = await service.actions.inspect(target.chatId, target.id);
      if (!messageLinks(latest.message).some(value => value.url === link.url)) throw new Error('链接或原消息已变化，请重新打开');
      if (service !== this.service || epoch !== this.actionEpoch) return;
      if (link.kind === 'telegram') {
        const before = AppSession.incoming.snapshot(); this.closeActions();
        AppSession.incoming.receive(link.url);
        if (!before.active && before.count === 0) this.openIncoming(); else this.noticeText = '链接已加入上方预览队列';
      } else {
        const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
        await context.openLink(link.url, { appLinkingOnly: false });
        if (service === this.service && epoch === this.actionEpoch) { this.closeActions(); this.noticeText = '链接已交给系统处理'; }
      }
    } catch (_) { if (service === this.service && epoch === this.actionEpoch) this.actionError = '链接未能打开，原消息可能已变化或系统暂无可用应用'; }
    finally { if (epoch === this.actionEpoch) this.actionBusy = false; }
  }
  private beginSelection(): void {
    this.formatOpen = false;
    const message = this.actionTarget.message;
    try { this.service?.selection.enter(message.chatId, message.id); this.closeActions(); }
    catch (error) { this.actionError = (error as Error).message; }
  }
  private toggleSelection(message: MessageSummary): void {
    try { this.service?.selection.toggle(message.chatId, message.id); }
    catch (error) { this.report(error as Error); }
  }
  private openFormat(): void {
    this.formatError = '';
    this.formatChatId = this.selectedId; this.formatEditingId = this.compose.editingId; this.formatText = this.compose.text;
    this.formatStart = this.selectionEnd > this.selectionStart ? this.selectionStart : 0;
    this.formatEnd = this.selectionEnd > this.selectionStart ? this.selectionEnd : this.compose.text.length;
    this.formatLanguage = blockLanguage(this.compose.entities || [], this.formatStart, this.formatEnd);
    this.composerController.stopEditing(); this.emojiOpen = false; this.formatOpen = true;
  }
  private applyFormat(style: TextStyle): void {
    if (this.formatChatId !== this.selectedId || this.formatEditingId !== this.compose.editingId || this.formatText !== this.compose.text) {
      this.formatOpen = false; this.report(new Error('输入或会话已变化，请重新选择文字格式')); return;
    }
    try { this.service?.composer.format(this.formatStart, this.formatEnd, style); this.formatError = ''; }
    catch (error) { this.formatError = (error as Error).message || '格式未能应用，请重新选择文字'; }
  }
  private applyBlockCode(): void {
    if (this.formatChatId !== this.selectedId || this.formatEditingId !== this.compose.editingId || this.formatText !== this.compose.text) {
      this.formatOpen = false; this.report(new Error('输入或会话已变化，请重新选择文字格式')); return;
    }
    try { this.service?.composer.blockCode(this.formatStart, this.formatEnd, this.formatLanguage); this.formatError = ''; }
    catch (error) { this.formatError = (error as Error).message; }
  }
  private applyQuote(expandable: boolean = false): void {
    if (this.formatChatId !== this.selectedId || this.formatEditingId !== this.compose.editingId || this.formatText !== this.compose.text) {
      this.formatOpen = false; this.report(new Error('输入或会话已变化，请重新选择文字格式')); return;
    }
    try { this.service?.composer.quote(this.formatStart, this.formatEnd, expandable); this.formatError = ''; }
    catch (error) { this.formatError = (error as Error).message; }
  }
  private styleApplied(style: TextStyle): boolean {
    const selected = textRuns(this.compose.text, this.compose.entities || [], [this.formatStart, this.formatEnd])
      .filter(run => run.start >= this.formatStart && run.end <= this.formatEnd);
    return selected.length > 0 && selected.every(run => style === 'bold' ? run.bold : style === 'italic' ? run.italic : style === 'underline' ? run.underline : style === 'strike' ? run.strike : style === 'code' && (this.compose.entities || []).some(entity => (entity.type as TdObject)?.['@type'] === 'textEntityTypeCode' && Number(entity.offset) <= run.start && Number(entity.offset) + Number(entity.length) >= run.end));
  }
  private quoteApplied(expandable: boolean): boolean {
    return (this.compose.entities || []).some(entity => entity.offset === this.formatStart && entity.length === this.formatEnd - this.formatStart &&
      (entity.type as TdObject)?.['@type'] === (expandable ? 'textEntityTypeExpandableBlockQuote' : 'textEntityTypeBlockQuote'));
  }
  private blockApplied(): boolean {
    return (this.compose.entities || []).some(entity => entity.offset === this.formatStart && entity.length === this.formatEnd - this.formatStart &&
      ['textEntityTypePre', 'textEntityTypePreCode'].includes((entity.type as TdObject)?.['@type'])) && blockLanguage(this.compose.entities || [], this.formatStart, this.formatEnd) === this.formatLanguage;
  }
  @Builder private formatToolbar() {
    if (this.compose.text && this.compose.supported && !this.compose.conflict) {
      Row({ space: 6 }) {
        Button(this.formatOpen ? '收起格式' : '格式').id('composer-format-open').height(30).fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent)
          .enabled(!this.compose.sending).onClick(() => { if (this.formatOpen) this.formatOpen = false; else this.openFormat(); })
        Text(this.compose.entities?.length ? `已保留 ${this.compose.entities.length} 项文字格式` : '可选择部分文字或应用到全部输入').id('composer-format-summary').fontSize(10).fontColor('#78889C').layoutWeight(1)
      }.width('100%')
    }
    if (this.formatOpen) {
      Column({ space: 6 }) {
        Text(this.formatStart === 0 && this.formatEnd === this.compose.text.length ? '范围：全部输入文字' : `范围：所选 ${Array.from(this.compose.text.slice(this.formatStart, this.formatEnd)).length} 字`)
          .id('composer-format-range').fontSize(12).fontColor('#62758E').width('100%')
        if (this.formatError) { Text(this.formatError).id('composer-format-error').fontSize(12).fontColor('#B44739').width('100%') }
        Row({ space: 6 }) {
          Button('粗体').id('composer-format-bold').fontSize(12).height(32).borderRadius(12).layoutWeight(1)
            .fontColor(this.styleApplied('bold') ? Color.White : '#3677CC').backgroundColor(this.styleApplied('bold') ? '#4B7EE4' : '#EDF4FD').onClick(() => this.applyFormat('bold'))
          Button('斜体').id('composer-format-italic').fontSize(12).height(32).borderRadius(12).layoutWeight(1)
            .fontColor(this.styleApplied('italic') ? Color.White : '#3677CC').backgroundColor(this.styleApplied('italic') ? '#4B7EE4' : '#EDF4FD').onClick(() => this.applyFormat('italic'))
          Button('下划线').id('composer-format-underline').fontSize(12).height(32).borderRadius(12).layoutWeight(1)
            .fontColor(this.styleApplied('underline') ? Color.White : '#3677CC').backgroundColor(this.styleApplied('underline') ? '#4B7EE4' : '#EDF4FD').onClick(() => this.applyFormat('underline'))
          Button('删除线').id('composer-format-strike').fontSize(12).height(32).borderRadius(12).layoutWeight(1)
            .fontColor(this.styleApplied('strike') ? Color.White : '#3677CC').backgroundColor(this.styleApplied('strike') ? '#4B7EE4' : '#EDF4FD').onClick(() => this.applyFormat('strike'))
        }.width('100%').justifyContent(FlexAlign.SpaceBetween)
        Row({ space: 6 }) {
          Button('等宽代码').id('composer-format-code').fontSize(11).height(30).borderRadius(12).fontColor(this.styleApplied('code') ? Color.White : '#3677CC')
            .backgroundColor(this.styleApplied('code') ? '#4B7EE4' : '#EDF4FD').onClick(() => this.applyFormat('code'))
          Button('清除文字样式').id('composer-format-clear').fontSize(11).height(30).borderRadius(12).fontColor('#62758E').backgroundColor('#F0F3F8').onClick(() => this.applyFormat('clear'))
        }.width('100%').justifyContent(FlexAlign.SpaceBetween)
        Row({ space: 6 }) {
          TextInput({ text: this.formatLanguage, placeholder: '代码语言（可留空，如 ts）' }).id('composer-format-language').maxLength(32).height(32).fontSize(11).layoutWeight(1)
            .backgroundColor('#85FFFFFF').fontColor('#233650').borderRadius(12).onChange((value: string) => this.formatLanguage = value)
          Button('代码块').id('composer-format-block').fontSize(11).height(32).borderRadius(12)
            .fontColor(this.blockApplied() ? Color.White : '#3677CC').backgroundColor(this.blockApplied() ? '#4B7EE4' : '#EDF4FD').onClick(() => { this.composerController.stopEditing(); this.applyBlockCode(); })
        }.width('100%')
        Row({ space: 6 }) {
          Button('引用文字').id('composer-format-quote').fontSize(11).height(30).borderRadius(12).fontColor(this.quoteApplied(false) ? Color.White : '#3677CC')
            .backgroundColor(this.quoteApplied(false) ? '#4B7EE4' : '#EDF4FD').enabled(this.selectedKind !== 'secret').onClick(() => { this.composerController.stopEditing(); this.applyQuote(); })
          Button('可折叠引用').id('composer-format-expandable-quote').fontSize(11).height(30).borderRadius(12).fontColor(this.quoteApplied(true) ? Color.White : '#3677CC')
            .backgroundColor(this.quoteApplied(true) ? '#4B7EE4' : '#EDF4FD').enabled(this.selectedKind !== 'secret').onClick(() => { this.composerController.stopEditing(); this.applyQuote(true); })
        }.width('100%').justifyContent(FlexAlign.SpaceBetween)
        Text('再次点击已应用的格式可移除；预览可上下滑动').id('composer-format-hint').fontSize(10).fontColor('#78889C').width('100%')
        Scroll() {
          MessageText({ text: this.compose.text, entities: this.compose.entities || [], textId: 'composer-format-preview', maxWidth: this.messageWidth(), pointSize: 14 })
        }.id('composer-format-preview-scroll').constraintSize({ maxHeight: 160 }).width('100%').align(Alignment.TopStart).scrollBar(BarState.Auto)
      }.width('100%').alignItems(HorizontalAlign.Start).padding(10).attributeModifier(this.composerGlass).enabled(!this.compose.sending)
    }
  }
  private async prepareSelection(): Promise<void> {
    const service = this.service; if (!service || this.selectionBusy || !this.selectionIds.length) return;
    this.composerController.stopEditing(); const epoch = ++this.actionEpoch;
    this.actionMode = 'bulk'; this.actionBusy = true; this.actionError = '';
    this.selectionPlan = { id: 0, chatId: this.selectedId, ids: [], count: 0, preview: '', canCopy: false, canForward: false, canDeleteSelf: false, canDeleteAll: false };
    try {
      const plan = await service.selection.prepare();
      if (service === this.service && epoch === this.actionEpoch) this.selectionPlan = plan;
    } catch (error) { if (service === this.service && epoch === this.actionEpoch) this.actionError = (error as Error).message; }
    finally { if (epoch === this.actionEpoch) this.actionBusy = false; }
  }
  private async runBulk(operation: string): Promise<void> {
    const service = this.service; if (!service || this.actionBusy || !this.selectionPlan.id) return;
    const epoch = this.actionEpoch, plan = this.selectionPlan;
    this.actionBusy = true; this.actionError = '';
    try {
      let notice = '';
      if (operation === 'copy') {
        const text = await service.selection.copy(plan.id);
        if (service !== this.service || epoch !== this.actionEpoch) return;
        await pasteboard.getSystemPasteboard().setData(pasteboard.createData(pasteboard.MIMETYPE_TEXT_PLAIN, text));
        notice = `已复制 ${plan.count} 条消息的文字/说明`;
      } else if (operation === 'delete') {
        await service.selection.remove(plan.id, this.deleteAll); notice = `已提交 ${plan.count} 条消息的删除请求，以聊天更新为准`;
      } else if (operation === 'forward') {
        const result = await service.selection.forward(plan.id, this.forwardChatId, { hideAuthor: this.forwardCopy, removeCaption: this.forwardRemoveCaption });
        notice = `转发：已提交 ${result.accepted} 条，未成功 ${result.failed} 条，结果未确认 ${result.uncertain} 条；请到目标会话检查发送状态`;
      }
      if (service === this.service && epoch === this.actionEpoch) {
        this.actionBusy = false; this.closeActions();
        if (operation === 'copy' || !service.selection.snapshot().ids.length) service.selection.clear();
        this.noticeText = notice; this.refresh();
      }
    } catch (error) {
      if (service === this.service && epoch === this.actionEpoch) {
        this.actionError = `${(error as Error).message}${operation === 'forward' ? '；请先检查目标会话，重试可能重复发送。' : ''}`;
        this.selectionPlan.id = 0; this.actionMode = 'bulk';
      }
    } finally { if (epoch === this.actionEpoch) this.actionBusy = false; }
  }
  private beginEdit(): void {
    this.service?.composer.edit(this.actionTarget.message, this.actionTarget.captionSource);
    this.closeActions();
  }
  private async runAction(operation: string): Promise<void> {
    const service = this.service;
    if (!service || this.actionBusy) return;
    const epoch = this.actionEpoch;
    const target = this.actionTarget.message;
    this.actionBusy = true; this.actionError = '';
    try {
      if (operation === 'delete') await service.actions.remove(target.chatId, target.id, this.deleteAll);
      else if (operation === 'forward') await service.actions.forward(target.chatId, target.id, this.forwardChatId, { hideAuthor: this.forwardCopy, removeCaption: this.forwardRemoveCaption });
      else if (operation === 'retry') await service.sender.retry(target.chatId, target.id);
      else if (operation === 'pin') await service.messagePins.set(target.chatId, target.id, true, this.pinNotify, this.pinOnlySelf);
      else if (operation === 'unpin') await service.messagePins.set(target.chatId, target.id, false);
      else if (operation === 'copy') {
        const latest = await service.actions.inspect(target.chatId, target.id);
        if (!latest.canCopy) throw new Error('此消息不允许复制');
        await pasteboard.getSystemPasteboard().setData(pasteboard.createData(pasteboard.MIMETYPE_TEXT_PLAIN, latest.message.text));
      }
      if (epoch === this.actionEpoch && service === this.service) {
        this.noticeText = operation === 'delete' ? '消息已删除' : operation === 'forward' ? '转发已提交，可到目标聊天查看发送状态' :
          operation === 'retry' ? '重试已提交，可在气泡查看发送状态' : operation === 'pin' || operation === 'unpin' ? '置顶请求已提交，以 Telegram 更新为准' : '文字已复制';
        this.closeActions(); this.refresh();
      }
    } catch (error) { if (epoch === this.actionEpoch) this.actionError = (error as Error).message; }
    finally { if (epoch === this.actionEpoch) this.actionBusy = false; }
  }
  private jumpReply(message: MessageSummary): void {
    if (message.replyToChatId !== this.selectedId) { this.noticeText = '跨聊天原消息定位将在后续版本接入'; return; }
    let index = this.rowIndex(message.replyToMessageId || 0);
    if (index < 0) { this.noticeText = '原消息不在当前已加载窗口，请加载更早消息'; return; }
    this.focusedMessageId = message.replyToMessageId || 0; this.atBottom = false; this.stickToBottom = false; this.refresh(); index = this.rowIndex(this.focusedMessageId);
    this.atBottom = false; this.stickToBottom = false; this.messageScroller.scrollToIndex(index, true, ScrollAlign.CENTER);
  }
  private async jumpPinned(): Promise<void> {
    const message = this.pinState.latest, service = this.service; if (!message || !service) return;
    const chat = service.store.getChat(message.chatId); if (!chat) return;
    try { await this.selectChat(chat, message.id); } catch (error) { if (service === this.service) this.report(error as Error); }
  }
  private serviceText(message: MessageSummary): string {
    const actor = message.senderName && !['未知成员', '匿名发送者'].includes(message.senderName) ? message.senderName : '';
    return message.service ? serviceMessageLabel(message.service, actor) : message.text;
  }
  private async openServiceReference(message: MessageSummary): Promise<void> {
    const service = this.service, navigation = this.chatGeneration, generation = this.pageGeneration;
    if (!service || this.serviceOpening || this.selectionChatId || message.chatId !== this.selectedId) return;
    const key = `${message.chatId}:${message.id}`; this.serviceOpening = key;
    try {
      const target = await service.serviceMessages.resolve(message);
      if (this.active && service === this.service && navigation === this.chatGeneration && generation === this.pageGeneration && !this.selectionChatId) await this.selectChat(target.chat, target.messageId);
    } catch (error) {
      if (this.active && service === this.service && navigation === this.chatGeneration && generation === this.pageGeneration) this.noticeText = (error as Error).message;
    } finally { if (this.serviceOpening === key) this.serviceOpening = ''; }
  }
  private openReactions(message: MessageSummary, members: boolean = false, emoji: string = ''): void {
    this.closeActions(); this.composerController.stopEditing(); this.reactionWasAtBottom = this.atBottom;
    this.reactionChatId = message.chatId; this.reactionMessageId = message.id; this.reactionOpen = true;
    this.reactionStartMembers = members; this.reactionFilterEmoji = emoji;
  }
  private closeReactions(): void {
    this.reactionOpen = false; this.reactionOpening = false;
    const generation = this.pageGeneration, navigation = this.chatGeneration, chatId = this.reactionChatId;
    if (this.reactionWasAtBottom) setTimeout(() => { if (generation === this.pageGeneration && navigation === this.chatGeneration && this.selectedId === chatId && !this.reactionOpen) this.messageScroller.scrollEdge(Edge.Bottom); }, 50);
  }
  private async changeReaction(chatId: number, messageId: number, emoji: string, chosen: boolean): Promise<void> {
    const service = this.service, generation = this.pageGeneration, navigation = this.chatGeneration, key = `${chatId}:${messageId}:${emoji}`;
    if (!service) throw new Error('连接已关闭');
    if (this.reactionBusyKeys.includes(key)) throw new Error('此回应正在同步');
    const atBottom = this.atBottom; this.reactionBusyKeys = this.reactionBusyKeys.concat([key]);
    try {
      await service.reactions.set(chatId, messageId, emoji, chosen);
      if (service === this.service && generation === this.pageGeneration && navigation === this.chatGeneration && atBottom && !this.reactionOpen) {
        setTimeout(() => { if (service === this.service && navigation === this.chatGeneration) this.messageScroller.scrollEdge(Edge.Bottom); }, 50);
      }
    } finally { if (service === this.service && generation === this.pageGeneration) this.reactionBusyKeys = this.reactionBusyKeys.filter(value => value !== key); }
  }
  private async toggleReaction(message: MessageSummary, reaction: ReactionSummary): Promise<void> {
    try { await this.changeReaction(message.chatId, message.id, reaction.label, !reaction.chosen); }
    catch (error) { if (this.selectedId === message.chatId) this.report(error as Error); }
  }

  @Builder private actionsSheet() {
    Column() {
      Blank().layoutWeight(1).width('100%').backgroundColor('#500E2039').onClick(() => this.closeActions())
      Column({ space: 10 }) {
        Row() {
          Text(this.actionMode === 'read-date' ? '已读时间' : this.actionMode === 'links' ? '消息中的链接' : this.actionMode === 'link-confirm' ? '确认打开链接' : this.actionMode === 'bulk-delete' ? '确认批量删除' : this.actionMode === 'bulk-forward' ? '批量转发到' : this.actionMode === 'bulk' ? '所选消息操作' : this.actionMode === 'delete' ? '确认删除' : this.actionMode === 'forward' ? '转发到' : '消息操作')
            .fontSize(19).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
          Button('关闭').id('message-actions-close').enabled(!this.actionBusy || !this.actionMode.startsWith('bulk')).backgroundColor(Color.Transparent).fontColor('#187CFF').onClick(() => this.closeActions())
        }.width('100%')
        Text(this.actionMode.startsWith('bulk') ? `所选 ${this.selectionPlan.count || this.selectionIds.length} 条 · ${this.selectionPlan.preview}` :
          this.actionMode === 'links' || this.actionMode === 'link-confirm' ? '请核对实际目标地址，链接文字可能与目标不同。' : this.actionTarget.message.text)
          .id('message-action-preview').fontSize(13).fontColor('#718298').maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis }).width('100%')
        if (this.demo) { Text('离线演示 · 操作仅修改模拟消息').fontSize(11).fontColor('#B87923') }
        if (this.actionBusy) { LoadingProgress().width(24).height(24) }
        if (this.actionError) { Text(this.actionError).id('message-action-error').fontColor('#B44739').fontSize(13).width('100%') }
        if (this.actionMode === 'read-date') {
          if (this.readDateText) { Text(this.readDateText).id('message-read-date-result').fontSize(16).fontColor('#233650').width('100%') }
          Text(this.demo ? '离线演示 · 已读时间为合成数据' : '仅查询这条消息；隐私限制不会显示为未读。').id('message-read-date-scope').fontSize(12).fontColor('#718298').width('100%')
          Button('刷新已读时间').id('message-read-date-refresh').width('100%').enabled(!this.actionBusy).onClick(() => this.showReadDate())
          Button('返回消息操作').id('message-read-date-back').width('100%').enabled(!this.actionBusy).onClick(() => { this.readDateText = ''; this.actionError = ''; this.actionMode = 'menu'; })
        }
        if (this.actionMode === 'menu') {
          if (this.actionTarget.canGetMessageThread) { Button('查看评论').id('message-comments-open').width('100%').enabled(!this.actionBusy).onClick(() => { const message = this.actionTarget.message; this.composerController.stopEditing(); this.formatOpen = false; this.closeActions(); this.commentsChannel = message.chatId; this.commentsPost = message.id; }) }
          if (this.actionTarget.canViewEphemeralMedia) { Button('一次性媒体查看…').id('message-ephemeral-photo-open').width('100%').enabled(!this.actionBusy).onClick(() => { const message = this.actionTarget.message; this.composerController.stopEditing(); this.closeActions(); this.ephemeralChat = message.chatId; this.ephemeralMessage = message.id; }) }
          if (this.actionTarget.canViewBotButtons) { Button('机器人按钮…').id('message-bot-buttons').width('100%').enabled(!this.actionBusy).onClick(() => { const message = this.actionTarget.message; this.closeActions(); this.composerController.stopEditing(); this.botChat = message.chatId; this.botKeyboard = false; this.botMessage = message.id; }) }
          if (this.actionTarget.canGetReadDate) { Button('查看已读时间').id('message-read-date-open').width('100%').enabled(!this.actionBusy).onClick(() => this.showReadDate()) }
          if (this.actionTarget.message.state === 'sent') { Button('选择多条').id('message-select-start').width('100%').enabled(!this.actionBusy).onClick(() => this.beginSelection()) }
          if (this.actionTarget.canReply && this.canSend && this.compose.supported) { Button('回复').width('100%').enabled(!this.actionBusy).onClick(() => this.beginReply()) }
          if (this.actionTarget.canClosePoll && this.selectedKind !== 'secret') { Button('结束投票…').id('message-poll-close-open').width('100%').enabled(!this.actionBusy).onClick(() => { const message = this.actionTarget.message; this.composerController.stopEditing(); this.formatOpen = false; this.closeActions(); this.pollCloseChat = message.chatId; this.pollCloseMessage = message.id; }) }
          if (this.actionTarget.canEdit) { Button('编辑文字').width('100%').enabled(!this.actionBusy).onClick(() => this.beginEdit()) }
          if (this.actionTarget.captionSource) { Button('编辑媒体说明').id('message-edit-caption').width('100%').enabled(!this.actionBusy).onClick(() => this.beginEdit()) }
          if (this.actionTarget.canCopy) { Button('复制文字').width('100%').enabled(!this.actionBusy).onClick(() => this.runAction('copy')) }
          if (this.actionTarget.message.state === 'sent' && this.selectedKind !== 'secret') { Button('表情回应').id('message-reactions-open').width('100%').onClick(() => this.openReactions(this.actionTarget.message)) }
          if (this.actionTarget.canPin) {
            Button(this.actionTarget.message.isPinned ? '取消置顶消息' : '置顶消息…').id('message-pin-action').width('100%').enabled(!this.actionBusy).onClick(() => {
              if (this.actionTarget.message.isPinned) this.runAction('unpin');
              else { this.pinNotify = false; this.pinOnlySelf = this.selectedKind === 'private'; this.actionMode = 'pin'; }
            })
          }
          if (this.actionTarget.message.sendError) { Text(this.actionTarget.message.sendError).fontColor('#B44739').fontSize(12) }
          if (this.actionTarget.canRetry) { Button('重试发送').width('100%').enabled(!this.actionBusy).onClick(() => this.runAction('retry')) }
          if (this.actionTarget.canForward || this.actionTarget.canForwardCopy) {
            Button('转发').width('100%').enabled(!this.actionBusy).onClick(() => {
              this.forwardChats = this.service?.store.listChats() || []; this.forwardQuery = ''; this.forwardChatId = 0; this.forwardCopy = !this.actionTarget.canForward; this.forwardRemoveCaption = false; this.actionMode = 'forward';
            })
          }
          if (this.actionTarget.canDeleteSelf || this.actionTarget.canDeleteAll) {
            Button('删除…').width('100%').fontColor('#B44739').enabled(!this.actionBusy).onClick(() => {
              this.deleteAll = !this.actionTarget.canDeleteSelf || this.selectedKind === 'supergroup' || this.selectedKind === 'channel';
              this.actionMode = 'delete';
            })
          }
        } else if (this.actionMode === 'links') {
          Scroll() {
            Column({ space: 8 }) {
              ForEach(this.messageLinkChoices, (link: MessageLink, index: number) => {
                Button() {
                  Column({ space: 4 }) {
                    Text(messageLinkLabel(link)).fontSize(14).fontColor('#233650').maxLines(2)
                    Text(`${link.host} · ${link.kind === 'telegram' ? '应用内预览' : link.kind === 'web' ? '交给系统打开' : '暂未支持'}`).fontSize(11).fontColor('#62758E')
                  }.width('100%').alignItems(HorizontalAlign.Start).padding(10)
                }.id(`message-link-option-${index}`).width('100%').backgroundColor('#D8E8F5FF').enabled(!this.actionBusy && link.kind !== 'unsupported')
                  .onClick(() => this.inspectMessageLink(link))
              }, (link: MessageLink, index: number) => `${index}:${link.kind}:${link.host}`)
            }.width('100%')
          }.height(200).width('100%')
        } else if (this.actionMode === 'link-confirm') {
          Text(`目标：${this.selectedMessageLink.host}`).id('message-link-host').fontSize(16).fontColor('#187CFF').width('100%').wordBreak(WordBreak.BREAK_WORD)
          Text(messageLinkDisplay(this.selectedMessageLink)).id('message-link-target').fontSize(13).fontColor('#233650').maxLines(6).textOverflow({ overflow: TextOverflow.Ellipsis }).width('100%').wordBreak(WordBreak.BREAK_WORD)
          Text(this.selectedMessageLink.kind === 'telegram' ? '继续后在应用内预览，再决定后续操作。' : '继续后交给系统中的应用打开此地址。').fontSize(12).fontColor('#62758E').width('100%')
          Button(this.selectedMessageLink.kind === 'telegram' ? '继续预览' : '交给系统打开').id('message-link-confirm').width('100%').enabled(!this.actionBusy).onClick(() => this.openConfirmedMessageLink())
          Button('返回链接列表').id('message-links-back').width('100%').enabled(!this.actionBusy).onClick(() => this.actionMode = 'links')
        } else if (this.actionMode === 'bulk') {
          Text('按消息顺序操作；仅显示所有所选消息共同允许的操作。复制只包含文字或媒体说明。').fontSize(12).fontColor('#62758E').width('100%')
          if (this.selectionPlan.id) {
            Button('复制所选文字/说明').id('selection-copy').width('100%').enabled(!this.actionBusy && this.selectionPlan.canCopy).onClick(() => this.runBulk('copy'))
            Button('转发所选…').id('selection-forward').width('100%').enabled(!this.actionBusy && (this.selectionPlan.canForward || this.selectionPlan.canForwardCopy === true)).onClick(() => {
              this.forwardChats = this.service?.store.listChats() || []; this.forwardQuery = ''; this.forwardChatId = 0; this.forwardCopy = !this.selectionPlan.canForward; this.forwardRemoveCaption = false; this.actionMode = 'bulk-forward';
            })
            Button('删除所选…').id('selection-delete').width('100%').fontColor('#B44739')
              .enabled(!this.actionBusy && (this.selectionPlan.canDeleteSelf || this.selectionPlan.canDeleteAll)).onClick(() => {
                this.deleteAll = !this.selectionPlan.canDeleteSelf; this.actionMode = 'bulk-delete';
              })
          }
          Button('重新检查所选权限').id('selection-recheck').width('100%').enabled(!this.actionBusy && !!this.selectionIds.length).onClick(() => this.prepareSelection())
        } else if (this.actionMode === 'bulk-delete') {
          Text(this.deleteAll ? `将为所有成员删除所选 ${this.selectionPlan.count} 条消息。` : `仅从你的聊天记录删除所选 ${this.selectionPlan.count} 条消息。`)
            .id('selection-delete-scope').fontSize(14).fontColor('#233650').width('100%')
          if (this.selectionPlan.canDeleteSelf) { Button('仅为自己删除').id('selection-delete-self').width('100%').enabled(!this.actionBusy).onClick(() => this.deleteAll = false) }
          if (this.selectionPlan.canDeleteAll) { Button('为所有成员删除').id('selection-delete-all').width('100%').enabled(!this.actionBusy).onClick(() => this.deleteAll = true) }
          Button('确认批量删除').id('selection-delete-confirm').width('100%').backgroundColor('#B44739').enabled(!this.actionBusy).onClick(() => this.runBulk('delete'))
        } else if (this.actionMode === 'pin') {
          Text(this.pinOnlySelf ? '仅为自己置顶此消息。' : '此消息将进入聊天的置顶列表。').fontSize(14).fontColor('#233650')
          if (this.selectedKind === 'private') {
            Button(this.pinOnlySelf ? '范围：仅自己' : '范围：双方').id('message-pin-scope').width('100%').enabled(!this.actionBusy)
              .onClick(() => { this.pinOnlySelf = !this.pinOnlySelf; this.pinNotify = false; })
          }
          if (this.selectedKind === 'group' || this.selectedKind === 'supergroup') {
            Button(this.pinNotify ? '通知成员：开' : '通知成员：关').id('message-pin-notify').width('100%').enabled(!this.actionBusy).onClick(() => this.pinNotify = !this.pinNotify)
          }
          Button('确认置顶消息').id('message-pin-confirm').width('100%').enabled(!this.actionBusy).onClick(() => this.runAction('pin'))
        } else if (this.actionMode === 'delete') {
          Text(this.deleteAll ? '将为所有成员删除此消息。' : '仅从你的聊天记录删除此消息。').fontSize(14).fontColor('#233650')
          if (this.actionTarget.canDeleteSelf && this.selectedKind !== 'supergroup' && this.selectedKind !== 'channel') {
            Button(this.deleteAll ? '切换为仅为自己删除' : '已选择：仅为自己删除').width('100%').enabled(!this.actionBusy).onClick(() => this.deleteAll = false)
          }
          if (this.actionTarget.canDeleteAll) {
            Button(this.deleteAll ? '已选择：为所有成员删除' : '切换为所有成员删除').width('100%').enabled(!this.actionBusy).onClick(() => this.deleteAll = true)
          }
          Button('确认删除消息').width('100%').backgroundColor('#B44739').enabled(!this.actionBusy).onClick(() => this.runAction('delete'))
        } else if (this.actionMode === 'forward' || this.actionMode === 'bulk-forward') {
          Row({ space: 8 }) {
            Button('保留作者').id('forward-keep-author').layoutWeight(1).fontSize(13).fontColor(this.forwardCopy ? '#718298' : '#187CFF').backgroundColor(this.forwardCopy ? '#80FFFFFF' : '#E0EDFE')
              .enabled(!this.actionBusy && (this.actionMode === 'bulk-forward' ? this.selectionPlan.canForward : this.actionTarget.canForward)).onClick(() => { this.forwardCopy = false; this.forwardRemoveCaption = false; })
            Button('隐藏作者').id('forward-hide-author').layoutWeight(1).fontSize(13).fontColor(this.forwardCopy ? '#187CFF' : '#718298').backgroundColor(this.forwardCopy ? '#E0EDFE' : '#80FFFFFF')
              .enabled(!this.actionBusy && (this.actionMode === 'bulk-forward' ? this.selectionPlan.canForwardCopy === true : this.actionTarget.canForwardCopy === true)).onClick(() => { this.forwardCopy = true; })
          }.width('100%')
          Row({ space: 10 }) {
            Text('移除媒体说明').fontSize(13).fontColor('#62758E').layoutWeight(1)
            Toggle({ type: ToggleType.Switch, isOn: this.forwardRemoveCaption }).id('forward-remove-caption').enabled(!this.actionBusy && this.forwardCopy).onChange((value: boolean) => { this.forwardRemoveCaption = this.forwardCopy && value; })
          }.width('100%')
          Text(this.forwardCopy ? this.forwardRemoveCaption ? '发送内容副本，隐藏作者并移除媒体说明；文字消息保留正文。' : '发送内容副本，不显示原作者；保留文字和媒体说明。' : '保留原作者和媒体说明；隐藏作者后可移除媒体说明。').id('forward-options-summary').fontSize(12).fontColor('#62758E').width('100%')
          TextInput({ text: this.forwardQuery, placeholder: '搜索已加载的目标会话' }).onChange(value => this.forwardQuery = value)
          Scroll() {
            Column({ space: 6 }) {
              ForEach(this.forwardChats.filter(chat => !this.forwardQuery || chat.title.toLowerCase().includes(this.forwardQuery.toLowerCase())), (chat: ChatSummary) => {
                Button(`${this.forwardChatId === chat.id ? '✓ ' : ''}${chat.title}`).width('100%').fontColor('#233650')
                  .id(`forward-target-${chat.id}`)
                  .backgroundColor(this.forwardChatId === chat.id ? '#CCE0EDFE' : '#80FFFFFF').enabled(!this.actionBusy)
                  .onClick(() => { this.forwardChatId = chat.id; this.forwardTitle = chat.title; })
              }, (chat: ChatSummary) => `${chat.id}`)
            }.width('100%')
          }.height(180).width('100%')
          Button('加载更多目标会话').width('100%').enabled(!this.chatsLoading && !this.chatsExhausted && !this.actionBusy).onClick(async () => {
            await this.moreChats(false); if (this.actionMode === 'forward' || this.actionMode === 'bulk-forward') this.forwardChats = this.service?.store.listChats() || [];
          })
          if (this.forwardChatId) { Text(`目标：${this.forwardTitle}`).fontSize(12).fontColor('#187CFF') }
          Button('确认转发').id('message-forward-confirm').width('100%').enabled(!this.actionBusy && !!this.forwardChatId)
            .onClick(() => { this.composerController.stopEditing(); if (this.actionMode === 'bulk-forward') this.runBulk('forward'); else this.runAction('forward'); })
        }
      }.padding(20).width('100%').constraintSize({ maxWidth: 540 }).backgroundColor('#F4F8FE').borderRadius({ topLeft: 28, topRight: 28 })
    }.width('100%').height('100%').alignItems(HorizontalAlign.Center)
      .padding({ bottom: this.safeBottom, top: this.safeTop, left: this.safeLeft, right: this.safeRight })
  }

  private closeSocial(restore: boolean = true): void {
    this.socialMode = '';
    if (!restore || !this.selectedId) return;
    const generation = this.pageGeneration;
    const navigation = this.chatGeneration;
    const chatId = this.selectedId;
    const offset = this.socialScrollY;
    setTimeout(() => {
      if (!this.socialMode && !this.viewing && generation === this.pageGeneration && navigation === this.chatGeneration && this.selectedId === chatId) {
        this.messageScroller.scrollTo({ xOffset: 0, yOffset: offset });
      }
    }, 50);
  }

  private incomingReady(): boolean {
    return this.connected && (this.incomingState.nextKind === 'proxy' || this.authState === 'authorizationStateReady');
  }
  private incomingCanOpen(): boolean {
    return this.incomingReady() && !this.botChat && !this.albumChat && !this.ephemeralMessage && !this.secretInfoChat && !this.profilesOpen && !this.profileState.busy && !this.busy && !this.attachmentBusy && !this.compose.sending &&
      !this.compose.editingId && !this.compose.attachment && !this.compose.replyId && !this.formatOpen && !this.selectionIds.length &&
      !this.selectionBusy && !this.actionBusy && !this.searchOpening && !this.latestBusy && !this.scheduledChat && !this.foldersOpen &&
      !this.incomingKind && !this.settingsOpen && !this.notificationInboxOpen && !this.notificationPreferencesChat && !this.socialMode && !this.viewing && !this.actionMode && !this.searchOpen && !this.musicOpen && !this.libraryOpen && !this.pinnedListOpen && !this.reactionOpen && !this.topicsOpen && !this.commentsPost && !this.pollVoteMessage && !this.pollCloseMessage && !this.pollCreateChat && !this.pollVotersMessage && !this.voiceRecordChat;
  }
  private tryNotificationIncoming(): void {
    if (this.active && AppSession.visible && !this.incomingState.active && this.incomingState.nextKind === 'notification' && this.incomingCanOpen()) this.openIncoming();
  }
  private openIncoming(): void {
    if (!this.incomingCanOpen()) return;
    const link = AppSession.incoming.take(this.connected, this.authState === 'authorizationStateReady');
    if (!link) return;
    this.composerController.stopEditing();
    this.incomingId = link.id; this.incomingUri = link.uri; this.incomingKind = link.kind;
    if (link.kind === 'notification') {
      this.incomingBusy = true;
      this.openNotificationIntent(link.id, link.uri).catch(() => {
        if (this.incomingId === link.id) { this.errorText = '这条提醒已变化，请在应用内查看当前会话。'; this.closeIncoming(); }
      });
    }
  }
  private async openNotificationIntent(id: number, uri: string): Promise<void> {
    const service = this.service; const clicks = AppSession.clicks; const generation = this.pageGeneration;
    const current = (): boolean => this.active && AppSession.visible && service !== undefined && service === this.service &&
      service === AppSession.current && clicks === AppSession.clicks && generation === this.pageGeneration &&
      service.auth.state === 'authorizationStateReady' && this.incomingId === id && this.incomingKind === 'notification';
    try {
      if (!service || !clicks || !current()) throw new Error();
      const plan = await clicks.resolve(uri);
      if (!plan || !current() || !clicks.valid(plan)) throw new Error();
      await service.searchChat(plan.chatId);
      if (!current() || !clicks.valid(plan)) throw new Error();
      const chat = service.store.getChat(plan.chatId);
      if (!chat) throw new Error();
      const target = clicks.consume(plan);
      if (!target) throw new Error();
      // Finish without opening a second pending item until selection has taken ownership.
      this.incomingKind = ''; this.incomingUri = ''; this.incomingId = 0; this.incomingBusy = false;
      try { await this.selectChat(chat, target.messageId); }
      finally { AppSession.incoming.finish(id); }
    } catch (_) {
      if (this.incomingId === id) { this.errorText = '这条提醒已变化，请在应用内查看当前会话。'; this.closeIncoming(); }
    }
  }
  private discardIncoming(): void {
    const item = AppSession.incoming.discardNext();
    if (item?.kind === 'notification') AppSession.clicks?.discard(item.uri);
  }
  private closeIncoming(): void {
    const id = this.incomingId; const uri = this.incomingUri; const kind = this.incomingKind;
    this.incomingKind = ''; this.incomingUri = ''; this.incomingId = 0; this.incomingBusy = false;
    if (kind === 'notification') AppSession.clicks?.discard(uri);
    AppSession.incoming.finish(id);
  }
  @Builder private incomingBanner() {
    if (this.incomingState.count || this.incomingState.notice) {
      Column({ space: 4 }) {
        if (this.incomingState.notice) {
          Row() {
            Text(this.incomingState.notice).id('incoming-notice').fontSize(12).fontColor('#9F3E32').layoutWeight(1)
            Button('关闭提示').id('incoming-dismiss-notice').fontSize(12).onClick(() => AppSession.incoming.dismissNotice())
          }.width('100%')
        }
        if (this.incomingState.count) {
          Row({ space: 8 }) {
            Column({ space: 2 }) {
              Text(this.incomingState.nextKind === 'notification' ? '有消息提醒待查看' : `收到 ${this.incomingState.count} 个外部链接`).id('incoming-count').fontSize(14).fontColor('#233650')
              Text(!this.connected ? '启动连接后查看；暂存在内存，退出应用即清除' :
                !this.incomingReady() ? '登录后可查看用户资料或群邀请' :
                  !this.incomingCanOpen() ? '完成当前页面后可查看' : this.incomingState.nextKind === 'notification' ? '核对当前账号和来源后打开' : '先预览，再由你决定下一步')
                .id('incoming-hint').fontSize(11).fontColor('#718298')
            }.alignItems(HorizontalAlign.Start).layoutWeight(1)
            Button(this.incomingState.nextKind === 'notification' ? '查看提醒' : '查看链接').id('incoming-open').fontSize(12).enabled(this.incomingCanOpen()).onClick(() => this.openIncoming())
            Button('忽略').id('incoming-discard').fontSize(12).backgroundColor(Color.Transparent).fontColor('#718298')
              .onClick(() => this.discardIncoming())
          }.width('100%')
        }
      }.padding(12).width('100%').attributeModifier(this.headerGlass)
    }
  }

  private async checkNativeLibrary(): Promise<void> {
    if (this.busy || this.connected) return;
    this.busy = true; this.nativeProbeError = ''; this.nativeProbe = { version: '', commit: '', state: '', closed: false };
    const generation = this.pageGeneration;
    try {
      await AppSession.stop();
      if (!this.active || generation !== this.pageGeneration) return;
      if (!NativeTransport.isAvailable()) throw new Error('此安装包没有可加载的 TDLib，请使用含 TDLib 的对应架构安装包');
      const result = await this.diagnostics.run();
      if (this.active && generation === this.pageGeneration) this.nativeProbe = result;
    } catch (error) {
      if (this.active && generation === this.pageGeneration) this.nativeProbeError = (error as Error).message;
    } finally { if (this.active && generation === this.pageGeneration) this.busy = false; }
  }

  private checkLoginPreparation(): void {
    if (this.busy || this.connected) return;
    this.loginPreparation = inspectLoginPreparation(this.apiId, this.apiHash, NativeTransport.isAvailable());
  }

  @Builder private welcome() {
    Scroll() {
      Column({ space: 16 }) {
        Text('H').fontSize(52).fontWeight(FontWeight.Bold).fontColor(Color.White)
          .width(88).height(88).textAlign(TextAlign.Center).borderRadius(28)
          .linearGradient({ angle: 135, colors: [['#4979DB', 0], ['#7BBECB', 1]] })
          .border({ width: 1, color: '#80FFFFFF' }).shadow({ radius: 24, color: '#304C83BC', offsetY: 10 })
        Text('Harmogram').fontSize(34).fontWeight(FontWeight.Bold).fontColor('#20314A')
        Text('让每一段对话，轻盈流动。').fontSize(16).fontColor('#667990')
        Column({ space: 14 }) {
          Text('从一次对话开始').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#273A55').alignSelf(ItemAlign.Start)
          Text('当前为早期开发版本。离线演示可体验聊天、图片浏览与视频播放。')
            .fontSize(14).fontColor('#5F7188').width('100%')
          Button(this.busy ? '准备中…' : '体验离线演示').id('start-offline-demo').width('100%').height(48)
            .backgroundColor('#4B7EE4').shadow({ radius: 12, color: '#264B7EE4', offsetY: 5 })
            .enabled(!this.busy).onClick(() => this.connect(true))
          Divider().color('#E8EEF5')
          Text('连接我的 Telegram').fontSize(17).fontWeight(FontWeight.Medium).alignSelf(ItemAlign.Start)
          Text(`当前配置：${this.profileLabel()}`).fontSize(14).fontColor('#62758E').width('100%')
          Text('连接时会将 API 配置保存到当前账号的系统安全存储；离线演示不保存。').fontSize(12).fontColor('#8996A7').width('100%')
          Button('管理或切换账号配置').id('welcome-accounts').width('100%').enabled(!this.busy).onClick(() => { this.profilesOpen = true; })
          Button('读取已保存的 API 配置').id('account-read-api').width('100%').enabled(!this.busy && this.profileState.loaded && !this.profileState.busy)
            .onClick(() => { this.apiReadFor = ''; this.readAccountCredentials(); })
          TextInput({ placeholder: 'API ID', text: this.apiId }).id('login-api-id').type(InputType.Number).height(48).backgroundColor('#70E9F0FA')
            .onChange((value: string) => { this.apiId = value; this.loginPreparation = emptyLoginPreparation(); })
          TextInput({ placeholder: 'API Hash', text: this.apiHash }).id('login-api-hash').type(InputType.Password).height(48).backgroundColor('#70E9F0FA')
            .onChange((value: string) => { this.apiHash = value; this.loginPreparation = emptyLoginPreparation(); })
          Text('开发测试需在 my.telegram.org 申请应用凭据，并接入鸿蒙版 TDLib。数据库密钥由系统安全保存。')
            .fontSize(12).fontColor('#78889C').width('100%')
          Button('检查登录准备').id('login-preflight-run').width('100%').fontColor('#187CFF').backgroundColor('#EAF2FF')
            .enabled(!this.busy).onClick(() => this.checkLoginPreparation())
          if (this.loginPreparation.checked) {
            Column({ space: 8 }) {
              Text(this.loginPreparation.apiIdIssue || 'API ID 格式正确').id('login-preflight-api-id').fontSize(13)
                .fontColor(this.loginPreparation.apiIdIssue ? '#A63B2E' : '#187CFF').width('100%')
              Text(this.loginPreparation.apiHashIssue || 'API Hash 格式正确').id('login-preflight-api-hash').fontSize(13)
                .fontColor(this.loginPreparation.apiHashIssue ? '#A63B2E' : '#187CFF').width('100%')
              Text(this.loginPreparation.libraryAvailable ? '已检测到 TDLib，可单独检查本地回调与关闭' : '此包未包含 TDLib；仍可体验离线演示')
                .id('login-preflight-library').fontSize(13).fontColor('#5F7188').width('100%')
              Text('只检查本地格式与库是否存在，不保存凭据或发起登录。凭据有效性、网络与账号仍待验证。')
                .id('login-preflight-scope').fontSize(12).fontColor('#78889C').width('100%')
            }.padding(14).width('100%').backgroundColor('#70E9F0FA').borderRadius(16)
          }
          Button('连接 Telegram').id('login-connect').width('100%').height(48).backgroundColor('#EAF2FF').fontColor('#187CFF')
            .enabled(!this.busy && this.profileState.loaded && !this.profileState.busy && this.apiId.length > 0 && this.apiHash.length > 0).onClick(() => this.connect(false))
          Button('检查 TDLib').id('native-probe-run').width('100%').fontColor('#187CFF').backgroundColor(Color.Transparent)
            .enabled(!this.busy).onClick(() => this.checkNativeLibrary())
          if (this.nativeProbe.closed) {
            Text(`TDLib ${this.nativeProbe.version} · 本地回调与关闭通过`).id('native-probe-success').fontSize(13).fontColor('#187CFF').width('100%')
            Text(this.nativeProbe.commit).id('native-probe-commit').fontSize(10).fontColor('#78889C').width('100%')
            Text('尚未设置登录参数；真实账号与网络收发仍待验证。').id('native-probe-scope').fontSize(12).fontColor('#78889C').width('100%')
          }
          if (this.nativeProbeError) { Text(this.nativeProbeError).id('native-probe-error').fontSize(13).fontColor('#A63B2E').width('100%') }
          Button('演示验证码登录').id('start-login-demo').width('100%').fontColor('#187CFF').backgroundColor(Color.Transparent)
            .enabled(!this.busy).onClick(() => this.connect(true, true))
          Button('演示初始化重试').id('start-parameters-demo').width('100%').fontColor('#187CFF').backgroundColor(Color.Transparent)
            .enabled(!this.busy).onClick(() => this.connect(true, true, true))
          PollStorageDiagnostic({ disabled: this.busy })
          FolderStorageDiagnostic({ disabled: this.busy })
          FirstInviteStorageDiagnostic({ disabled: this.busy })
          ScheduledStorageDiagnostic({ disabled: this.busy })
        }.padding(24).width('100%').constraintSize({ maxWidth: 440 }).attributeModifier(this.welcomeGlass)
        this.errorBanner()
        Button('设置').id('open-settings-welcome').fontSize(14).fontColor('#187CFF').backgroundColor(Color.Transparent)
          .enabled(this.settingsReady && !this.busy).onClick(() => { this.settingsOpen = true; })
        Text('独立 Telegram 客户端').fontSize(12).fontColor('#8898AD')
      }.width('100%').padding({ top: 28, bottom: 24, left: 22, right: 22 })
    }.width('100%').height('100%')
  }

  @Builder private errorBanner() {
    if (this.errorText) {
      Row({ space: 8 }) {
        Text(this.errorText).id('app-error-message').fontSize(13).fontColor('#9F3E32').layoutWeight(1)
        Button('关闭').fontSize(12).fontColor('#9F3E32').backgroundColor(Color.Transparent)
          .onClick(() => { this.errorText = ''; this.service?.clearError(); })
      }.padding(12).backgroundColor('#FFF0EC').borderRadius(12).width('100%')
    }
  }

  private clearLoginCodeState(): void {
    if (this.codeTimer !== -1) clearTimeout(this.codeTimer);
    this.codeTimer = -1; this.authInput = ''; this.codeState = emptyLoginCodeSnapshot(); this.loginDemo = false;
    this.parameterDemo = false; this.parameters = emptyLoginParameters();
  }
  private refreshLoginCodeState(): void {
    if (this.codeTimer !== -1) clearTimeout(this.codeTimer);
    this.codeTimer = -1;
    const state = this.service?.loginCodes.snapshot() || emptyLoginCodeSnapshot();
    if (state.inputRevision !== this.codeState.inputRevision) this.authInput = '';
    this.codeState = state;
    if (this.active && state.active && state.remaining > 0) this.codeTimer = setTimeout(() => { this.codeTimer = -1; if (this.active) this.refreshLoginCodeState(); }, 1000);
  }
  private async submitLoginValue(): Promise<void> {
    if (this.busy) return;
    this.authorizationInput.stopEditing();
    const generation = this.pageGeneration; this.busy = true;
    try { await this.service?.submitAuthorization(this.authInput); }
    catch (error) { if (generation === this.pageGeneration && this.authState !== 'authorizationStateReady' && !(this.authState === 'authorizationStateWaitCode' && this.codeState.error)) this.report(error as Error); }
    finally { if (generation === this.pageGeneration) this.busy = false; }
  }
  private async updateLoginCode(resend: boolean): Promise<void> {
    if (this.busy || !this.service) return;
    const generation = this.pageGeneration, service = this.service; this.busy = true; this.errorText = '';
    if (resend) this.authInput = '';
    try { if (resend) await service.loginCodes.resend(); else await service.loginCodes.refresh(); }
    catch (error) { if (generation === this.pageGeneration && this.authState === 'authorizationStateWaitCode') this.report(error as Error); }
    finally { if (generation === this.pageGeneration) this.busy = false; }
  }
  @Builder private authorization() {
    Scroll() {
    Column({ space: 20 }) {
      Row() {
        Text(this.parameterDemo ? '离线初始化演示' : this.loginDemo ? '离线登录演示' : '登录 Telegram').id('auth-title').fontSize(24).fontWeight(FontWeight.Bold).layoutWeight(1)
        Button('代理').id('open-settings-auth').onClick(() => { this.settingsOpen = true; }).backgroundColor('#EAF2FF').fontColor('#187CFF')
        Button('返回').id('auth-back').onClick(() => this.disconnect()).backgroundColor('#EAF2FF').fontColor('#187CFF')
      }
      Text(this.authHint).fontSize(16).fontColor('#5F7188').width('100%')
      if (this.loginDemo) { Text('演示验证码：24680 登录，13579 注册，86420 密码找回').id('auth-demo-scope').fontSize(12).fontColor('#A85D28').width('100%') }
      if (this.parameterDemo) { Text('仅模拟一次初始化拒绝及重试，不使用真实凭据或联网。').id('auth-parameters-demo-scope').fontSize(12).fontColor('#A85D28').width('100%') }
      if (this.authLink) { Text(this.authLink).fontSize(13).fontColor('#187CFF').copyOption(CopyOptions.LocalDevice) }
      if (this.authState === 'authorizationStateWaitCode') {
        LoginCodePanel({ state: this.codeState, value: this.authInput, busy: this.busy, onInput: (value: string) => { this.authInput = value; },
          onSubmit: () => this.submitLoginValue(), onResend: () => this.updateLoginCode(true), onRefresh: () => this.updateLoginCode(false) })
      } else if (this.authState === 'authorizationStateWaitPhoneNumber' ||
          this.authState === 'authorizationStateWaitPassword' || this.authState === 'authorizationStateWaitEmailAddress' ||
          this.authState === 'authorizationStateWaitEmailCode') {
        TextInput({ placeholder: '输入后继续', text: this.authInput, controller: this.authorizationInput }).id('auth-input')
          .type(this.authState === 'authorizationStateWaitPassword' ? InputType.Password : InputType.Normal)
          .onChange((value: string) => { this.authInput = value; })
        Button(this.busy ? '提交中…' : '继续').id('auth-submit').width('100%').backgroundColor('#187CFF')
          .enabled(!this.busy && this.authInput.length > 0).onClick(() => this.submitLoginValue())
        if (this.authState === 'authorizationStateWaitPassword') { LoginRecoveryPanel() }
      } else if (this.authState === 'authorizationStateWaitRegistration') {
        RegistrationPanel()
      } else if (this.authState === 'authorizationStateWaitTdlibParameters') {
        Column({ space: 12 }) {
          if (this.parameters.busy) { LoadingProgress().width(36).height(36) }
          Text(this.parameters.busy ? '正在核对或提交初始化参数…' : this.parameters.stage === 'awaiting' ? '正在等待登录状态更新' : '本地初始化需要处理')
            .id('auth-parameters-status').fontSize(15).fontColor('#5F7188').width('100%')
          if (this.parameters.error) { Text(this.parameters.error).id('auth-parameters-error').fontSize(14).fontColor('#A63B2E').width('100%') }
          if (this.parameters.notice) { Text(this.parameters.notice).id('auth-parameters-notice').fontSize(13).fontColor('#5F7188').width('100%') }
          Button(this.parameters.busy ? '处理中…' : '重新初始化').id('auth-parameters-retry').width('100%')
            .enabled(!this.busy && this.parameters.canRetry).onClick(() => this.retryParameters())
        }.padding(16).width('100%').backgroundColor('#70E9F0FA').borderRadius(18)
      }
      if (['authorizationStateLoggingOut', 'authorizationStateClosing', 'authorizationStateClosed'].includes(this.authState)) {
        Button('重新连接').id('auth-reconnect').width('100%').enabled(!this.busy).onClick(() => this.reconnectAuthorization())
      } else if (this.authState !== 'authorizationStateWaitCode') {
        Button('刷新登录状态').id('auth-refresh').width('100%').enabled(!this.busy && !this.parameters.busy).backgroundColor('#EAF2FF').fontColor('#187CFF').onClick(() => this.refreshAuthorization())
      }
      this.errorBanner()
    }.padding(28).width('100%').constraintSize({ maxWidth: 480 }).attributeModifier(this.welcomeGlass)
    }.width('100%').height('100%')
  }

  private chatMenu(chat: ChatSummary): void {
    if (this.bulkReadBusy || this.historyBusyIds.includes(chat.id)) return;
    if (this.pinBusyIds.includes(chat.id) || this.unreadBusyIds.includes(chat.id) || this.notificationBusyIds.includes(chat.id) || this.archiveBusyIds.includes(chat.id)) return;
    const archived = this.archiveOpen, notificationOwner = this.service;
    this.getUIContext().showActionSheet({ title: chat.title, message: archived ? '归档会话' : '主会话列表', sheets: [{ title: chat.isPinned ? '取消置顶会话' : '置顶会话',
      action: () => { this.changePin(chat.id, !chat.isPinned, archived); } }, { title: chat.isMarkedAsUnread ? '取消未读标记' : '手动标为未读',
      action: () => { this.changeUnread(chat.id, !chat.isMarkedAsUnread); } }, { title: '通知与静音',
      action: () => { this.notificationMenu(chat.id); } }, { title: '查看实际通知设置',
      action: () => { this.openNotificationPreferences(chat.id, notificationOwner); } }, { title: archived ? '取消归档' : '移入归档',
      action: () => { this.changeArchive(chat.id, !archived); } }, { title: '历史与会话管理',
      action: () => { this.historyMenu(chat.id); } }] });
  }
  private openNotificationPreferences(chatId: number, owner: TelegramService | undefined): void {
    if (!owner || owner !== this.service || owner !== AppSession.current || owner.auth.state !== 'authorizationStateReady') return;
    this.chatListQueryController.stopEditing(); this.composerController.stopEditing(); this.closeActions(); this.notificationPreferencesChat = chatId;
  }
  private async historyMenu(chatId: number): Promise<void> {
    const service = this.service, generation = this.pageGeneration;
    if (!service || this.historyBusyIds.includes(chatId) || this.actionBusy) return;
    this.historyBusyIds = this.historyBusyIds.concat([chatId]); this.pinNotice = ''; this.chatListQueryController.stopEditing(); this.composerController.stopEditing();
    try {
      const info = await service.historyActions.inspect(chatId);
      if (service !== this.service || generation !== this.pageGeneration) { service.historyActions.cancel(info.id); return; }
      if (!info.canSelf && !info.canAll) { service.historyActions.cancel(info.id); this.pinNotice = 'Telegram 当前不允许清空此聊天历史'; return; }
      const sheets: SheetInfo[] = [];
      if (info.canSelf) sheets.push({ title: '清空历史（仅自己）', action: () => this.confirmHistory(info, false, false) });
      if (info.canAll) sheets.push({ title: '清空历史（所有人）', action: () => this.confirmHistory(info, false, true) });
      if (info.canSelf) sheets.push({ title: info.removeBlockedReason ? '移除会话（先处理草稿）' : '移除会话（仅自己）',
        action: () => { if (info.removeBlockedReason) this.pinNotice = info.removeBlockedReason; else this.confirmHistory(info, true, false); } });
      this.getUIContext().showActionSheet({ title: info.title, message: '请选择操作范围，下一步确认后提交', sheets, cancel: () => service.historyActions.cancel(info.id) });
    } catch (error) { if (service === this.service && generation === this.pageGeneration) this.pinNotice = (error as Error).message; }
    finally { if (service === this.service && generation === this.pageGeneration) this.historyBusyIds = this.historyBusyIds.filter(id => id !== chatId); }
  }
  private confirmHistory(info: HistoryActionPreview, remove: boolean, revoke: boolean): void {
    const service = this.service, generation = this.pageGeneration; if (!service) return;
    const title = remove ? '确认移除会话' : revoke ? '确认清空所有人的历史' : '确认清空自己的历史';
    const scope = remove ? '从我的所有会话列表移除并清空仅自己的历史，群成员身份仍由 Telegram 保留。' :
      revoke ? '清空所有成员的聊天历史。' : '清空仅自己可见的聊天历史，其他人的记录保留，输入草稿保留。';
    this.getUIContext().showAlertDialog({ title, message: `“${info.title}”\n${scope}\n历史操作无法撤销，提交期间的新消息也可能受影响。`,
      primaryButton: { value: '取消', action: () => service.historyActions.cancel(info.id) },
      secondaryButton: { value: remove ? '确认移除' : '确认清空', action: () => { if (service === this.service && generation === this.pageGeneration) this.submitHistory(info, remove, revoke); } },
      cancel: () => service.historyActions.cancel(info.id)
    });
  }
  private async submitHistory(info: HistoryActionPreview, remove: boolean, revoke: boolean): Promise<void> {
    const service = this.service, generation = this.pageGeneration; if (!service || this.historyBusyIds.includes(info.chatId)) return;
    this.historyBusyIds = this.historyBusyIds.concat([info.chatId]); this.pinNotice = '';
    try {
      await service.historyActions.confirm(info.id, remove, revoke);
      if (service !== this.service || generation !== this.pageGeneration) return;
      this.pinNotice = '历史操作请求已提交，内容与列表以 Telegram 更新为准';
      if (this.selectedId === info.chatId) {
        if (remove) { this.closeActions(); this.resetComposer(); ++this.chatGeneration; service.closeChat(); this.selectedId = 0; }
        else { this.focusedMessageId = 0; this.noticeText = this.pinNotice; }
      }
      this.refresh();
    } catch (error) { if (service === this.service && generation === this.pageGeneration) this.pinNotice = (error as Error).message; }
    finally { if (service === this.service && generation === this.pageGeneration) this.historyBusyIds = this.historyBusyIds.filter(id => id !== info.chatId); }
  }
  private previewBulkRead(): void {
    const service = this.service, generation = this.pageGeneration;
    if (!service || this.bulkReadBusy) return;
    this.chatListQueryController.stopEditing();
    try {
      const preview = service.bulkRead.prepare(this.archiveOpen ? 'archive' : 'main', this.search);
      if (!preview.count) { service.bulkRead.cancel(preview.id); this.pinNotice = preview.skipped ? '有未读聊天尚未同步可读取的消息，请稍后重试' : '当前已加载的筛选结果没有待标记聊天'; return; }
      const scope = this.archiveOpen ? '归档' : '主列表';
      this.getUIContext().showAlertDialog({ title: '确认批量已读',
        message: `${scope}已加载的当前筛选结果：本次 ${preview.count} 个聊天，共 ${preview.total} 个候选${preview.skipped ? `，${preview.skipped} 个暂不可处理` : ''}${preview.limited ? '，单次最多 80 个' : ''}。\n将按当前消息快照标为已读，可能发送已读回执。之后的新消息不在本次确认范围。`,
        primaryButton: { value: '取消', action: () => service.bulkRead.cancel(preview.id) },
        secondaryButton: { value: '确认标为已读', action: () => {
          if (service === this.service && generation === this.pageGeneration) this.submitBulkRead(preview.id);
        } }, cancel: () => service.bulkRead.cancel(preview.id)
      });
    } catch (error) { this.pinNotice = (error as Error).message; }
  }
  private async submitBulkRead(id: number): Promise<void> {
    const service = this.service, generation = this.pageGeneration; if (!service || this.bulkReadBusy) return;
    this.bulkReadBusy = true; this.pinNotice = '';
    try { const result = await service.bulkRead.confirm(id);
      if (service === this.service && generation === this.pageGeneration) this.pinNotice = `已提交 ${result.submitted} 个聊天，失败 ${result.failed}，跳过 ${result.skipped}；计数以 Telegram 更新为准`;
    } catch (error) { if (service === this.service && generation === this.pageGeneration) this.pinNotice = (error as Error).message; }
    finally { if (service === this.service && generation === this.pageGeneration) this.bulkReadBusy = false; }
  }
  private switchChatList(archived: boolean): void {
    if (this.archiveOpen === archived) return;
    this.chatListQueryController.stopEditing();
    this.archiveOpen = archived; this.search = ''; this.pinNotice = ''; this.refresh(); this.moreChats(archived);
  }
  private async changeArchive(chatId: number, archived: boolean): Promise<void> {
    const service = this.service, generation = this.pageGeneration;
    if (!service || this.archiveBusyIds.includes(chatId)) return;
    this.archiveBusyIds = this.archiveBusyIds.concat([chatId]); this.pinNotice = '';
    try { await service.archive.set(chatId, archived); if (service === this.service && generation === this.pageGeneration) this.pinNotice = '会话移动请求已提交，列表以 Telegram 同步结果为准'; }
    catch (error) { if (service === this.service && generation === this.pageGeneration) this.pinNotice = (error as Error).message; }
    finally { if (service === this.service && generation === this.pageGeneration) this.archiveBusyIds = this.archiveBusyIds.filter(id => id !== chatId); }
  }
  private notificationMenu(chatId: number): void {
    const chat = this.service?.store.getChat(chatId);
    if (!chat) return;
    const settings = chat.notificationSettings;
    if (!settings) { this.pinNotice = '通知设置尚未同步，请稍后重试'; return; }
    const preview = settings.use_default_show_preview === true ? '内容预览跟随默认' : settings.show_preview === true ? '显示内容预览' : '隐藏内容预览';
    this.getUIContext().showActionSheet({ title: chat.title, message: `${chatMuteLabel(chat)} · ${preview}`, sheets: [
      { title: '选择静音时长', action: () => { this.muteDurationMenu(chatId); } },
      { title: '开启此聊天通知', action: () => { this.changeNotifications(chatId, 'unmute'); } },
      { title: '静音跟随默认', action: () => { this.changeNotifications(chatId, 'defaultMute'); } },
      { title: '内容预览设置', action: () => { this.previewMenu(chatId); } }
    ] });
  }
  private muteDurationMenu(chatId: number): void {
    const chat = this.service?.store.getChat(chatId); if (!chat) return;
    this.getUIContext().showActionSheet({ title: '静音时长', message: chat.title, sheets: [
      { title: '静音 1 小时', action: () => { this.changeNotifications(chatId, 'hour'); } },
      { title: '静音 8 小时', action: () => { this.changeNotifications(chatId, 'eightHours'); } },
      { title: '静音 2 天', action: () => { this.changeNotifications(chatId, 'twoDays'); } },
      { title: '长期静音', action: () => { this.changeNotifications(chatId, 'forever'); } }
    ] });
  }
  private previewMenu(chatId: number): void {
    const chat = this.service?.store.getChat(chatId); if (!chat) return;
    this.getUIContext().showActionSheet({ title: '内容预览', message: chat.title, sheets: [
      { title: '显示内容预览', action: () => { this.changeNotifications(chatId, 'previewOn'); } },
      { title: '隐藏内容预览', action: () => { this.changeNotifications(chatId, 'previewOff'); } },
      { title: '内容预览跟随默认', action: () => { this.changeNotifications(chatId, 'defaultPreview'); } }
    ] });
  }
  private async changeNotifications(chatId: number, intent: string): Promise<void> {
    const service = this.service, generation = this.pageGeneration;
    if (!service || this.notificationBusyIds.includes(chatId)) return;
    this.notificationBusyIds = this.notificationBusyIds.concat([chatId]); this.pinNotice = '';
    try { await service.notifications.set(chatId, intent); if (service === this.service && generation === this.pageGeneration) this.pinNotice = '通知设置请求已提交，状态以 Telegram 同步结果为准'; }
    catch (error) { if (service === this.service && generation === this.pageGeneration) this.pinNotice = (error as Error).message; }
    finally { if (service === this.service && generation === this.pageGeneration) this.notificationBusyIds = this.notificationBusyIds.filter(id => id !== chatId); }
  }
  private async changeUnread(chatId: number, unread: boolean): Promise<void> {
    const service = this.service, generation = this.pageGeneration;
    if (!service || this.unreadBusyIds.includes(chatId)) return;
    this.unreadBusyIds = this.unreadBusyIds.concat([chatId]); this.pinNotice = '';
    try { await service.unread.set(chatId, unread); if (service === this.service && generation === this.pageGeneration) this.pinNotice = '手动未读标记请求已提交，不改变消息已读回执'; }
    catch (error) { if (service === this.service && generation === this.pageGeneration) this.report(error as Error); }
    finally { if (service === this.service && generation === this.pageGeneration) this.unreadBusyIds = this.unreadBusyIds.filter(id => id !== chatId); }
  }
  private async changePin(chatId: number, pinned: boolean, archived: boolean = false): Promise<void> {
    const service = this.service, generation = this.pageGeneration;
    if (!service || this.pinBusyIds.includes(chatId)) return;
    this.pinBusyIds = this.pinBusyIds.concat([chatId]); this.pinNotice = '';
    try { await service.pins.set(chatId, pinned, archived ? 'archive' : 'main'); if (service === this.service && generation === this.pageGeneration) this.pinNotice = '置顶请求已提交，列表按 Telegram 同步结果排序'; }
    catch (error) { if (service === this.service && generation === this.pageGeneration) this.report(error as Error); }
    finally { if (service === this.service && generation === this.pageGeneration) this.pinBusyIds = this.pinBusyIds.filter(id => id !== chatId); }
  }
  @Builder private chatRow(chat: ChatSummary) {
    Row({ space: 12 }) {
      if (chat.kind === 'private' && chat.peerId) {
        UserAvatar({ userId: chat.peerId, name: chat.title, diameter: 48 })
      } else {
        GroupAvatar({ chatId: chat.id, name: chat.title, diameter: 48 })
      }
      Column({ space: 5 }) {
        Row() {
          Text(chat.title).fontSize(16).fontWeight(FontWeight.Medium).maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis }).layoutWeight(1).fontColor('#233650')
          Text(this.time(chat.lastMessageDate)).fontSize(11).fontColor('#8996A7')
        }.width('100%')
        Row({ space: 6 }) {
          Text(chatPreview(chat)).id(`chat-preview-${chat.id}`).fontSize(13)
            .fontColor(chat.draftText ? '#BB7038' : '#718298').maxLines(1)
            .textOverflow({ overflow: TextOverflow.Ellipsis }).layoutWeight(1)
          if (chat.isPinned) { Text('置顶').id(`chat-pin-${chat.id}`).fontSize(10).fontColor('#8996A7') }
          if (chat.isMarkedAsUnread) { Text('未读标记').id(`chat-unread-${chat.id}`).fontSize(10).fontColor('#187CFF') }
          if (chat.notificationSettings?.use_default_mute_for === false && remainingMute(chat) > 0) { Text('静音').id(`chat-muted-${chat.id}`).fontSize(10).fontColor('#8996A7') }
          if (this.pinBusyIds.includes(chat.id)) { Text('同步中').fontSize(10).fontColor('#8996A7') }
          if (chat.unreadCount > 0) {
            Text(chat.unreadCount > 99 ? '99+' : `${chat.unreadCount}`).fontSize(11).fontColor(Color.White)
              .padding({ left: 6, right: 6, top: 3, bottom: 3 }).backgroundColor('#187CFF').borderRadius(10)
          }
        }.width('100%')
      }.layoutWeight(1)
    }.id(`chat-row-${chat.id}`).padding(14).width('100%').margin({ bottom: 9 }).borderRadius(24)
      .border({ width: 1, color: this.selectedId === chat.id ? '#803C8BEB' : '#CFFFFFFF' })
      .backgroundColor(this.selectedId === chat.id ? '#D6E5F2FF' : '#99FFFFFF')
      .onClick(() => this.selectChat(chat))
      .priorityGesture(LongPressGesture().onAction(() => this.chatMenu(chat)))
  }

  @Builder private chatList() {
    Column({ space: 0 }) {
      Row() {
        Text('Harmogram').fontSize(24).fontWeight(FontWeight.Bold).fontColor('#233650').layoutWeight(1)
        Button('提醒').id('open-notification-inbox').fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => { this.notificationInboxOpen = true; })
        Button('设置').id('open-settings').fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent)
          .onClick(() => { this.settingsOpen = true; })
        Button('断开').fontSize(12).fontColor('#78889C').backgroundColor(Color.Transparent)
          .onClick(() => this.disconnect())
      }.padding({ left: 18, right: 10, top: 14, bottom: 14 }).width('100%').attributeModifier(this.headerGlass)
      Row({ space: 8 }) {
        Button('扫码加好友').fontSize(13).height(38).layoutWeight(1).backgroundColor(Color.Transparent).fontColor('#187CFF')
          .padding({ left: 6, right: 6 })
          .onClick(() => { this.openSocial('scan'); })
        Button('创建群聊').fontSize(13).height(38).layoutWeight(1).backgroundColor(Color.Transparent).fontColor('#187CFF')
          .onClick(() => { this.openSocial('create'); })
        Button('创建频道').id('open-channel-create').fontSize(13).height(38).layoutWeight(1).backgroundColor(Color.Transparent).fontColor('#187CFF')
          .onClick(() => { this.openSocial('createChannel'); })
        Button('联系人').id('open-contacts').fontSize(13).height(38).layoutWeight(1).backgroundColor(Color.Transparent).fontColor('#187CFF')
          .onClick(() => { this.openSocial('contacts'); })
      }.width('100%').padding(5).margin({ top: 10 }).attributeModifier(this.headerGlass)
      Button('搜索所有聊天的消息').id('open-global-search').width('100%').fontSize(13).margin({ top: 8 })
        .backgroundColor('#CCE0EDFE').fontColor('#187CFF').onClick(() => { this.searchScopeId = 0; this.searchOpen = true; })
      Row({ space: 8 }) {
        Text(this.status).fontSize(12).fontColor(this.demo ? '#B87923' : '#187CFF').layoutWeight(1)
        Button('聊天').id('chat-list-main').fontSize(12).fontColor(this.archiveOpen ? '#78889C' : '#187CFF').backgroundColor(Color.Transparent)
          .onClick(() => this.switchChatList(false))
        Button('归档').id('chat-list-archive').fontSize(12).fontColor(this.archiveOpen ? '#187CFF' : '#78889C').backgroundColor(Color.Transparent)
          .onClick(() => this.switchChatList(true))
        Button('文件夹').id('open-chat-folders').fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent)
          .onClick(() => { this.clearFolderReturn(); this.foldersOpen = true; })
        Button(this.bulkReadBusy ? '提交中' : '已读').id('chat-bulk-read').fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent)
          .enabled(!this.bulkReadBusy).onClick(() => this.previewBulkRead())
      }.width('100%').margin({ top: 8, bottom: 10 }).padding({ left: 18 })
      this.errorBanner()
      if (this.pinNotice) { Text(this.pinNotice).id('chat-pin-notice').fontSize(12).fontColor('#187CFF').padding(8).width('100%') }
      TextInput({ placeholder: '搜索已加载的会话', text: this.search, controller: this.chatListQueryController })
        .id('chat-list-query')
        .height(48).margin({ bottom: 14 }).backgroundColor('#9FFFFFFF').borderRadius(24)
        .border({ width: 1, color: '#CFFFFFFF' })
        .onChange((value: string) => { this.search = value; this.refresh(); })
      if (this.chatCount === 0) {
        Text(this.chatsLoading ? '正在加载会话…' : '暂无匹配会话').fontSize(14).fontColor('#8996A7').padding(24)
      }
      List() {
        LazyForEach(this.chats, (chat: ChatSummary) => { ListItem() { this.chatRow(chat) } }, (chat: ChatSummary) => this.chats.rowKey(chat))
      }.layoutWeight(1).width('100%').cachedCount(6)
        .onReachEnd(() => {
          if (!this.search && !this.chatsLoading) this.moreChats();
        })
      if (!this.chatsExhausted) {
        Button(this.chatsLoading ? '加载中…' : '加载更多会话').fontSize(13).fontColor('#187CFF')
          .backgroundColor(Color.Transparent).enabled(!this.chatsLoading)
          .onClick(() => this.moreChats())
      }
    }.height('100%').width(this.wide ? 330 : '100%').padding({ left: 12, right: 12, top: 10 })
  }

  private rowIndex(messageId: number): number {
    for (let index = 0; index < this.messages.totalCount(); ++index) if (this.messages.getData(index).albumMembers.some(message => message.id === messageId)) return index;
    return -1;
  }
  private visibleAlbumMember(message: MessageSummary): void {
    if (AppSession.visible && this.service === AppSession.current && this.service?.auth.state === 'authorizationStateReady' &&
      message.chatId === this.selectedId && !this.viewing && !this.musicOpen && !this.albumChat && this.rowIndex(message.id) >= 0) this.service.markVisible([message.id]);
  }
  @Builder private messageListRow(row: MessageRow) {
    if (row.albumMembers.length > 1) {
      MediaAlbumBubble({ row, maxWidth: this.messageWidth(), demo: this.demo, selecting: !!this.selectionChatId, selectedIds: this.selectionIds, focusedId: this.focusedMessageId,
        onOpen: (media: MediaSummary) => this.openMedia(media), onActions: (message: MessageSummary) => this.openActions(message),
        onSelect: (message: MessageSummary) => this.toggleSelection(message), onVisible: (message: MessageSummary) => this.visibleAlbumMember(message) })
    } else { this.messageRow(row) }
  }
  @Builder private messageRow(message: MessageSummary) {
    if (message.service) {
      Row({ space: 6 }) {
        if (this.selectionChatId === message.chatId) {
          Button(this.selectionIds.includes(message.id) ? '✓' : '○').id(`message-select-${message.chatId}-${message.id}`)
            .width(30).height(34).padding(0).fontSize(21).fontColor('#187CFF').backgroundColor(Color.Transparent)
            .enabled(!this.selectionBusy).onClick(() => this.toggleSelection(message))
        }
        Column({ space: 5 }) {
          Text(this.serviceText(message)).id(`service-text-${message.chatId}-${message.id}`)
            .fontSize(12).fontColor('#3E5878').textAlign(TextAlign.Center).width('100%')
          if (serviceReferenceLabel(message.service)) {
            Button(this.serviceOpening === `${message.chatId}:${message.id}` ? '正在打开…' : serviceReferenceLabel(message.service))
              .id(`service-reference-${message.chatId}-${message.id}`).fontSize(12).fontColor('#187CFF').height(30)
              .backgroundColor('#C9F1F7FF').enabled(!this.serviceOpening && !this.selectionChatId)
              .onClick(() => this.openServiceReference(message))
          }
          Row({ space: 6 }) {
            Text(this.time(message.date)).fontSize(10).fontColor('#687C96')
            Button('⋯').id(`message-actions-${message.id}`).width(25).height(22).padding(0).fontSize(16)
              .backgroundColor(Color.Transparent).fontColor('#687C96').accessibilityText('服务消息操作').onClick(() => this.openActions(message))
          }.justifyContent(FlexAlign.Center)
        }.padding({ left: 14, right: 14, top: 8, bottom: 5 }).borderRadius(18).backgroundColor('#C8ECF4FC')
          .width(Math.max(1, Math.min(500, this.messageListWidth - (this.selectionChatId ? 94 : 60))))
          .border({ width: this.selectionIds.includes(message.id) || this.focusedMessageId === message.id ? 2 : 1,
            color: this.selectionIds.includes(message.id) || this.focusedMessageId === message.id ? '#4B7EE4' : '#B8FFFFFF' })
          .id(`service-event-${message.chatId}-${message.id}`)
          .onClick(() => { if (this.selectionChatId) this.toggleSelection(message); })
          .gesture(LongPressGesture().onAction(() => this.openActions(message)))
      }.justifyContent(FlexAlign.Center).width('100%').padding({ top: 5, bottom: 5 })
    } else {
    Row() {
      if (this.selectionChatId === message.chatId) {
        Button(this.selectionIds.includes(message.id) ? '✓' : '○').id(`message-select-${message.chatId}-${message.id}`)
          .width(30).height(34).padding(0).fontSize(21).margin({ right: 4 }).alignSelf(ItemAlign.Center)
          .accessibilityText(`${this.selectionIds.includes(message.id) ? '已选中' : '未选中'}消息`)
          .backgroundColor(Color.Transparent).fontColor('#187CFF').enabled(!this.selectionBusy && message.state === 'sent')
          .onClick(() => this.toggleSelection(message))
      }
      if (!message.outgoing && (this.selectedKind === 'group' || this.selectedKind === 'supergroup')) {
        UserAvatar({ userId: message.senderKind === 'user' ? message.senderId || 0 : 0,
          name: message.senderName || '人', diameter: 30 }).margin({ right: 8 }).alignSelf(ItemAlign.End)
          .onClick(() => {
            if (this.selectionChatId) this.toggleSelection(message);
            else if (message.senderKind === 'user' && message.senderId) this.openSocial('profile', message.senderId);
          })
      }
      if (message.outgoing) { Blank().layoutWeight(1) }
      Column({ space: 6 }) {
        if (message.forwardLabel) { Text(`转发自 ${message.forwardLabel}`).fontSize(11).fontColor('#3F72AA').maxLines(1) }
        if (message.replyToMessageId) {
          Text(`↪ ${message.replyPreview || '回复消息'}`).fontSize(12).fontColor('#3F72AA').maxLines(2)
            .constraintSize({ maxWidth: Math.max(1, this.messageWidth() - 30) }).backgroundColor('#20A3BDD5').padding(6).borderRadius(8)
            .onClick(() => { if (this.selectionChatId) this.toggleSelection(message); else this.jumpReply(message); }).id(`reply-preview-${message.id}`)
        }
        if (!message.outgoing && (this.selectedKind === 'group' || this.selectedKind === 'supergroup')) {
          Text(message.senderName || '未知成员').fontSize(12).fontColor('#3F72AA')
            .constraintSize({ maxWidth: Math.max(1, this.messageWidth() - 30) })
            .onClick(() => {
              if (this.selectionChatId) this.toggleSelection(message);
              else if (message.senderKind === 'user' && message.senderId) this.openSocial('profile', message.senderId);
            })
        }
        if (message.webPreview?.aboveText) {
          WebPreviewCard({ preview: message.webPreview, sourceKey: `${message.chatId}-${message.id}`, maxWidth: Math.max(1, this.messageWidth() - 30),
            onOpen: () => this.openWebPreview(message) }).enabled(!this.compose.sending)
        }
        if (message.media) {
          if (message.mediaAlbumId) { Text('相册中的一项').fontSize(10).fontColor('#3F72AA') }
          if (message.media.captionAbove && message.media.caption) {
            MessageText({ text: message.media.caption, entities: message.textEntities || [], textId: `message-text-${message.chatId}-${message.id}`, maxWidth: Math.max(1, this.messageWidth() - 30) })
          }
          MediaCard({ media: message.media, demo: this.demo, outgoing: message.outgoing, onOpen: (media: MediaSummary) => this.openMedia(media) })
            .width(Math.max(1, this.messageWidth() - 30)).enabled(!this.selectionChatId)
        }
        if (message.poll) { PollCard({ poll: message.poll, sourceKey: `${message.chatId}-${message.id}`, maxWidth: Math.max(1, this.messageWidth() - 30), canInteract: !this.selectionChatId && message.state === 'sent', onVote: () => {
          this.composerController.stopEditing(); this.formatOpen = false; this.closeActions(); this.pollVoteChat = message.chatId; this.pollVoteMessage = message.id;
        }, onVoters: () => {
          this.composerController.stopEditing(); this.formatOpen = false; this.closeActions(); this.pollVotersChat = message.chatId; this.pollVotersMessage = message.id;
        } }) }
        if (message.unsupported) { UnsupportedContentCard({ info: message.unsupported }).width(Math.max(1, this.messageWidth() - 30)) }
        if (!message.poll && (!message.media || message.media.caption && !message.media.captionAbove) && (!message.unsupported || message.unsupported.hasCaption)) {
          ForEach([message], (body: MessageSummary) => {
            MessageText({ text: body.text, entities: body.textEntities || [], textId: `message-text-${body.chatId}-${body.id}`, maxWidth: Math.max(1, this.messageWidth() - 30) })
          }, (body: MessageSummary) => `${body.chatId}:${body.id}:${body.text}:${JSON.stringify(body.textEntities || [])}`)
        }
        if (message.webPreview && !message.webPreview.aboveText) {
          WebPreviewCard({ preview: message.webPreview, sourceKey: `${message.chatId}-${message.id}`, maxWidth: Math.max(1, this.messageWidth() - 30),
            onOpen: () => this.openWebPreview(message) }).enabled(!this.compose.sending)
        }
        if (messageLinks(message).length) {
          Button(`链接 · ${messageLinks(message).length}`).id(`message-links-${message.chatId}-${message.id}`).fontSize(11).height(28).padding({ left: 10, right: 10 })
            .backgroundColor('#CCE0EDFE').fontColor('#187CFF').enabled(!this.selectionChatId).onClick(() => this.openMessageLinks(message))
        }
        if (message.reactions && message.reactions.entries.length) {
          Flex({ wrap: FlexWrap.Wrap }) {
            ForEach(message.reactions.entries, (reaction: ReactionSummary, index: number) => {
              if (reaction.kind === 'emoji' && !message.reactions?.areTags) {
                Button(`${reaction.label} ${reaction.count}`).id(`reaction-chip-${message.chatId}-${message.id}-${index}`).fontSize(12).height(28)
                  .padding({ left: 8, right: 8 }).margin({ right: 4, bottom: 4 })
                  .backgroundColor(reaction.chosen ? '#ABC6E0FC' : '#D5EAF2FC').fontColor('#336798')
                  .enabled(!this.selectionChatId && !this.reactionBusyKeys.includes(`${message.chatId}:${message.id}:${reaction.label}`)).onClick(() => this.toggleReaction(message, reaction))
                  .accessibilityText(`${reaction.label}，${reaction.count} 个回应，${reaction.chosen ? '已选择' : '未选择'}；长按查看成员`)
                  .priorityGesture(LongPressGesture().onAction(() => this.openReactions(message, true, reaction.label)))
              } else { Text(`${reaction.label} ${reaction.count}`).fontSize(11).fontColor('#62758E').padding(5) }
            }, (reaction: ReactionSummary) => reaction.key)
          }.width(this.reactionWidth(message))
        }
        Row({ space: 5 }) {
          Text(this.time(message.date)).fontSize(10).fontColor('#8594A6')
          if (message.edited) { Text('已编辑').fontSize(10).fontColor('#8594A6') }
          if (message.isPinned) { Text('置顶').id(`message-pinned-${message.id}`).fontSize(10).fontColor('#187CFF') }
          if (message.outgoing) {
            Text(message.receipt || '✓ 已发送').id(`message-receipt-${message.chatId}-${message.id}`)
              .fontSize(10).fontColor(message.state === 'failed' ? '#B44739' : '#187CFF')
          }
          Button('⋯').width(28).height(24).fontSize(17).padding(0).backgroundColor(Color.Transparent).fontColor('#718298')
            .accessibilityText('消息操作').id(`message-actions-${message.id}`).onClick(() => this.openActions(message))
        }.alignSelf(ItemAlign.End).id(`message-meta-${message.chatId}-${message.id}`)
        if (message.sendError) { Text(message.sendError).fontSize(11).fontColor('#B44739').maxLines(2)
          .constraintSize({ maxWidth: Math.max(1, this.messageWidth() - 30) }) }
      }.alignItems(HorizontalAlign.Start)
        .padding(14).borderRadius(23).backgroundColor(message.outgoing ? '#D9DEEBFF' : '#EFFFFFFF')
        .border({ width: this.selectionIds.includes(message.id) || message.id === this.focusedMessageId ? 2 : 1,
          color: this.selectionIds.includes(message.id) || message.id === this.focusedMessageId ? '#4B7EE4' : message.outgoing ? '#A8EAF3FF' : '#DBFFFFFF' })
        .constraintSize({ maxWidth: this.messageWidth() })
        .id(`message-bubble-${message.chatId}-${message.id}`)
        .onClick(() => { if (this.selectionChatId) this.toggleSelection(message); })
        .gesture(LongPressGesture().onAction(() => this.openActions(message)))
      if (!message.outgoing) { Blank().layoutWeight(1) }
    }.width('100%').padding({ left: 16, right: 16, top: 4, bottom: 4 })
    }
  }

  private messageWidth(): number {
    const avatar = this.selectedKind === 'group' || this.selectedKind === 'supergroup' ? 38 : 0;
    return Math.max(1, Math.min(this.wide ? 440 : 290, (this.messageListWidth - 32 - avatar - (this.selectionChatId ? 34 : 0)) * 0.88));
  }
  private reactionWidth(message: MessageSummary): number {
    const width = message.reactions?.entries.reduce((total: number, value: ReactionSummary) => total +
      (value.kind === 'emoji' ? 50 : value.label.length * 11 + 14) + String(value.count).length * 7, 0) || 1;
    return Math.max(1, Math.min(this.messageWidth() - 28, width));
  }

  private openMedia(media: MediaSummary): void {
    if (!media.file.completed || !MediaFiles.available(media.file.path)) {
      this.errorText = '本地媒体尚未就绪，请先下载。';
      return;
    }
    if (media.kind === 'document') { this.saveDocument(media); return; }
    if (media.kind === 'audio' || media.kind === 'voice') {
      try {
        const tracks = (this.service?.store.listMessages(this.selectedId) || []).filter(message => message.media?.kind === media.kind && message.media.file.completed)
          .map(message => musicTrack(message.media!));
        AppSession.mediaPause?.(); AppSession.music?.select(musicTrack(media), tracks); this.musicOpen = true;
      } catch (error) { this.report(error as Error); }
      return;
    }
    this.previewMedia = media;
    this.viewerScrollY = this.messageScroller.currentOffset().yOffset;
    this.viewing = true;
  }
  private async saveDocument(media: MediaSummary): Promise<void> {
    const generation = this.pageGeneration, navigation = this.chatGeneration;
    try {
      const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
      const saved = await MediaFiles.save(context, media);
      if (generation === this.pageGeneration && navigation === this.chatGeneration) this.noticeText = saved ? '文件已保存到所选位置' : '已取消保存文件';
    } catch (error) { if (generation === this.pageGeneration && navigation === this.chatGeneration) this.report(error as Error); }
  }

  @Builder private conversation() {
    Column() {
      if (this.selectedId) {
        Column({ space: 2 }) {
        Row({ space: 8 }) {
          if (!this.wide) {
            Button('‹').id('chat-back').fontSize(28).width(32).height(42).padding(0).fontColor('#187CFF').backgroundColor(Color.Transparent)
              .accessibilityText(this.canReturnFolder() ? '返回原文件夹' : '返回聊天列表').enabled(!this.selectionBusy).onClick(() => this.backConversation())
          }
          if (this.selectedKind === 'private' && this.selectedPeerId) {
            UserAvatar({ userId: this.selectedPeerId, name: this.selectedTitle, diameter: 36 })
          } else if (this.selectedKind === 'group' || this.selectedKind === 'supergroup' || this.selectedKind === 'channel') {
            GroupAvatar({ chatId: this.selectedId, name: this.selectedTitle, diameter: 36 })
          }
          Column({ space: 4 }) {
            Text(this.selectedTitle).id('chat-title').fontSize(17).fontWeight(FontWeight.Medium).maxLines(1)
              .textOverflow({ overflow: TextOverflow.Ellipsis }).fontColor('#233650')
            Text(this.selectedKind === 'group' || this.selectedKind === 'supergroup' ? `${this.groupCount} 位成员 · ${this.status}` :
              this.selectedKind === 'channel' ? `频道 · ${this.status}` : this.status).id('chat-subtitle').fontSize(11).fontColor('#78889C')
              .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
            if (this.activityLabel) { Text(this.activityLabel).id('chat-activity').fontSize(11).fontColor('#187CFF').maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }) }
            if (this.selectedProtected) { Text('内容保护已开启').id('chat-content-protected').fontSize(11).fontColor('#B87923') }
            if (this.selectedBlock === 'main') { Text('已屏蔽此发送者').id('chat-blocked').fontSize(11).fontColor('#B44739') }
          }.alignItems(HorizontalAlign.Start).layoutWeight(1).enabled(!this.selectionChatId).onClick(() => {
            if (this.selectedKind === 'group' || this.selectedKind === 'supergroup' || this.selectedKind === 'channel') this.openSocial('group');
            else if (this.selectedKind === 'private' && this.selectedPeerId) this.openSocial('profile', this.selectedPeerId);
          })
          if (this.demo) { Text('演示').fontSize(11).fontColor('#B87923').padding(7).backgroundColor('#FFF4E2').borderRadius(8) }
        }.width('100%')
        if (this.canReturnFolder()) { Button('返回原文件夹').id('chat-return-folder').height(30).fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.selectionBusy).onClick(() => this.backConversation()) }
        Scroll() { Row({ space: 6 }) {
          if (this.selectedKind === 'secret') {
            Button('密钥与销毁设置').id('secret-info-open').height(30).fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent)
              .onClick(() => { this.composerController.stopEditing(); this.secretInfoChat = this.selectedId; })
          }
          if (this.selectedBot) { Button('机器人命令').id('bot-commands-open').height(30).fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent)
            .onClick(() => { this.composerController.stopEditing(); this.botKeyboard = false; this.botMessage = 0; this.botChat = this.selectedId; })
            Button('回复键盘').id('bot-reply-keyboard-open').height(30).fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent)
              .onClick(() => { this.botKeyboard = true; this.botMessage = 0; this.botChat = this.selectedId; }) }
          if (this.selectedKind === 'private' && this.selectedPeerId) {
            Button('资料').id('open-user-profile').height(30).fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent)
              .onClick(() => this.openSocial('profile', this.selectedPeerId))
          }
          if (this.selectedKind === 'group' || this.selectedKind === 'supergroup' || this.selectedKind === 'channel') {
            Button('群资料').height(30).fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => { this.openSocial('group'); })
          }
          Button('搜索').id('open-chat-search').height(30).fontSize(12).backgroundColor(Color.Transparent).fontColor('#187CFF')
            .onClick(() => { this.composerController.stopEditing(); this.searchScopeId = this.selectedId; this.searchOpen = true; })
          Button('媒体').id('open-shared-media').height(30).fontSize(12).backgroundColor(Color.Transparent).fontColor('#187CFF')
            .onClick(() => { this.composerController.stopEditing(); this.libraryOpen = true; })
          Button('置顶').id('open-pinned-list').height(30).fontSize(12).backgroundColor(Color.Transparent).fontColor('#187CFF')
            .onClick(() => { this.composerController.stopEditing(); this.pinnedListOpen = true; })
          if (this.selectedKind !== 'secret') {
            Button('定时').id('open-scheduled-messages').height(30).fontSize(12).backgroundColor(Color.Transparent).fontColor('#187CFF')
              .onClick(() => { this.composerController.stopEditing(); this.closeActions(); this.scheduledChat = this.selectedId; })
          }
        } }.width('100%').align(Alignment.End).scrollable(ScrollDirection.Horizontal).scrollBar(BarState.Off).enabled(!this.selectionChatId)
        }.padding(12).width('100%').attributeModifier(this.headerGlass)
        if (this.selectedForum) {
          Row({ space: 10 }) {
            Text('按话题查看讨论').fontSize(12).fontColor('#718298').layoutWeight(1)
            Button('浏览话题').id('open-forum-topics').fontSize(13).fontColor('#187CFF').backgroundColor(Color.Transparent)
              .enabled(!this.selectionChatId).onClick(() => { this.composerController.stopEditing(); this.topicsOpen = true; })
          }.width('100%').padding({ left: 14, right: 8 }).borderRadius(18).backgroundColor('#A6FFFFFF')
        }
        if (this.selectionChatId === this.selectedId) {
          Row({ space: 6 }) {
            Button('取消').id('selection-cancel').height(34).fontSize(12).enabled(!this.selectionBusy).onClick(() => this.service?.selection.clear())
            Text(`已选择 ${this.selectionIds.length} / 100 条`).id('selection-count').fontSize(13).fontColor('#233650').layoutWeight(1)
            Button(this.selectionBusy ? '检查中…' : '操作').id('selection-actions').height(34).fontSize(12)
              .enabled(!this.selectionBusy && !!this.selectionIds.length).onClick(() => this.prepareSelection())
          }.width('100%').padding(8).attributeModifier(this.composerGlass)
        }
        this.errorBanner()
        if (this.pinState.latest && this.pinState.chatId === this.selectedId) {
          Row({ space: 6 }) {
            Text('置顶消息').fontSize(11).fontColor('#187CFF')
            Text(this.pinState.latest.text || '媒体消息').id('pinned-bar-preview').fontSize(12).fontColor('#62758E').maxLines(1)
              .textOverflow({ overflow: TextOverflow.Ellipsis }).layoutWeight(1)
            Button('查看').id('pinned-bar-open').fontSize(12).height(30).onClick(() => this.jumpPinned())
          }.width('100%').padding(8).backgroundColor('#A6FFFFFF').borderRadius(16).enabled(!this.selectionChatId)
        } else if (this.pinState.error && this.pinState.chatId === this.selectedId) {
          Button('重试读取置顶消息').id('pinned-bar-retry').fontSize(11).onClick(() => this.service?.messagePins.refresh())
        }
        if (this.focusedMessageId) {
          Text('已定位搜索结果').id('search-focused-message').fontSize(12).fontColor('#187CFF').padding(6)
        }
        if (this.noticeText) { Text(this.noticeText).fontSize(12).fontColor('#187CFF').width('100%').padding(8) }
        if (this.historyLimited) {
          Text('当前版本最多缓存每个会话最近 300 条消息').fontSize(11).fontColor('#8996A7').padding(8)
        } else {
          Button(this.historyLoading ? '加载中…' : this.historyExhausted ? '没有更早消息' : '加载更早消息')
            .fontSize(12).fontColor('#78889C').backgroundColor(Color.Transparent)
            .enabled(!this.historyLoading && !this.historyExhausted).onClick(() => this.older())
        }
        List({ scroller: this.messageScroller, space: 4 }) {
          LazyForEach(this.messages, (row: MessageRow) => { ListItem() { this.messageListRow(row) } },
            (row: MessageRow) => this.messages.rowKey(row))
        }.layoutWeight(1).width('100%').cachedCount(6).padding({ top: 6, bottom: 6 })
          .onSizeChange((oldSize: SizeOptions, newSize: SizeOptions) => {
            // Reserve a visible gutter; let ArkUI measure text and metadata intrinsically.
            this.messageListWidth = Number(newSize.width);
            if (this.stickToBottom && !this.focusedMessageId && !this.anchorId && !this.userScrolling) {
              const generation = this.pageGeneration, navigation = this.chatGeneration, chatId = this.selectedId;
              setTimeout(() => {
                if (generation === this.pageGeneration && navigation === this.chatGeneration && this.selectedId === chatId &&
                  this.stickToBottom && !this.userScrolling && !this.viewing && !this.reactionOpen && !this.pinnedListOpen) this.messageScroller.scrollEdge(Edge.Bottom);
              }, 50);
            }
          })
          .onWillScroll((offset: number, state: ScrollState, source: ScrollSource) => {
            if ([ScrollSource.DRAG, ScrollSource.FLING, ScrollSource.OTHER_USER_INPUT, ScrollSource.SCROLL_BAR, ScrollSource.SCROLL_BAR_FLING].includes(source)) this.userScrolling = true;
          })
          .onScrollStop(() => { if (this.userScrolling) { this.stickToBottom = this.atBottom; this.userScrolling = false; } })
          .onScrollIndex((start: number, end: number) => {
            this.firstVisible = start;
            this.atBottom = end >= this.messages.totalCount() - 1;
            if (this.userScrolling) this.stickToBottom = this.atBottom;
            this.showLatest = !this.atBottom || this.focusedMessageId > 0;
            if (!AppSession.visible) return;
            const ids: number[] = [];
            for (let index = start; index <= end && index < this.messages.totalCount(); index++) {
              if (index >= 0) ids.push(...albumVisibleIds([this.messages.getData(index)]));
            }
            this.service?.markVisible(ids);
            const visibleMessages: MessageSummary[] = [];
            for (let index = start; index <= end && index < this.messages.totalCount(); index++) {
              if (index >= 0) visibleMessages.push(...this.messages.getData(index).albumMembers);
            }
            this.service?.social.hydrateMessages(visibleMessages).catch(() => {});
          })
        if (!this.messageCount && !this.historyLoading) { Text('还没有消息').fontSize(13).fontColor('#8996A7').padding(16) }
        if (this.showLatest || this.focusedMessageId || this.latestBusy) {
          Button(this.latestBusy ? '定位中…' : this.selectedUnread ? `返回最新 · ${this.selectedUnread} 未读` : '返回最新消息')
            .id('return-latest-messages').fontSize(12).height(36).margin({ top: 4, bottom: 4 }).fontColor('#187CFF').backgroundColor('#CCE0EDFE')
            .enabled(!this.latestBusy).onClick(() => this.latestMessages())
        }
        if (!this.selectionChatId) {
        if (this.composerErrorText()) {
          Row({ space: 6 }) {
            Text(this.composerErrorText()).fontSize(11).fontColor('#B44739').layoutWeight(1)
            if (this.compose.syncError && this.compose.supported) {
              Button('重试保存草稿').fontSize(11).onClick(async () => {
                try { await this.service?.composer.saveDraft(); } catch (error) { this.report(error as Error); }
              })
            }
          }.width('100%').padding(8)
        }
        if (this.compose.conflict) {
          Column({ space: 6 }) {
            Text('其他设备更新了草稿，当前输入已保留。').fontSize(12).fontColor('#BB7038')
            Row({ space: 8 }) {
              Button('使用同步草稿').fontSize(12).onClick(() => { try { this.service?.composer.resolve(true); } catch (error) { this.report(error as Error); } })
              Button('保留当前草稿').fontSize(12).onClick(() => { try { this.service?.composer.resolve(false); } catch (error) { this.report(error as Error); } })
            }
          }.width('100%').padding(8)
        }
        if (this.compose.replyId || this.compose.editingId) {
          Row({ space: 8 }) {
            Column({ space: 3 }) {
              Text(this.compose.editingCaption ? '编辑媒体说明' : this.compose.editingId ? '编辑文字' : '回复消息').fontSize(12).fontColor('#187CFF')
              Text(this.compose.editingId ? this.compose.text : this.compose.replyLabel).fontSize(12).fontColor('#718298').maxLines(2)
            }.layoutWeight(1).alignItems(HorizontalAlign.Start)
            Button(this.compose.editingId ? '取消编辑' : '取消回复').fontSize(12).backgroundColor(Color.Transparent).fontColor('#187CFF').enabled(!this.compose.sending)
              .onClick(() => { if (this.compose.editingId) this.cancelEdit(); else this.service?.composer.cancelReply(); })
            if (this.compose.canPositionCaption) {
              Button(this.compose.captionAbove ? '说明移至下方' : '说明移至上方').id('caption-position').fontSize(12).enabled(!this.compose.sending)
                .onClick(() => this.service?.composer.positionCaption(!this.compose.captionAbove))
            }
          }.width('100%').padding(10).backgroundColor('#60E1EDFA')
        }
        this.formatToolbar()
        this.attachmentPicker()
        if (this.emojiOpen) { ComposerEmojiPanel({ localOnly: this.selectedKind === 'secret', chatId: this.selectedId, onPick: (emoji: string) => this.pickEmoji(emoji), onClose: () => { this.emojiOpen = false; } }) }
        Row({ space: 10 }) {
          Button('☺').id('composer-emoji-open').width(34).height(40).padding(0).fontSize(24).fontColor('#41638C').backgroundColor(Color.Transparent)
            .accessibilityText('选择表情').enabled((this.canSend || this.attachmentAllowed || !!this.compose.editingId) && this.compose.supported && !this.compose.conflict && !this.compose.sending)
            .onClick(() => this.toggleEmoji())
          if (!this.compose.editingId) {
            Button('+').id('composer-attachment-open').fontSize(22).fontColor('#187CFF').backgroundColor(Color.Transparent)
              .enabled((this.anyMediaAllowed || this.selectedKind === 'group' || this.selectedKind === 'supergroup') && this.compose.supported && !this.compose.conflict && !this.compose.sending && !this.attachmentBusy)
              .onClick(() => { this.composerController.stopEditing(); this.emojiOpen = false; this.attachmentMenu = !this.attachmentMenu; })
          }
          if (!this.compose.editingId && (this.selectedKind === 'group' || this.selectedKind === 'supergroup')) {
            Button('@').fontSize(18).fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(this.canSend && this.compose.supported && !this.compose.sending)
              .onClick(() => { this.openSocial('mention'); })
          }
          TextArea({ placeholder: this.compose.editingCaption ? '编辑说明（可留空，最多1024字）' : this.compose.editingId ? '编辑消息文字' : !this.compose.supported ? '草稿暂不可编辑' : this.compose.attachment ? '添加说明（可留空，最多1024字）' : !this.canSend ? this.sendReason :
            this.demo ? '发送一条演示消息' : '输入消息', text: this.compose.text,
            controller: this.composerController })
            .constraintSize({ minHeight: 46, maxHeight: 120 }).layoutWeight(1).backgroundColor('#50FFFFFF')
            .enabled((this.canSend || this.attachmentAllowed || !!this.compose.editingId) && !this.compose.sending && this.compose.supported)
            .onFocus(() => this.service?.activity.focus(this.selectedId, true))
            .onBlur(() => this.service?.activity.focus(this.selectedId, false))
            .onTextSelectionChange((start: number, end: number) => { this.selectionStart = start; this.selectionEnd = end; this.selectionText = this.compose.text; })
            .onChange((value: string) => {
              const changed = value !== this.compose.text; this.service?.composer.change(value);
              if (changed) this.formatOpen = false;
              if (changed) { this.service?.activity.focus(this.selectedId, true); this.service?.activity.typing(this.selectedId, !!value.trim() && !this.compose.editingId); }
            })
          Button(this.compose.sending ? '…' : this.compose.editingId ? '保存修改' : '发送').id('composer-send').height(46).backgroundColor('#4B7EE4')
            .enabled((this.compose.attachment ? this.attachmentAllowed : this.canSend || !!this.compose.editingId) && !this.compose.sending && !this.attachmentBusy && this.compose.supported && !this.compose.conflict &&
              (this.compose.text.trim().length > 0 || !!this.compose.attachment || this.compose.editingCaption === true)).onClick(() => this.send())
        }.padding(10).width('100%').attributeModifier(this.composerGlass).enabled(!this.historyBusyIds.includes(this.selectedId))
        }
      } else {
        Blank().layoutWeight(1)
        Text('选择一段对话').fontSize(26).fontWeight(FontWeight.Medium).fontColor('#344A65')
        Text('你的会话，会在这里展开').fontSize(14).fontColor('#8996A7').margin({ top: 10 })
        Blank().layoutWeight(1)
      }
    }.height('100%').layoutWeight(1).padding({ top: 10, bottom: 4, left: this.wide ? 10 : 8, right: 8 })
  }

  build() {
    if (!this.appLock.ready || this.appLock.locked || this.appLock.enabled && !this.privacy.canRevealProtected) {
      AppLockGate({ state: this.appLock, privacyReady: this.privacy.canRevealProtected, privacyError: this.privacy.error })
    } else {
    Stack() {
      AmbientBackdrop({ dark: this.viewing || this.windowDark })
      Stack() {
      Column() {
      this.incomingBanner()
      if (this.privacy.required && AppSession.content?.snapshot().required) {
        Row({ space: 8 }) {
          Text('当前内容已自动保护').id('screen-privacy-automatic').fontSize(11).fontColor('#718298')
          if (this.incomingCanOpen()) { Button('保护设置').id('screen-privacy-settings').fontSize(11).fontColor('#187CFF').backgroundColor(Color.Transparent).height(28).onClick(() => { this.settingsOpen = true; }) }
        }.padding(4)
      }
      if (this.connected && !this.musicOpen && !this.libraryOpen) { MusicPanel({ compact: true, onOpen: () => { this.musicOpen = true; } }) }
      Column() {
      if (this.ephemeralMessage) {
        EphemeralPhotoPanel({ chatId: this.ephemeralChat, messageId: this.ephemeralMessage, demo: this.demo,
          onClose: () => this.ephemeralMessage = 0, onBackHandler: (handler: (() => void) | undefined) => this.ephemeralBack = handler })
      } else if (this.albumChat && this.authState === 'authorizationStateReady') {
        AlbumComposerPanel({ chatId: this.albumChat, demo: this.demo, onClose: () => this.albumChat = 0,
          onBackHandler: (handler: (() => void) | undefined) => this.albumBack = handler })
      } else if (this.botChat && this.authState === 'authorizationStateReady') {
        BotInteractionsPanel({ chatId: this.botChat, messageId: this.botMessage, keyboard: this.botKeyboard, demo: this.demo, onClose: () => { this.botChat = 0; this.botKeyboard = false; this.botMessage = 0; },
          onFilled: () => this.noticeText = '命令已填入输入框，请确认后发送', onBackHandler: (handler: (() => void) | undefined) => this.botBack = handler })
      } else if (this.secretInfoChat && this.authState === 'authorizationStateReady') {
        SecretChatPanel({ chatId: this.secretInfoChat, demo: this.demo, onClose: () => this.secretInfoChat = 0,
          onBackHandler: (handler: (() => void) | undefined) => this.secretInfoBack = handler })
      } else if (this.profilesOpen) {
        AccountProfilesPanel({ connected: this.connected, onClose: () => this.profilesOpen = false,
          onPrepareSwitch: () => this.beforeProfileSwitch(),
          onSelected: () => { this.profilesOpen = false; this.readAccountCredentials(); },
          onBackHandler: (handler: (() => void) | undefined) => this.profilesBack = handler })
      } else if (this.notificationPreferencesChat && this.authState === 'authorizationStateReady') {
        NotificationPreferencesPanel({ chatId: this.notificationPreferencesChat, demo: this.demo,
          onClose: () => this.notificationPreferencesChat = 0,
          onBackHandler: (handler: (() => void) | undefined) => this.notificationPreferencesBack = handler })
      } else if (this.notificationInboxOpen && this.authState === 'authorizationStateReady') {
        NotificationInboxPanel({ demo: this.demo, onClose: () => this.notificationInboxOpen = false,
          onBackHandler: (handler: (() => void) | undefined) => this.notificationInboxBack = handler,
          onSelect: async (groupId: number, chatId: number) => {
            const service = this.service;
            if (!service || service !== AppSession.current || !AppSession.visible || service.auth.state !== 'authorizationStateReady' || !service.notificationGroups.snapshot().groups.some(group => group.id === groupId && group.chatId === chatId && ['messages', 'mentions'].includes(group.kind))) throw new Error('提醒来源已变化');
            await service.searchChat(chatId);
            const chat = service.store.getChat(chatId);
            if (!chat || service !== this.service || service !== AppSession.current || !AppSession.visible || service.auth.state !== 'authorizationStateReady' || !service.notificationGroups.snapshot().groups.some(group => group.id === groupId && group.chatId === chatId && ['messages', 'mentions'].includes(group.kind))) throw new Error('提醒来源已变化');
            await this.selectChat(chat); if (service === this.service) this.notificationInboxOpen = false;
          } })
      } else if (this.scheduledChat && this.authState === 'authorizationStateReady') {
        ScheduledMessagesPanel({ chatId: this.scheduledChat, demo: this.demo, canCreate: !this.selectedForum && (this.selectedKind === 'group' || this.selectedKind === 'supergroup'), onClose: () => this.scheduledChat = 0, onBackHandler: (handler: (() => void) | undefined) => this.scheduledBack = handler })
      } else if (this.foldersOpen && this.authState === 'authorizationStateReady') {
        ChatFoldersPanel({ demo: this.demo, initialFolderId: this.folderInitialId, initialQuery: this.folderInitialQuery,
          onClose: () => { this.scheduledChat = 0; this.foldersOpen = false; this.clearFolderReturn(); },
          onBackHandler: (handler: (() => void) | undefined) => { this.foldersBack = handler; },
          onSelect: async (chatId: number, folderId: number, query: string) => {
            const service = this.service, chat = service?.store.getChat(chatId);
            if (!service || service !== AppSession.current || !chat) throw new Error('会话不可用');
            this.folderReturnId = folderId; this.folderReturnQuery = query; this.folderReturnChatId = chatId; this.folderReturnOwner = service;
            await this.selectChat(chat, 0, true); if (service === this.service) { this.scheduledChat = 0; this.foldersOpen = false; }
          } })
      } else if (this.commentsPost && this.authState === 'authorizationStateReady') {
        ChannelCommentsPanel({ channelId: this.commentsChannel, postId: this.commentsPost, demo: this.demo,
          onClose: () => this.commentsPost = 0,
          onBackHandler: (handler: (() => void) | undefined) => this.commentsBack = handler,
          onSelect: async (message: MessageSummary) => {
            const service = this.service;
            if (!service || service !== AppSession.current || !AppSession.visible) throw new Error('连接已变化');
            await service.searchChat(message.chatId);
            const chat = service.store.getChat(message.chatId);
            if (!chat || service !== this.service || service !== AppSession.current || !AppSession.visible) throw new Error('会话不可用');
            await this.selectChat(chat, message.id);
            if (service === this.service) this.commentsPost = 0;
          } })
      } else if (this.pollVotersMessage) {
        PollVotersPanel({ chatId: this.pollVotersChat, messageId: this.pollVotersMessage, demo: this.demo, onClose: () => this.pollVotersMessage = 0,
          onUser: (userId: number) => { this.pollVotersMessage = 0; this.openSocial('profile', userId); },
          onBackHandler: (handler: (() => void) | undefined) => this.pollVotersBack = handler })
      } else if (this.pollCreateChat) {
        PollCreationPanel({ chatId: this.pollCreateChat, demo: this.demo, onClose: () => this.pollCreateChat = 0,
          onBackHandler: (handler: (() => void) | undefined) => this.pollCreateBack = handler })
      } else if (this.pollCloseMessage) {
        PollClosePanel({ chatId: this.pollCloseChat, messageId: this.pollCloseMessage, demo: this.demo, onClose: () => this.pollCloseMessage = 0,
          onBackHandler: (handler: (() => void) | undefined) => this.pollCloseBack = handler })
      } else if (this.pollVoteMessage) {
        PollVotePanel({ chatId: this.pollVoteChat, messageId: this.pollVoteMessage, demo: this.demo, onClose: () => this.pollVoteMessage = 0,
          onBackHandler: (handler: (() => void) | undefined) => this.pollVoteBack = handler })
      } else if (this.voiceRecordChat) {
        VoiceRecorderPanel({ chatId: this.voiceRecordChat, demo: this.demo, onClose: () => { this.voiceRecordChat = 0; },
          onBackHandler: (handler: (() => void) | undefined) => { this.voiceRecordBack = handler; },
          onUse: (file: OutgoingAttachment) => { this.useVoiceRecording(file); } })
      } else if (this.topicsOpen) {
        ForumTopicsPanel({ chatId: this.selectedId, demo: this.demo, onClose: () => { this.botChat = 0; this.botKeyboard = false; this.botMessage = 0; this.albumChat = 0; this.ephemeralMessage = 0; this.secretInfoChat = 0; this.commentsPost = 0; this.topicsOpen = false; this.pollVoteMessage = 0; this.pollCloseMessage = 0; this.pollCreateChat = 0; this.pollVotersMessage = 0; },
          onBackHandler: (handler: (() => void) | undefined) => { this.topicsBack = handler; } })
      } else if (this.musicOpen) {
        MusicPanel({ onClose: () => { this.musicOpen = false; } })
      } else if (this.libraryOpen) {
        SharedMediaPanel({ chatId: this.selectedId, chatTitle: this.selectedTitle, demo: this.demo,
          onClose: () => { this.libraryOpen = false; }, onBackHandler: (handler: (() => void) | undefined) => { this.libraryBack = handler; },
          onSelect: async (message: MessageSummary) => {
            const service = this.service, chat = service?.store.getChat(message.chatId);
            if (!service || !chat) throw new Error('会话不可用');
            await this.selectChat(chat, message.id);
            if (service === this.service) this.libraryOpen = false;
          }
        })
      } else if (this.reactionOpen) {
        ReactionPanel({ chatId: this.reactionChatId, messageId: this.reactionMessageId, demo: this.demo,
          startWithMembers: this.reactionStartMembers, filterEmoji: this.reactionFilterEmoji, onBackHandler: (handler: (() => void) | undefined) => { this.reactionBack = handler; },
          onClose: () => this.closeReactions(), onBusyChange: (value: boolean) => { this.reactionOpening = value; },
          onSelect: (emoji: string, chosen: boolean) => this.changeReaction(this.reactionChatId, this.reactionMessageId, emoji, chosen)
        })
      } else if (this.pinnedListOpen) {
        PinnedMessagesPanel({ chatId: this.selectedId, chatTitle: this.selectedTitle, demo: this.demo,
          onClose: () => { this.pinnedListOpen = false; this.pinnedOpening = false; }, onBusyChange: (value: boolean) => { this.pinnedOpening = value; },
          onSelect: async (message: MessageSummary) => {
            const service = this.service, chat = service?.store.getChat(message.chatId); if (!service || !chat) throw new Error('会话不可用');
            await this.selectChat(chat, message.id); if (service === this.service) { this.pinnedListOpen = false; this.pinnedOpening = false; }
          }
        })
      } else if (this.searchOpen) {
        SearchPanel({ chatId: this.searchScopeId, chatTitle: this.selectedTitle, demo: this.demo,
          onBackHandler: (handler: (() => void) | undefined) => { this.searchBack = handler; },
          onClose: () => { this.searchOpen = false; }, onBusyChange: (busy: boolean) => { this.searchOpening = busy; },
          onOpenChat: async (chat: ChatSummary, notice: string) => {
            const service = this.service; if (!service) throw new Error('连接已关闭');
            await this.selectChat(chat);
            if (service === this.service) {
              this.searchOpen = false; this.searchOpening = false;
              if (this.selectedId === chat.id) this.noticeText = notice;
            }
          },
          onSelect: async (message: MessageSummary) => {
            const service = this.service;
            if (!service) throw new Error('连接已关闭');
            await service.searchChat(message.chatId);
            const chat = service.store.getChat(message.chatId);
            if (!chat || service !== this.service) throw new Error('会话不可用');
            await this.selectChat(chat, message.id);
            if (service === this.service) { this.searchOpen = false; this.searchOpening = false; }
          }
        })
      } else if (this.incomingKind === 'notification') {
        Column() {
          Column({ space: 16 }) {
            LoadingProgress().width(36).height(36).accessibilityText('正在核对消息提醒')
            Text('正在核对消息提醒…').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650')
            Text('确认当前账号和消息来源后打开会话').fontSize(14).fontColor('#718298').textAlign(TextAlign.Center)
            Button('取消查看').id('notification-click-cancel').width('100%').height(46)
              .fontColor('#187CFF').backgroundColor('#70E9F0FA').onClick(() => this.closeIncoming())
          }.width('100%').constraintSize({ maxWidth: 440 }).padding(24).attributeModifier(this.welcomeGlass)
        }.width('100%').height('100%').padding(24).justifyContent(FlexAlign.Center)
      } else if (this.incomingKind === 'proxy') {
        ProxyImportPanel({ demo: this.demo, initialLink: this.incomingUri, onConsumed: () => { this.incomingUri = ''; },
          onBusyChange: (value: boolean) => { this.incomingBusy = value; },
          onClose: () => this.closeIncoming(), onSaved: () => { this.closeIncoming(); this.noticeText = '代理已导入，可到设置查看状态'; }
        })
      } else if (this.incomingKind === 'message') {
        MessageLinkPanel({ initialLink: this.incomingUri, demo: this.demo, onConsumed: () => { this.incomingUri = ''; },
          onBusyChange: (value: boolean) => { this.incomingBusy = value; }, onClose: () => this.closeIncoming(),
          onBackHandler: (handler: (() => void) | undefined) => { this.socialBack = handler; },
          onOpen: async (chat: ChatSummary, messageId: number) => { this.closeIncoming(); await this.selectChat(chat, messageId); } })
      } else if (this.incomingKind === 'social') {
        SocialPanel({ mode: 'link', initialLink: this.incomingUri, demo: this.demo,
          onBackHandler: (handler: (() => void) | undefined) => { this.socialBack = handler; },
          onConsumed: () => { this.incomingUri = ''; }, onBusyChange: (value: boolean) => { this.incomingBusy = value; },
          onClose: () => this.closeIncoming(),
          onChat: (chat: ChatSummary, notice: string) => { this.closeIncoming(); this.selectChat(chat).then(() => { if (this.selectedId === chat.id) this.noticeText = notice; }); }
        })
      } else if (this.settingsOpen) {
        SettingsPanel({ onProfiles: () => { this.settingsOpen = false; this.profilesOpen = true; }, demo: this.demo, connected: this.connected, authorized: this.authState === 'authorizationStateReady', connection: this.status, autoScroll: this.autoScroll,
          onDisconnect: async () => { await this.disconnect(); },
          onBackHandler: (handler: (() => void) | undefined) => { this.settingsBack = handler; },
          attachments: this.attachmentFiles, onClose: () => { this.settingsOpen = false; this.refresh(); },
          onSave: async (value: boolean) => {
            if (!this.localSettings) throw new Error('设置不可用');
            await this.localSettings.save({ autoScroll: value }); if (this.active) this.autoScroll = value;
          }
        })
      } else if (this.socialMode) {
        SocialPanel({ mode: this.socialMode, chatId: this.selectedId, userId: this.socialUserId, demo: this.demo,
          onMessage: async (chat: ChatSummary, messageId: number) => { this.closeSocial(false); await this.selectChat(chat, messageId); },
          onBackHandler: (handler: (() => void) | undefined) => { this.socialBack = handler; },
          onClose: () => { this.closeSocial(); this.refresh(); },
          onChat: (chat: ChatSummary, notice: string) => {
            this.closeSocial(false);
            this.selectChat(chat).then(() => { if (this.selectedId === chat.id) this.noticeText = notice; });
          },
          onMention: (user: UserSummary) => { this.service?.composer.mention(user); this.closeSocial(); },
          onLeft: () => { this.closeSocial(false); ++this.chatGeneration; this.service?.closeChat(); this.selectedId = 0; this.refresh(); }
        })
      } else if (this.viewing) {
        MediaViewer({ media: this.previewMedia, onClose: () => { this.closeMedia(); } })
      } else if (!this.connected) { this.welcome() }
      else if (this.authState !== 'authorizationStateReady') {
        Blank().layoutWeight(1)
        this.authorization()
        Blank().layoutWeight(1)
      } else {
        Row() {
          if (this.wide || !this.selectedId) { this.chatList() }
          if (this.wide || this.selectedId) { this.conversation() }
        }.width('100%').height('100%')
      }
      }.width('100%').layoutWeight(1)
      }.width('100%').height('100%')
        .padding({ top: this.safeTop, bottom: this.safeBottom, left: this.safeLeft, right: this.safeRight })
      if (this.actionMode) { this.actionsSheet() }
      }.width('100%').height('100%').visibility(this.privacy.required && !this.privacy.canRevealProtected ? Visibility.Hidden : Visibility.Visible)
      if (this.privacy.required && !this.privacy.canRevealProtected) {
        Column({ space: 18 }) {
          Text('屏幕隐私保护').id('screen-privacy-gate').fontSize(24).fontWeight(FontWeight.Medium).fontColor('#233650')
          Text(this.privacy.error || '正在确认系统窗口保护，页面内容暂时隐藏').id('screen-privacy-gate-status').fontSize(14).fontColor('#63758C')
          if (this.privacy.busy) { LoadingProgress().width(32).height(32) }
          Button('重试开启保护').id('screen-privacy-retry').enabled(!this.privacy.busy).onClick(() => AppSession.privacy.retry())
          Button('取消本次开启').id('screen-privacy-cancel').onClick(() => AppSession.privacy.release('manual'))
          if (AppSession.content?.snapshot().required) {
            Text('当前内容需要保护，关闭手动开关不会解除保护。').fontSize(12).fontColor('#63758C')
            Button('返回安全页面').id('screen-privacy-safe-return').onClick(() => this.leaveProtectedContent())
          }
        }.padding(28).constraintSize({ maxWidth: 540 }).borderRadius(28).backgroundColor('#EFFFFFFF')
      }
    }.width('100%').height('100%')
      .onSizeChange((oldSize: SizeOptions, newSize: SizeOptions) => {
        this.wide = Number(newSize.width) - this.safeLeft - this.safeRight >= 720;
      })
    }
  }
}

