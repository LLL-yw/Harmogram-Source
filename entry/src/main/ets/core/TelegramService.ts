import { SavedNotificationSounds } from './SavedNotificationSounds';
import { LoginRegistration } from './LoginRegistration';
import { PasswordSettings } from './PasswordSettings';
import { PhoneNumberChange } from './PhoneNumberChange';
import { ChannelComments } from './ChannelComments';
import { SecretChats } from './SecretChats';
import { EphemeralPhotos } from './EphemeralPhotos';
import { AlbumComposer } from './AlbumComposer';
import { BotInteractions } from './BotInteractions';
import { LoginPasswordRecovery } from './LoginPasswordRecovery';
import { PreparedNotificationSounds } from './PreparedNotificationSounds';
import type { PreparedSoundStorage } from './PreparedNotificationSounds';
import type { NotificationSoundByteReader } from './NotificationPcmWav';
import {FirstInviteRecovery} from './FirstInviteRecovery';
import {FirstInviteSubmissionGuard} from './FirstInviteSubmissionGuard';
import {FirstInviteSubmissionJournal} from './FirstInviteSubmissionJournal';
import {FolderFirstInviteCreation} from './FolderFirstInviteCreation';
import {SavedAnimationSending} from './SavedAnimationSending';
import {SavedAnimationAddition} from './SavedAnimationAddition';
import {SavedAnimationRemoval} from './SavedAnimationRemoval';
import { SavedAnimations } from './SavedAnimations';
import { FolderInviteAssociations } from './FolderInviteAssociations';
import { FolderInviteCreation } from './FolderInviteCreation';
import { FolderInviteRevocation } from './FolderInviteRevocation';
import { FolderInviteRenaming } from './FolderInviteRenaming';
import { FolderInviteLinks } from './FolderInviteLinks';
import { asObject, numberValue, textValue } from './Models';
import { validateApiCredentials } from './LoginPreparation';
import { LoginParameters } from './LoginParameters';
import type { AuthStatus, ClientConfig, HistoryStatus, MessageSummary, TdObject } from './Models';
import { ChatStore } from './ChatStore';
import { isScheduledMessage } from './MessageSchedule';
import { ChatFolders } from './ChatFolders';
import { FolderFixedChats } from './FolderFixedChats';
import { FolderFixedEditing } from './FolderFixedEditing';
import { FolderFixedAdding } from './FolderFixedAdding';
import { ScheduledMessages } from './ScheduledMessages';
import { ScheduledCancellation } from './ScheduledCancellation';
import { ScheduledRescheduling } from './ScheduledRescheduling';
import { ScheduledTextCreation } from './ScheduledTextCreation';
import { ScheduledSubmissionJournal } from './ScheduledSubmissionJournal';
import { FolderRename } from './FolderRename';
import { FolderCreation } from './FolderCreation';
import { FolderStateRules } from './FolderStateRules';
import { FolderTypeRules } from './FolderTypeRules';
import { FolderOrdering } from './FolderOrdering';
import { FolderDeletion } from './FolderDeletion';
import { FolderSubmissionJournal } from './FolderSubmissionJournal';
import { PollVoting } from './PollVoting';
import { PollClosing } from './PollClosing';
import { PollCreation } from './PollCreation';
import { PollSubmissionJournal } from './PollSubmissionJournal';
import { PollVoters } from './PollVoters';
import { TdClient, TdError } from './TdClient';
import { MediaDownloads } from './MediaDownloads';
import { SocialService } from './SocialService';
import { MessageActions } from './MessageActions';
import { MessageSender, mentionEntities } from './MessageSender';
import { DraftService } from './DraftService';
import type { ChatDraft } from './DraftService';
import { ComposerController } from './ComposerController';
import type { MentionRange } from './SocialModels';
import type { OutgoingAttachment, AttachmentStorage } from './OutgoingAttachment';
import { ProxyService } from './ProxyService';
import { MessageSearch } from './MessageSearch';
import { ChatDiscovery } from './ChatDiscovery';
import { SharedMedia } from './SharedMedia';
import { StorageService } from './StorageService';
import { ChatPins } from './ChatPins';
import { ChatUnread } from './ChatUnread';
import { ChatNotifications } from './ChatNotifications';
import { NotificationGroups } from './NotificationGroups';
import { NotificationGroupSettings } from './NotificationGroupSettings';
import { NotificationScopes } from './NotificationScopes';
import { NotificationPreferences } from './NotificationPreferences';
import { NotificationDeliverySource } from './NotificationDeliverySource';
import { DemoNotificationTrigger } from './DemoNotificationTrigger';
import type { DemoNotificationTimer } from './DemoNotificationTrigger';
import { ChatArchive } from './ChatArchive';
import { ChatBulkRead } from './ChatBulkRead';
import { ChatHistoryActions } from './ChatHistoryActions';
import { MessagePins } from './MessagePins';
import { MessageReactions } from './MessageReactions';
import { ReactionMembers } from './ReactionMembers';
import { MessageSelection } from './MessageSelection';
import { ChatActivity } from './ChatActivity';
import { ContentExports } from './ContentExports';
import { MediaTimeLinks } from './MediaTimeLinks';
import { ServiceMessages } from './ServiceMessages';
import { AccountDevices } from './AccountDevices';
import { SelfProfile } from './SelfProfile';
import { MessageBlocking } from './MessageBlocking';
import { PeerProfiles } from './PeerProfiles';
import { PhonePrivacy } from './PhonePrivacy';
import { LoginCodes } from './LoginCodes';
import { AccountLogout } from './AccountLogout';
import { MessageDeepLinks } from './MessageDeepLinks';
import { ForumReader } from './ForumReader';
import { ForumTopics } from './ForumTopics';
import { TopicComposer } from './TopicComposer';
import { ForumTopicManager } from './ForumTopicManager';
import { ForumTopicReads } from './ForumTopicReads';
import { SearchIdentities } from './SearchIdentities';
import { SearchSenders } from './SearchSenders';
import { VoiceReceipts } from './VoiceReceipts';

export class TelegramService {
  get synthetic(): boolean { return this.client.synthetic; }
  readonly store: ChatStore;
  readonly folders: ChatFolders;
  readonly savedAnimations: SavedAnimations;
  readonly savedAnimationRemoval: SavedAnimationRemoval;
  readonly savedAnimationAddition: SavedAnimationAddition;
  readonly savedAnimationSending: SavedAnimationSending;
  readonly folderInviteAssociations: FolderInviteAssociations;
  readonly firstInviteRecovery:FirstInviteRecovery|undefined;
  readonly firstInviteProtection:FirstInviteSubmissionGuard|undefined;
  readonly folderFirstInviteCreation: FolderFirstInviteCreation;
  readonly folderInviteCreation: FolderInviteCreation;
  readonly folderInviteRevocation: FolderInviteRevocation;
  readonly folderInviteRenaming: FolderInviteRenaming;
  readonly folderInvites: FolderInviteLinks;
  readonly folderFixed: FolderFixedChats;
  readonly folderFixedEditing: FolderFixedEditing;
  readonly folderFixedAdding: FolderFixedAdding;
  readonly scheduled: ScheduledMessages;
  readonly scheduledCancellation: ScheduledCancellation;
  readonly scheduledRescheduling: ScheduledRescheduling;
  readonly scheduledTextCreation: ScheduledTextCreation;
  readonly folderRename: FolderRename;
  readonly folderCreation: FolderCreation;
  readonly folderStateRules: FolderStateRules;
  readonly folderTypeRules: FolderTypeRules;
  readonly folderOrdering: FolderOrdering;
  readonly folderDeletion: FolderDeletion;
  readonly downloads: MediaDownloads;
  readonly social: SocialService;
  readonly secretChats: SecretChats;
  readonly ephemeralPhotos: EphemeralPhotos;
  readonly actions: MessageActions;
  readonly sender: MessageSender;
  readonly albums: AlbumComposer;
  readonly bots: BotInteractions;
  readonly comments: ChannelComments;
  readonly drafts: DraftService;
  readonly composer: ComposerController;
  readonly proxies: ProxyService;
  readonly search: MessageSearch;
  readonly discovery: ChatDiscovery;
  readonly library: SharedMedia;
  readonly cache: StorageService;
  readonly pins: ChatPins;
  readonly unread: ChatUnread;
  readonly notifications: ChatNotifications;
  readonly notificationGroups = new NotificationGroups();
  readonly notificationGroupSettings: NotificationGroupSettings;
  readonly savedNotificationSounds: SavedNotificationSounds;
  readonly registration: LoginRegistration;
  readonly passwordSettings: PasswordSettings;
  readonly phoneNumberChange: PhoneNumberChange;
  readonly loginPasswordRecovery: LoginPasswordRecovery;
  readonly preparedNotificationSounds: PreparedNotificationSounds | undefined;
  readonly notificationScopes: NotificationScopes;
  readonly notificationPreferences: NotificationPreferences;
  readonly notificationDeliverySource: NotificationDeliverySource;
  readonly demoNotifications: DemoNotificationTrigger;
  readonly archive: ChatArchive;
  readonly bulkRead: ChatBulkRead;
  readonly historyActions: ChatHistoryActions;
  readonly messagePins: MessagePins;
  readonly reactions: MessageReactions;
  readonly reactionMembers: ReactionMembers;
  readonly selection: MessageSelection;
  readonly activity: ChatActivity;
  readonly exports: ContentExports;
  readonly mediaLinks: MediaTimeLinks;
  readonly serviceMessages: ServiceMessages;
  readonly devices: AccountDevices;
  readonly profile: SelfProfile;
  readonly blocking: MessageBlocking;
  readonly peers: PeerProfiles;
  readonly phonePrivacy: PhonePrivacy;
  readonly loginCodes: LoginCodes;
  readonly loginParameters: LoginParameters;
  readonly logout: AccountLogout;
  readonly links: MessageDeepLinks;
  readonly forum: ForumReader;
  readonly topics: ForumTopics;
  readonly topicComposer: TopicComposer;
  readonly topicManager: ForumTopicManager;
  readonly topicReads: ForumTopicReads;
  readonly searchIdentities: SearchIdentities;
  readonly senderChoices: SearchSenders;
  readonly voiceReceipts: VoiceReceipts;
  readonly pollVoting: PollVoting;
  readonly pollClosing: PollClosing;
  readonly pollCreation: PollCreation;
  readonly pollVoters: PollVoters;
  private authRefreshFlight: Promise<void> | undefined;
  private accountFrozen: boolean = false;
  private client: TdClient;
  private config: ClientConfig;
  private listeners = new Set<() => void>();
  private unsubscribe: (() => void) | undefined;
  private generation: number = 0;
  private authorizationRevision: number = 0;
  private navigation: number = 0;
  private activeChatId: number = 0;
  private cursor: number = 0;
  private historyFlight: Promise<void> | undefined;
  private latestFlight: Promise<void> | undefined;
  private chatsFlight: Promise<void> | undefined;
  private viewed = new Set<number>();
  private viewTimer: ReturnType<typeof setTimeout> | undefined;
  private visible: boolean = true;
  private phase: string = 'idle';
  private startFlight: Promise<void> | undefined;
  private stopFlight: Promise<void> | undefined;
  auth: AuthStatus = { state: 'idle', hint: '连接 Telegram', link: '' };
  history: HistoryStatus = { loading: false, exhausted: false, limited: false };
  connection: string = '未连接';
  error: string = '';
  chatsExhausted: boolean = false;
  chatsLoading: boolean = false;

  constructor(client: TdClient, config: ClientConfig, store: ChatStore = new ChatStore(), storage?: AttachmentStorage, pollJournal?: PollSubmissionJournal, folderJournal?: FolderSubmissionJournal, scheduledJournal?: ScheduledSubmissionJournal,firstInviteJournal?:FirstInviteSubmissionJournal, notificationNow?: () => number, demoNotificationTimer?: DemoNotificationTimer, soundByteReader?: NotificationSoundByteReader, preparedSoundStorage?: PreparedSoundStorage, ephemeralProtection: () => boolean = () => false) {
    this.client = client;
    this.config = config;
    this.ephemeralPhotos = new EphemeralPhotos(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible, ephemeralProtection, notificationNow);
    this.ephemeralPhotos.subscribe(() => this.changed());
    this.passwordSettings = new PasswordSettings(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.passwordSettings.subscribe(() => this.changed());
    this.phoneNumberChange = new PhoneNumberChange(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.phoneNumberChange.subscribe(() => this.changed());
    this.loginPasswordRecovery = new LoginPasswordRecovery(client, () => !this.accountFrozen && this.visible &&
      (this.phase === 'starting' || this.phase === 'running'), state => this.authorization(state));
    this.loginPasswordRecovery.subscribe(() => this.changed());
    this.registration = new LoginRegistration(client, () => !this.accountFrozen && this.visible &&
      (this.phase === 'starting' || this.phase === 'running'), state => this.authorization(state));
    this.registration.subscribe(() => this.changed());
    this.loginParameters = new LoginParameters(client, config, state => this.authorization(state),
      () => !this.accountFrozen && (this.phase === 'starting' || this.phase === 'running'));
    this.loginParameters.subscribe(() => this.changed());
    this.store = store;
    this.savedAnimationAddition = new SavedAnimationAddition(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.savedAnimationRemoval = new SavedAnimationRemoval(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.savedAnimations = new SavedAnimations(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.folders = new ChatFolders(client, store, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.folderInviteAssociations = new FolderInviteAssociations(client, this.folders, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible && !this.folderFirstInviteCreation?.blocksOtherWrites());
    this.folderInviteCreation = new FolderInviteCreation(client, this.folders, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible && !this.folderFirstInviteCreation?.blocksOtherWrites());
    this.folderInviteRevocation = new FolderInviteRevocation(client, this.folders, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible && !this.folderFirstInviteCreation?.blocksOtherWrites());
    this.folderInviteRenaming = new FolderInviteRenaming(client, this.folders, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible && !this.folderFirstInviteCreation?.blocksOtherWrites());
    this.firstInviteProtection=firstInviteJournal?new FirstInviteSubmissionGuard(client,firstInviteJournal,()=>this.auth.state==='authorizationStateReady'&&!this.accountFrozen&&this.visible):undefined;
    this.firstInviteProtection?.subscribe(()=>this.changed());
    this.folderFirstInviteCreation = new FolderFirstInviteCreation(client, this.folders, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible && !this.folderInviteCreation.snapshot().busy && !this.folderInviteAssociations.snapshot().busy && !this.folderInviteRevocation.snapshot().busy && !this.folderInviteRenaming.snapshot().busy,Date.now,this.firstInviteProtection);
    this.firstInviteRecovery=this.firstInviteProtection?new FirstInviteRecovery(client,this.folders,this.firstInviteProtection,()=>this.auth.state==='authorizationStateReady'&&!this.accountFrozen&&this.visible&&!this.folderFirstInviteCreation.hasSubmissionFlight()&&!this.folderInviteCreation.snapshot().busy&&!this.folderInviteAssociations.snapshot().busy&&!this.folderInviteRevocation.snapshot().busy&&!this.folderInviteRenaming.snapshot().busy):undefined;
    this.folderInvites = new FolderInviteLinks(client, this.folders, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.folderFixed = new FolderFixedChats(client, this.folders, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.folderFixedEditing = new FolderFixedEditing(client, this.folders, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.folderFixedAdding = new FolderFixedAdding(client, this.folders, store, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.scheduled = new ScheduledMessages(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.scheduledCancellation = new ScheduledCancellation(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.scheduledTextCreation = new ScheduledTextCreation(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible, scheduledJournal);
    this.scheduledRescheduling = new ScheduledRescheduling(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.folderRename = new FolderRename(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.folderCreation = new FolderCreation(client, this.folders, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible, folderJournal);
    this.folderStateRules = new FolderStateRules(client, this.folders, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.folderTypeRules = new FolderTypeRules(client, this.folders, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.folderOrdering = new FolderOrdering(client, this.folders, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.folderDeletion = new FolderDeletion(client, this.folders, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.downloads = new MediaDownloads(client, store);
    this.secretChats = new SecretChats(client, store, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.secretChats.subscribe(() => this.changed());
    this.social = new SocialService(client, store, chatId => this.secretChats.canSend(chatId), chatId => this.secretChats.verify(chatId));
    this.actions = new MessageActions(client, store, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.exports = new ContentExports(client);
    this.mediaLinks = new MediaTimeLinks(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen);
    this.serviceMessages = new ServiceMessages(client, store);
    this.devices = new AccountDevices(client, () => this.auth.state === 'authorizationStateReady');
    this.profile = new SelfProfile(client, store, () => this.auth.state === 'authorizationStateReady');
    this.blocking = new MessageBlocking(client, store, () => this.auth.state === 'authorizationStateReady');
    this.peers = new PeerProfiles(client, store, () => this.auth.state === 'authorizationStateReady');
    this.phonePrivacy = new PhonePrivacy(client, () => this.auth.state === 'authorizationStateReady');
    this.loginCodes = new LoginCodes(client, state => this.authorization(state, true));
    this.loginCodes.subscribe(() => this.changed());
    this.logout = new AccountLogout(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen, () => this.freezeAccount());
    this.logout.subscribe(() => this.changed());
    this.links = new MessageDeepLinks(client, store, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen);
    this.forum = new ForumReader(client, store, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen);
    this.topics = new ForumTopics(client, store, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen);
    this.topicManager = new ForumTopicManager(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen);
    this.topicReads = new ForumTopicReads(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.searchIdentities = new SearchIdentities(client, store, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen);
    this.senderChoices = new SearchSenders(client, store, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen);
    this.voiceReceipts = new VoiceReceipts(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen);
    this.pollVoting = new PollVoting(client, store, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.pollClosing = new PollClosing(client, store, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.pollCreation = new PollCreation(client, store, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible, Date.now, pollJournal);
    this.pollVoters = new PollVoters(client, store, this.social, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.activity = new ChatActivity(client, store, chatId => this.auth.state === 'authorizationStateReady' && this.social.access(chatId).canSend, () => this.social.meId);
    this.activity.subscribe(() => this.changed());
    this.selection = new MessageSelection(client, store, this.actions); this.selection.subscribe(() => {
      const selection = this.selection.snapshot(); if (selection.chatId) this.activity.focus(selection.chatId, false); this.changed();
    });
    this.messagePins = new MessagePins(client, store, this.actions); this.messagePins.subscribe(() => this.changed());
    this.reactions = new MessageReactions(client, store);
    this.reactionMembers = new ReactionMembers(client, store, this.social);
    this.sender = new MessageSender(client, store, this.actions, this.social, storage);
    this.albums = new AlbumComposer(this.sender, store, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible, storage);
    this.albums.subscribe(() => this.changed());
    this.bots = new BotInteractions(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.bots.subscribe(() => this.changed());
    this.comments = new ChannelComments(client, store, this.social, this.sender, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.comments.subscribe(() => this.changed());
    this.savedAnimationSending = new SavedAnimationSending(client, this.sender, store, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.topicComposer = new TopicComposer(client, store, this.sender, chatId => this.social.access(chatId).canSend, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen, storage, (chatId, kind) => this.social.mediaAccess(chatId, kind).allowed);
    this.proxies = new ProxyService(client);
    this.search = new MessageSearch(client, store.polls);
    this.discovery = new ChatDiscovery(client, store);
    this.library = new SharedMedia(client, store);
    this.cache = new StorageService(client, this.downloads);
    this.pins = new ChatPins(client, store);
    this.unread = new ChatUnread(client, store);
    this.notifications = new ChatNotifications(client, store);
    this.notificationGroupSettings = new NotificationGroupSettings(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.notificationGroupSettings.subscribe(() => this.changed());
    this.preparedNotificationSounds = preparedSoundStorage ? new PreparedNotificationSounds(client, preparedSoundStorage, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen) : undefined;
    this.preparedNotificationSounds?.subscribe(() => this.changed());
    this.savedNotificationSounds = new SavedNotificationSounds(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible, this.downloads, soundByteReader, this.preparedNotificationSounds);
    this.savedNotificationSounds.subscribe(() => this.changed());
    this.notificationScopes = new NotificationScopes(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen, notificationNow);
    this.notificationScopes.subscribe(() => this.changed());
    this.notificationPreferences = new NotificationPreferences(client, this.notificationScopes, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen && this.visible);
    this.notificationPreferences.subscribe(() => this.changed());
    this.notificationDeliverySource = new NotificationDeliverySource(client, this.notificationGroups, this.notificationScopes, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen);
    this.demoNotifications = new DemoNotificationTrigger(client, () => this.auth.state === 'authorizationStateReady' && !this.accountFrozen, notificationNow, demoNotificationTimer);
    this.demoNotifications.subscribe(() => this.changed());
    this.notificationGroups.subscribe(() => this.changed());
    this.archive = new ChatArchive(client, store, () => this.changed());
    this.bulkRead = new ChatBulkRead(client, store);
    this.historyActions = new ChatHistoryActions(client,
      chatId => this.sender.inFlight(chatId) || this.store.listMessages(chatId).some(message => message.state === 'pending' || message.media?.file.uploading === true),
      chatId => { const draft = this.drafts.get(chatId); return draft.text || draft.replyId || draft.dirty || draft.conflict || !draft.supported || this.composer.hasAttachment(chatId) ? '请先清空并同步此会话的草稿及未发送附件，再移除会话' : ''; });
    this.drafts = new DraftService(client);
    this.composer = new ComposerController(this.drafts, {
      canQuote: chatId => ['private', 'group', 'supergroup', 'channel'].includes(this.store.getChat(chatId)?.kind || ''),
      send: (chatId, draft) => this.sendDraft(chatId, draft),
      editCaption: (chatId, messageId, text, entities, original, above, active) => this.actions.editCaption(chatId, messageId, text, entities, original, above, active),
      sendAttachment: (chatId, draft, file) => this.sendDraftAttachment(chatId, draft, file),
      edit: (chatId, messageId, text, entities) => this.actions.edit(chatId, messageId, text, entities)
    }, storage);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private changed(): void { this.listeners.forEach((listener) => listener()); }
  clearError(): void { this.error = ''; this.changed(); }
  private failed(error: unknown): void {
    this.error = error instanceof Error ? error.message : '操作失败，请重试';
    this.changed();
  }
  get mediaDirectory(): string { return this.config.filesDirectory; }

  start(): Promise<void> {
    if (this.phase === 'closed' || this.phase === 'stopping' || this.accountFrozen) return Promise.reject(new Error('此会话已关闭，请重新创建连接'));
    if (this.startFlight) return this.startFlight;
    if (this.phase === 'running') return Promise.resolve();
    this.phase = 'starting';
    const starting = this.initialize().then(() => { if (this.phase === 'starting') this.phase = 'running'; }).catch(error => {
      if (this.phase === 'starting') {
        this.links.stop();
        this.forum.stop();
        this.topics.stop();
        this.savedAnimationSending.close(); this.savedAnimationAddition.close(); this.savedAnimationRemoval.close(); this.savedAnimations.stop(); this.firstInviteRecovery?.stop(); this.firstInviteProtection?.stop(); this.folderFirstInviteCreation.stop(); this.folderInviteAssociations.stop(); this.folderInviteCreation.stop(); this.folderInviteRevocation.stop(); this.folderInviteRenaming.stop(); this.folderInvites.stop(); this.folderFixedAdding.stop(); this.folderFixedEditing.stop(); this.folderFixed.stop(); this.folderDeletion.stop(); this.folderOrdering.stop(); this.folderTypeRules.stop(); this.folderStateRules.stop(); this.folderCreation.stop(); this.folderRename.stop(); this.scheduledTextCreation.stop(); this.scheduledRescheduling.stop(); this.scheduledCancellation.stop(); this.scheduled.stop(); this.folders.stop(); this.pollVoters.stop(); this.pollCreation.stop(); this.pollClosing.stop(); this.pollVoting.stop(); this.voiceReceipts.stop(); this.senderChoices.stop(); this.searchIdentities.stop(); this.topicManager.stop(); this.topicReads.stop(); this.topicComposer.stop();
        this.phase = 'closed'; this.loginCodes.stop(); this.registration.stop(); this.passwordSettings.stop(); this.phoneNumberChange.stop(); this.loginPasswordRecovery.stop(); this.phonePrivacy.stop(); this.peers.stop(); this.blocking.stop(); this.profile.stop(); this.devices.stop(); this.serviceMessages.stop(); this.exports.stop(); this.mediaLinks.stop(); this.activity.stop(); this.selection.stop(); this.composer.stop(); this.drafts.stop(); this.secretChats.stop(); this.comments.stop(); this.sender.stop(); this.actions.stop(); this.social.stop(); this.downloads.stop();
        this.proxies.stop(); this.search.stop(); this.discovery.stop(); this.library.stop(); this.cache.stop(); this.pins.stop(); this.unread.stop(); this.notifications.stop(); this.notificationGroups.stop(); this.notificationGroupSettings.stop(); this.savedNotificationSounds.stop(); void this.preparedNotificationSounds?.stop(); this.notificationScopes.stop(); this.notificationPreferences.stop(); this.notificationDeliverySource.stop(); this.demoNotifications.stop(); this.archive.stop(); this.bulkRead.stop(); this.historyActions.stop(); this.messagePins.stop(); this.reactions.stop(); this.reactionMembers.stop();
      }
      throw error;
    })
      .finally(() => { if (this.startFlight === starting) this.startFlight = undefined; });
    this.startFlight = starting;
    return starting;
  }
  private async initialize(): Promise<void> {
    if (this.unsubscribe) return;
    validateApiCredentials(this.config.apiId, this.config.apiHash);
    if (!/^[A-Za-z0-9+/]{43}=$/.test(this.config.databaseEncryptionKey)) {
      throw new Error('数据库加密密钥必须是 32 字节的 Base64 值');
    }
    ++this.generation;
    const generation = this.generation;
    this.unsubscribe = this.client.subscribe((update) => this.update(update));
    try {
      const authorizationRevision = this.authorizationRevision;
      this.client.start();
      const state = await this.client.request('getAuthorizationState');
      if (generation === this.generation && authorizationRevision === this.authorizationRevision) this.authorization(state);
    } catch (error) {
      if (generation === this.generation) {
        this.loginParameters.stop();
        this.unsubscribe?.();
        this.unsubscribe = undefined;
        // Preserve the startup failure even if native cleanup also fails.
        await this.client.stop().catch(() => undefined);
      }
      throw error;
    }
  }

  private update(update: TdObject): void {
    if (this.accountFrozen && update['@type'] !== 'updateAuthorizationState') return;
    this.notificationGroups.apply(update);
    this.activity.apply(update);
    if (update['@type'] === 'updateAuthorizationState') this.authorization(asObject(update.authorization_state));
    else if (update['@type'] === 'updateDemoDownloadError') {
      this.store.patchFile(numberValue(update.file_id), { error: textValue(update.message, '演示下载失败，请重试'), downloading: false });
    }
    else if (update['@type'] === 'updateConnectionState') {
      const state = asObject(update.state)['@type'];
      const names: { [key: string]: string } = {
        connectionStateReady: '已连接', connectionStateConnecting: '连接中',
        connectionStateConnectingToProxy: '正在连接代理', connectionStateUpdating: '同步中',
        connectionStateWaitingForNetwork: '等待网络'
      };
      this.connection = names[state] || '连接中';
      this.changed();
    } else {
      this.drafts.apply(update);
      this.store.apply(update);
      if (['updateChatPermissions', 'updateBasicGroup', 'updateSupergroup', 'updateChatBlockList'].includes(update['@type'])) this.activity.refreshAccess();
      if (update['@type'] === 'updateNewMessage' && this.activeChatId === numberValue(asObject(update.message).chat_id)) {
        this.social.hydrateMessages(this.store.listMessages(this.activeChatId).slice(-10)).catch(() => undefined);
      }
    }
  }

  private authorization(state: TdObject, codesAlreadyApplied: boolean = false): void {
    const generation = this.generation;
    const type = state['@type'];
    if (!type) return;
    if (this.accountFrozen && !['authorizationStateLoggingOut', 'authorizationStateClosing', 'authorizationStateClosed'].includes(type)) return;
    ++this.authorizationRevision;
    if (!codesAlreadyApplied) this.loginCodes.observe(state);
    this.registration.observe(state);
    this.loginPasswordRecovery.observe(state);
    const transitioned = type !== this.auth.state;
    const hints: { [key: string]: string } = {
      authorizationStateWaitTdlibParameters: '初始化本地加密数据库',
      authorizationStateWaitPhoneNumber: '输入包含国家区号的手机号，例如 +86138…',
      authorizationStateWaitCode: '输入 Telegram 发来的验证码',
      authorizationStateWaitPassword: '输入两步验证密码',
      authorizationStateWaitEmailAddress: '输入登录邮箱',
      authorizationStateWaitEmailCode: '输入邮箱收到的验证码',
      authorizationStateWaitOtherDeviceConfirmation: '请在已登录的设备上打开下方链接确认',
      authorizationStateWaitRegistration: '填写姓名并核对 Telegram 注册条款',
      authorizationStateWaitPremiumPurchase: 'Telegram 要求付费验证，当前版本暂不支持该流程',
      authorizationStateReady: '登录成功', authorizationStateClosing: '正在关闭连接',
      authorizationStateLoggingOut: '正在退出账号', authorizationStateClosed: '连接已关闭'
    };
    this.auth = { state: type, hint: hints[type] || `当前版本尚不支持的登录状态：${type}`, link: textValue(state.link) };
    this.notificationGroups.setAuthorized(type === 'authorizationStateReady');
    if (type !== 'authorizationStateReady') this.notificationGroupSettings.suspend();
    if(type!=='authorizationStateReady'){this.firstInviteRecovery?.suspend(); this.firstInviteProtection?.suspend();}
    this.loginParameters.observe(state);
    this.logout.observe(type);
    if (transitioned && ['authorizationStateLoggingOut', 'authorizationStateClosing', 'authorizationStateClosed'].includes(type)) this.freezeAccount();
    this.drafts.setReady(type === 'authorizationStateReady');
    this.error = '';
    this.changed();
    // Same-state updates can carry a refreshed confirmation link. Only initialization
    // and first-ready side effects depend on a state transition.
    if (!transitioned) return;
    if (type === 'authorizationStateReady') {
      this.firstInviteProtection?.refresh().catch(()=>undefined);
      this.loadChats().catch((error) => { if (generation === this.generation) this.failed(error); });
      this.social.me().catch(() => undefined);
    }
  }

  async submitAuthorization(value: string): Promise<void> {
    if (this.accountFrozen) throw new Error('连接正在关闭，请重新连接');
    this.clearError();
    switch (this.auth.state) {
      case 'authorizationStateWaitPhoneNumber':
        if (!/^\+[1-9]\d{5,14}$/.test(value.trim())) throw new Error('请使用包含国家区号的手机号');
        await this.client.request('setAuthenticationPhoneNumber', { phone_number: value.trim(), settings: null }); break;
      case 'authorizationStateWaitCode':
        await this.loginCodes.submit(value); break;
      case 'authorizationStateWaitPassword':
        await this.client.request('checkAuthenticationPassword', { password: value }); break;
      case 'authorizationStateWaitEmailAddress':
        await this.client.request('setAuthenticationEmailAddress', { email_address: value.trim() }); break;
      case 'authorizationStateWaitEmailCode':
        await this.client.request('checkAuthenticationEmailCode', {
          code: { '@type': 'emailAddressAuthenticationCode', code: value.trim() }
        }); break;
      default: throw new Error('当前登录步骤无需输入，或暂未支持');
    }
  }

  refreshAuthorization(): Promise<void> {
    if (this.authRefreshFlight) return this.authRefreshFlight;
    if (this.accountFrozen || this.phase === 'closed' || this.phase === 'stopping') return Promise.reject(new Error('请关闭当前连接后重新连接'));
    if (this.auth.state === 'authorizationStateWaitCode') return this.loginCodes.refresh();
    if (this.auth.state === 'authorizationStateWaitRegistration') return this.registration.refresh();
    if (this.auth.state === 'authorizationStateWaitPassword') return this.loginPasswordRecovery.refresh(() => !this.accountFrozen && this.visible);
    const generation = this.generation, revision = this.authorizationRevision;
    const work = this.client.request('getAuthorizationState').then(state => {
      if (generation !== this.generation || revision !== this.authorizationRevision) return;
      if (!/^authorizationState[A-Za-z]+$/.test(state['@type'])) throw new Error('授权状态不可用');
      this.authorization(state);
    }).catch(() => { if (generation === this.generation) throw new Error('无法刷新登录状态，请检查连接后重试'); })
      .finally(() => { if (this.authRefreshFlight === work) this.authRefreshFlight = undefined; });
    this.authRefreshFlight = work; return work;
  }

  private freezeAccount(): void {
    this.bots.suspend();
    this.albums.suspend();
    this.ephemeralPhotos.suspend();
    this.loginParameters.stop();
    this.savedAnimationSending.close(); this.savedAnimationAddition.close(); this.savedAnimationRemoval.close(); this.savedAnimations.stop(); this.firstInviteRecovery?.stop(); this.firstInviteProtection?.stop(); this.folderFirstInviteCreation.stop(); this.folderInviteAssociations.stop(); this.folderInviteCreation.stop(); this.folderInviteRevocation.stop(); this.folderInviteRenaming.stop(); this.folderInvites.stop(); this.folderFixedAdding.stop(); this.folderFixedEditing.stop(); this.folderFixed.stop(); this.folderDeletion.stop(); this.folderOrdering.stop(); this.folderTypeRules.stop(); this.folderStateRules.stop(); this.folderCreation.stop(); this.folderRename.stop(); this.scheduledTextCreation.stop(); this.scheduledRescheduling.stop(); this.scheduledCancellation.stop(); this.scheduled.stop(); this.folders.stop(); this.pollVoters.stop(); this.pollCreation.stop(); this.pollClosing.stop(); this.pollVoting.stop(); this.voiceReceipts.stop(); this.senderChoices.stop(); this.searchIdentities.stop(); this.topicManager.stop(); this.topicReads.stop(); this.topicComposer.stop();
    this.topics.stop();
    if (this.accountFrozen) return;
    this.forum.stop();
    this.links.stop();
    this.accountFrozen = true; ++this.generation;
    this.loginCodes.stop(); this.registration.stop(); this.passwordSettings.stop(); this.phoneNumberChange.stop(); this.loginPasswordRecovery.stop(); this.phonePrivacy.stop(); this.peers.stop(); this.blocking.stop(); this.profile.stop(); this.devices.stop();
    this.serviceMessages.stop(); this.exports.stop(); this.mediaLinks.stop(); this.activity.stop(); this.selection.stop(); this.composer.stop(); this.drafts.stop();
    this.secretChats.stop(); this.comments.stop(); this.sender.stop(); this.actions.stop(); this.social.stop(); this.downloads.stop(); this.proxies.stop(); this.search.stop();
    this.discovery.stop(); this.library.stop(); this.cache.stop(); this.pins.stop(); this.unread.stop(); this.notifications.stop(); this.notificationGroups.stop(); this.notificationGroupSettings.stop(); this.savedNotificationSounds.stop(); void this.preparedNotificationSounds?.stop(); this.notificationScopes.stop(); this.notificationPreferences.stop(); this.notificationDeliverySource.stop(); this.demoNotifications.stop();
    this.archive.stop(); this.bulkRead.stop(); this.historyActions.stop(); this.messagePins.stop(); this.reactions.stop(); this.reactionMembers.stop();
    this.activeChatId = 0; this.viewed.clear(); if (this.viewTimer !== undefined) clearTimeout(this.viewTimer); this.viewTimer = undefined;
    this.store.clear(); this.changed();
  }

  loadChats(): Promise<void> {
    if (this.chatsFlight) return this.chatsFlight;
    if (this.accountFrozen || this.chatsExhausted || this.auth.state !== 'authorizationStateReady') return Promise.resolve();
    this.chatsLoading = true;
    this.changed();
    const generation = this.generation;
    const flight = this.client.request('loadChats', { chat_list: { '@type': 'chatListMain' }, limit: 40 })
      .then(() => undefined)
      .catch((error) => {
        if (generation !== this.generation) return;
        if (error instanceof TdError && error.code === 404) this.chatsExhausted = true;
        else throw error;
      }).finally(() => {
        if (this.chatsFlight === flight) {
          this.chatsFlight = undefined;
          this.chatsLoading = false;
          this.changed();
        }
      });
    this.chatsFlight = flight;
    return flight;
  }

  async openChat(chatId: number): Promise<void> {
    if (this.accountFrozen) throw new Error('连接正在关闭，请重新连接');
    this.closeChat();
    this.activeChatId = chatId;
    this.activity.select(chatId);
    this.messagePins.watch(chatId).catch(() => undefined);
    this.composer.select(chatId);
    this.store.touchWindow(chatId);
    this.cursor = 0;
    this.history = { loading: false, exhausted: false, limited: false };
    const navigation = this.navigation;
    const generation = this.generation;
    const chat = this.store.getChat(chatId);
    this.drafts.load(chatId).catch(() => undefined);
    if (chat?.kind === 'secret') this.secretChats.inspect(chatId).catch(error => { if (generation === this.generation && navigation === this.navigation) this.failed(error); });
    if (chat?.kind === 'group' || chat?.kind === 'supergroup' || chat?.kind === 'channel') {
      this.social.group(chatId).catch(error => { if (generation === this.generation && navigation === this.navigation) this.failed(error); });
    }
    this.client.request('openChat', { chat_id: chatId }).catch((error) => {
      if (navigation === this.navigation && generation === this.generation) this.failed(error);
    });
    await this.loadHistory();
  }

  async openSearchResult(chatId: number, messageId: number): Promise<void> {
    if (this.accountFrozen) throw new Error('连接正在关闭，请重新连接');
    if (!Number.isSafeInteger(messageId) || messageId <= 0) throw new Error('消息位置无效');
    const opening = this.openChat(chatId);
    const generation = this.generation, navigation = this.navigation;
    await opening;
    if (generation !== this.generation || navigation !== this.navigation) throw new Error('跳转已取消');
    const revision = this.store.currentRevision();
    const response = await this.client.request('getChatHistory', { chat_id: chatId, from_message_id: messageId, offset: -20, limit: 40, only_local: false });
    if (generation !== this.generation || navigation !== this.navigation || this.activeChatId !== chatId) throw new Error('跳转已取消');
    const messages = Array.isArray(response.messages) ? response.messages : [];
      if (messages.some(isScheduledMessage)) throw new Error('定时消息不能混入普通历史');
    this.store.focusHistory(chatId, messages, revision);
    if (!this.store.listMessages(chatId).some(message => message.id === messageId)) throw new Error('消息已删除或无法定位');
    const ids = messages.map(value => numberValue(asObject(value).id)).filter(id => id > 0);
    this.cursor = ids.length ? Math.min(...ids) : messageId;
    this.history = { loading: false, exhausted: false, limited: false };
    this.changed();
  }

  async searchChat(chatId: number): Promise<void> {
    if (this.accountFrozen) throw new Error('连接正在关闭，请重新连接');
    if (this.store.getChat(chatId)) return;
    const generation = this.generation, revision = this.store.currentRevision();
    const chat = await this.client.request('getChat', { chat_id: chatId });
    if (generation !== this.generation) throw new Error('连接已关闭');
    this.store.applySocialSnapshot({ '@type': 'updateNewChat', chat }, revision);
  }

  returnToLatest(): Promise<void> {
    if (this.accountFrozen) return Promise.reject(new Error('连接正在关闭，请重新连接'));
    if (this.latestFlight) return this.latestFlight;
    if (!this.activeChatId || this.phase === 'closed' || this.phase === 'stopping') return Promise.reject(new Error('请先打开会话'));
    const chatId = this.activeChatId, navigation = ++this.navigation, generation = this.generation;
    const revision = this.store.currentRevision();
    this.viewed.clear(); if (this.viewTimer !== undefined) clearTimeout(this.viewTimer); this.viewTimer = undefined;
    this.history.loading = true; this.changed();
    const flight = this.client.request('getChatHistory', { chat_id: chatId, from_message_id: 0, offset: 0, limit: 40, only_local: false })
      .then(response => {
        if (navigation !== this.navigation || generation !== this.generation || chatId !== this.activeChatId) throw new Error('跳转已取消');
        if (!Array.isArray(response.messages)) throw new Error('历史结果无效');
        if (response.messages.some(isScheduledMessage)) throw new Error('定时消息不能混入普通历史');
        this.store.focusHistory(chatId, response.messages, revision);
        const ids = response.messages.map(value => numberValue(asObject(value).id)).filter(id => id > 0);
        this.cursor = ids.length ? Math.min(...ids) : 0;
        this.history = { loading: false, exhausted: response.messages.length === 0, limited: this.store.messageCount(chatId) >= this.store.maxMessages };
        this.social.hydrateMessages(this.store.listMessages(chatId).slice(-60)).catch(() => undefined);
      })
      .catch(() => { throw new Error(navigation !== this.navigation || generation !== this.generation ? '跳转已取消' : '无法加载最新消息，请检查连接后重试'); })
      .finally(() => {
        if (this.latestFlight === flight) this.latestFlight = undefined;
        if (this.historyFlight === flight) { this.historyFlight = undefined; this.history.loading = false; this.changed(); }
      });
    this.latestFlight = flight; this.historyFlight = flight; return flight;
  }

  closeChat(): void {
    this.serviceMessages.cancel();
    this.activity.select(0); this.selection.clear();
    const previous = this.activeChatId;
    if (previous) this.drafts.flush(previous).catch(() => undefined);
    this.composer.select(0);
    ++this.navigation;
    this.activeChatId = 0;
    this.messagePins.close();
    this.cursor = 0;
    this.historyFlight = undefined;
    this.latestFlight = undefined;
    this.history = { loading: false, exhausted: false, limited: false };
    this.viewed.clear();
    if (this.viewTimer !== undefined) clearTimeout(this.viewTimer);
    this.viewTimer = undefined;
    if (previous) this.client.request('closeChat', { chat_id: previous }).catch(() => undefined);
  }

  loadHistory(): Promise<void> {
    if (this.accountFrozen) return Promise.reject(new Error('连接正在关闭，请重新连接'));
    if (this.historyFlight) return this.historyFlight;
    const chatId = this.activeChatId;
    if (!chatId || this.history.exhausted || this.history.limited) return Promise.resolve();
    const navigation = this.navigation;
    const generation = this.generation;
    const revision = this.store.currentRevision();
    const from = this.cursor;
    this.history.loading = true;
    this.changed();
    const flight = this.client.request('getChatHistory', {
      chat_id: chatId, from_message_id: from, offset: 0, limit: 40, only_local: false
    }).then((response) => {
      if (navigation !== this.navigation || generation !== this.generation || chatId !== this.activeChatId) return;
      const messages = Array.isArray(response.messages) ? response.messages : [];
      if (messages.some(isScheduledMessage)) throw new Error('定时消息不能混入普通历史');
      this.store.mergeHistory(chatId, messages, revision);
      this.social.hydrateMessages(this.store.listMessages(chatId).slice(-60)).catch(() => undefined);
      if (messages.length === 0) this.history.exhausted = true;
      else {
        const ids = messages.map((value) => numberValue(asObject(value).id)).filter((id) => id > 0);
        const oldest = ids.length > 0 ? Math.min(...ids) : 0;
        // TDLib message IDs encode type bits; arithmetic predecessors can be invalid.
        // Keep the actual returned anchor, and de-duplicate any overlapping response.
        if (oldest) this.cursor = oldest;
        this.history.limited = this.store.messageCount(chatId) >= this.store.maxMessages;
      }
    }).finally(() => {
      if (this.historyFlight === flight) {
        this.historyFlight = undefined;
        this.history.loading = false;
        this.changed();
      }
    });
    this.historyFlight = flight;
    return flight;
  }

  async sendText(text: string, mentions: MentionRange[] = [], replyToMessageId: number = 0): Promise<void> {
    if (this.accountFrozen) throw new Error('连接正在关闭，请重新连接');
    const chatId = this.activeChatId;
    if (!chatId || this.auth.state !== 'authorizationStateReady') throw new Error('请先登录并打开会话');
    const generation = this.generation;
    const navigation = this.navigation;
    await this.sender.sendText(chatId, text, mentionEntities(text, mentions), replyToMessageId,
      () => generation === this.generation && navigation === this.navigation && chatId === this.activeChatId);
  }
  private sendDraft(chatId: number, draft: ChatDraft): Promise<MessageSummary> {
    this.activity.cancel();
    if (chatId !== this.activeChatId || this.auth.state !== 'authorizationStateReady') return Promise.reject(new Error('请先登录并打开会话'));
    const generation = this.generation;
    const navigation = this.navigation;
    return this.sender.sendText(chatId, draft.text, draft.entities, draft.replyId,
      () => generation === this.generation && navigation === this.navigation && chatId === this.activeChatId);
  }
  private sendDraftAttachment(chatId: number, draft: ChatDraft, file: OutgoingAttachment): Promise<MessageSummary> {
    this.activity.cancel();
    if (chatId !== this.activeChatId || this.auth.state !== 'authorizationStateReady') return Promise.reject(new Error('请先登录并打开会话'));
    const generation = this.generation, navigation = this.navigation;
    return this.sender.sendAttachment(chatId, file, draft.text, draft.entities, draft.replyId,
      () => generation === this.generation && navigation === this.navigation && chatId === this.activeChatId);
  }

  markVisible(messageIds: number[]): void {
    if (!this.activeChatId || !this.visible) return;
    messageIds.forEach((id) => { if (id > 0) this.viewed.add(id); });
    if (this.viewTimer !== undefined || this.viewed.size === 0) return;
    const chatId = this.activeChatId;
    const navigation = this.navigation;
    const generation = this.generation;
    this.viewTimer = setTimeout(() => {
      this.viewTimer = undefined;
      const ids = Array.from(this.viewed);
      this.viewed.clear();
      if (!this.visible || navigation !== this.navigation || chatId !== this.activeChatId || !ids.length) return;
      this.client.request('viewMessages', {
        chat_id: chatId, message_ids: ids, source: { '@type': 'messageSourceChatHistory' }, force_read: false
      }).catch((error) => {
        if (generation === this.generation && navigation === this.navigation) this.failed(error);
      });
    }, 80);
  }

  setVisible(visible: boolean): void {
    if (!visible) this.bots.suspend();
    if (!visible) this.albums.suspend();
    this.visible = visible;
    if (!visible) this.ephemeralPhotos.suspend();
    if (!visible) this.notificationGroupSettings.suspend();
    if (!visible) this.notificationPreferences.suspend();
    if (!visible) { this.secretChats.suspend(); this.comments.close(); this.savedNotificationSounds.suspend(); this.passwordSettings.suspend(); this.phoneNumberChange.suspend(); this.loginPasswordRecovery.suspend(); }
    if(visible&&this.auth.state==='authorizationStateReady')this.firstInviteProtection?.refresh().catch(()=>undefined);
    this.activity.setVisible(visible);
    if (!visible) {
      this.savedAnimationSending.suspend(); this.savedAnimationAddition.suspend(); this.savedAnimationRemoval.suspend(); this.savedAnimations.suspend(); this.firstInviteRecovery?.suspend(); this.firstInviteProtection?.suspend(); this.folderFirstInviteCreation.suspend(); this.folderInviteAssociations.suspend(); this.folderInviteCreation.suspend(); this.folderInviteRevocation.suspend(); this.folderInviteRenaming.suspend(); this.folderInvites.suspend(); this.folderFixedAdding.suspend(); this.folderFixedEditing.suspend(); this.folderFixed.suspend(); this.folderDeletion.suspend(); this.folderOrdering.suspend(); this.folderTypeRules.suspend(); this.folderStateRules.suspend(); this.folderCreation.suspend(); this.folderRename.suspend(); this.scheduledTextCreation.suspend(); this.scheduledRescheduling.suspend(); this.scheduledCancellation.suspend(); this.scheduled.suspend(); this.folders.suspend(); this.pollVoters.suspend(); this.pollCreation.suspend(); this.pollClosing.suspend(); this.pollVoting.suspend();
      this.actions.cancelReadDateQueries();
      this.drafts.flushAll().catch(() => undefined);
      if (this.viewTimer !== undefined) clearTimeout(this.viewTimer);
      this.viewTimer = undefined;
      this.viewed.clear();
    }
    this.changed();
  }

  stop(): Promise<void> {
    this.notificationGroups.stop(); this.notificationGroupSettings.stop(); this.savedNotificationSounds.stop(); void this.preparedNotificationSounds?.stop(); this.notificationScopes.stop(); this.notificationPreferences.stop(); this.notificationDeliverySource.stop(); this.demoNotifications.stop();
    this.loginParameters.stop();
    this.savedAnimationSending.close(); this.savedAnimationAddition.close(); this.savedAnimationRemoval.close(); this.savedAnimations.stop(); this.firstInviteRecovery?.stop(); this.firstInviteProtection?.stop(); this.folderFirstInviteCreation.stop(); this.folderInviteAssociations.stop(); this.folderInviteCreation.stop(); this.folderInviteRevocation.stop(); this.folderInviteRenaming.stop(); this.folderInvites.stop(); this.folderFixedAdding.stop(); this.folderFixedEditing.stop(); this.folderFixed.stop(); this.folderDeletion.stop(); this.folderOrdering.stop(); this.folderTypeRules.stop(); this.folderStateRules.stop(); this.folderCreation.stop(); this.folderRename.stop(); this.scheduledTextCreation.stop(); this.scheduledRescheduling.stop(); this.scheduledCancellation.stop(); this.scheduled.stop(); this.folders.stop(); this.pollVoters.stop(); this.pollCreation.stop(); this.pollClosing.stop(); this.pollVoting.stop(); this.voiceReceipts.stop(); this.senderChoices.stop(); this.searchIdentities.stop(); this.topicManager.stop(); this.topicReads.stop(); this.topicComposer.stop();
    this.topics.stop();
    this.forum.stop();
    this.links.stop();
    this.logout.stop();
    this.loginCodes.stop(); this.registration.stop(); this.passwordSettings.stop(); this.phoneNumberChange.stop(); this.loginPasswordRecovery.stop(); this.phonePrivacy.stop();
    this.peers.stop();
    this.blocking.stop();
    this.profile.stop();
    this.devices.stop();
    this.serviceMessages.stop();
    this.exports.stop(); this.mediaLinks.stop();
    this.activity.stop();
    this.selection.stop();
    if (this.stopFlight) return this.stopFlight;
    if (this.phase === 'closed') return Promise.resolve();
    this.phase = 'stopping';
    const stopping = this.shutdown().finally(() => { this.phase = 'closed'; });
    this.stopFlight = stopping;
    return stopping;
  }
  private async shutdown(): Promise<void> {
    this.bots.stop();
    await this.albums.stop();
    await this.ephemeralPhotos.stop();
    await this.preparedNotificationSounds?.stop();
    ++this.generation;
    this.composer.stop();
    this.proxies.stop();
    this.search.stop();
    this.library.stop();
    this.cache.stop();
    this.pins.stop();
    this.unread.stop();
    this.notifications.stop(); this.notificationGroups.stop(); this.notificationGroupSettings.stop(); this.savedNotificationSounds.stop(); void this.preparedNotificationSounds?.stop(); this.notificationScopes.stop(); this.notificationPreferences.stop(); this.notificationDeliverySource.stop(); this.demoNotifications.stop();
    this.archive.stop();
    this.bulkRead.stop();
    this.historyActions.stop();
    this.messagePins.stop();
    this.reactions.stop();
    this.reactionMembers.stop();
    this.discovery.stop();
    this.secretChats.stop(); this.comments.stop(); this.sender.stop();
    this.social.stop();
    this.actions.stop();
    this.downloads.stop();
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (this.auth.state === 'authorizationStateReady') {
      await Promise.race([this.drafts.flushAll().catch(() => undefined), new Promise<void>(resolve => { timer = setTimeout(resolve, 1500); })]);
      if (timer !== undefined) clearTimeout(timer);
    }
    this.drafts.stop();
    this.closeChat();
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.auth = { state: 'idle', hint: '连接已关闭', link: '' };
    this.chatsFlight = undefined;
    this.chatsExhausted = false;
    this.chatsLoading = false;
    this.connection = '未连接';
    this.error = '';
    this.store.clear();
    this.changed();
    await this.client.stop();
  }
}



