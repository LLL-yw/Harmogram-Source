import { ChatSummary } from '../core/Models';
import { ChannelSettings, ContactPage, GroupEventPage, GroupEventRow, GroupProfile, JoinRequestPage, JoinRequestRow, LinkPreview, MemberSummary, UserSummary, directoryContacts } from '../core/SocialModels';
import { SocialService } from '../core/SocialService';
import { AdministratorEditor, AdministratorPermission } from '../core/GroupAdministrator';
import { EventCategory, EventSearch, eventCategories } from '../core/GroupEventLog';
import { ContentScope } from '../core/ContentProtection';
import { SecretChatPanel } from './SecretChatPanel';
import { AppSession } from '../platform/AppSession';
import { TelegramScanner, TelegramAlbumSource } from '../platform/TelegramScanner';
import { AlbumQrReader, QrCandidate } from '../core/AlbumQrReader';
import { common } from '@kit.AbilityKit';
import { UserAvatar } from './UserAvatar';
import { GroupAvatar } from './GroupAvatar';
import { MessageLinkPanel } from './MessageLinkPanel';
import { isMessageDeepLink } from '../core/MessageDeepLink';
import { GlassStyle } from './GlassStyle';
import { ProxyImportPanel } from './ProxyImportPanel';
import { BlockingPanel } from './BlockingPanel';
import { PeerProfiles, PeerProfileSnapshot } from '../core/PeerProfiles';
import { isProxyLink, DEMO_MTPROTO_LINK } from '../core/ProxyLinks';

@Component
export struct SocialPanel {
  @Prop mode: string = 'scan';
  @Prop chatId: number = 0;
  @Prop userId: number = 0;
  @Prop demo: boolean = false;
  @Prop initialLink: string = '';
  onConsumed: () => void = () => {};
  onBusyChange: (busy: boolean) => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  private childBack: (() => void) | undefined;
  onClose: () => void = () => {};
  onChat: (chat: ChatSummary, notice: string) => void = () => {};
  onMessage: (chat: ChatSummary, messageId: number) => Promise<void> = async () => {};
  @State private messageUri: string = '';
  onMention: (user: UserSummary) => void = () => {};
  onLeft: () => void = () => {};
  @State private screen: string = 'scan';
  @State private busy: boolean = false;
  @State private error: string = '';
  @State private notice: string = '';
  @State private link: string = '';
  @State private proxyLink: string = '';
  @State private groupTitle: string = '';
  @State private description: string = '';
  @State private query: string = '';
  @State private firstName: string = '';
  @State private lastName: string = '';
  @State private selected: number[] = [];
  @State private members: MemberSummary[] = [];
  @State private contacts: UserSummary[] = [];
  @State private nextOffset: number = 0;
  @State private total: number = 0;
  @State private joinSubmitted: boolean = false;
  @State private requests: JoinRequestPage | undefined = undefined;
  @State private requestTarget: number = 0;
  @State private requestApproval: boolean = false;
  @State private adminEditor: AdministratorEditor | undefined = undefined;
  @State private adminName: string = '';
  @State private adminKeys: string[] = [];
  @State private adminConfirmation: string = '';
  @State private events: GroupEventPage | undefined = undefined;
  @State private eventQuery: string = '';
  @State private eventKinds: string[] = [];
  @State private eventActor: number = 0;
  @State private eventActorName: string = '';
  @State private eventRevealed: boolean = false;
  private eventChoices: EventCategory[] = eventCategories();
  private eventContent: ContentScope | undefined;
  private eventUnsubscribers: (() => void)[] = [];
  private eventReadEpoch: number = 0;
  @State private channel: ChannelSettings | undefined = undefined;
  @State private channelUsername: string = '';
  @State private channelConfirm: string = '';
  @State private discussionGroups: ChatSummary[] = [];
  @State private discussionTarget: number = 0;
  @State private removeTarget: number = 0;
  @State private leaving: boolean = false;
  @State private myCode: string = '';
  @State private codeExpired: boolean = false;
  @State private expiresText: string = '';
  @State private generatedInviteLink: string = '';
  @State private qrCandidates: QrCandidate[] = [];
  @State private qrDemoName: string = 'alice';
  @State private qrDemoImage: Resource = $rawfile('qr-demo/alice.png');
  @State private profile: GroupProfile = { chatId: 0, title: '', kind: 'group', count: 0, description: '', inviteLink: '',
    access: { role: '', canSend: false, canEdit: false, canInvite: false, canRestrict: false, canSetPermissions: false, reason: '' },
    membersVisible: false, isForum: false };
  @State private preview: LinkPreview = { kind: '', chatId: 0, title: '', description: '', count: 0, inviteLink: '', requestNeeded: false };
  @State private user: UserSummary = { id: 0, name: '', firstName: '', lastName: '', username: '', isContact: false,
    isBot: false, deleted: false, avatarFileId: 0, avatarPath: '' };
  private social: SocialService | undefined = undefined;
  private peers: PeerProfiles | undefined;
  private peerScope: number = 0;
  private peerUnsubscribe: (() => void) | undefined;
  @State private peerState: PeerProfileSnapshot = { scope: 0, userId: 0, busy: false, stale: false, error: '' };
  private active: boolean = false;
  private previous: string = 'scan';
  private timer: number = -1;
  private unsubscribe: (() => void) | undefined = undefined;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  private cardGlass: GlassStyle = new GlassStyle(false, false, 24);
  private album: AlbumQrReader | undefined = undefined;
  private qrPng: ArrayBuffer | undefined = undefined;
  private contactsInput: TextInputController = new TextInputController();

  aboutToAppear(): void {
    this.active = true;
    this.eventContent = AppSession.content?.open();
    this.eventUnsubscribers = [AppSession.privacy.subscribe(() => this.refreshEventProtection())];
    const eventService = AppSession.current;
    if (eventService) this.eventUnsubscribers.push(eventService.subscribe(() => this.refreshEventProtection()));
    this.onBackHandler(() => this.back());
    this.social = AppSession.current?.social;
    this.peers = AppSession.current?.peers;
    this.peerUnsubscribe = this.peers?.subscribe(() => { const state = this.peers!.snapshot(); if (this.active && state.scope === this.peerScope) this.peerState = state; });
    this.screen = this.mode === 'link' ? 'scan' : this.mode;
    this.unsubscribe = AppSession.current?.store.subscribe(() => {
      if (!this.active) return;
      if (this.profile.chatId) this.profile = this.social?.cachedGroup(this.profile.chatId) || this.profile;
      if (this.user.id) this.user = AppSession.current?.store.getUser(this.user.id) || this.user;
      this.refreshEventProtection();
    });
    this.perform(async () => {
      if (!this.social) throw new Error('连接已关闭');
      if (this.mode === 'discovery') {
        const preview = await this.social.previewChat(this.chatId);
        if (!this.active) return;
        this.preview = preview;
        if (preview.user) { this.user = preview.user; this.firstName = preview.user.firstName || preview.user.name; this.lastName = preview.user.lastName; this.screen = 'profile'; this.loadFacts(preview.user.id); }
        else this.screen = 'linkPreview';
      } else if (this.mode === 'link') {
        const link = this.initialLink;
        this.onConsumed();
        await this.resolve(link);
      } else if (this.mode === 'group' || this.mode === 'members' || this.mode === 'mention') {
        const profile = await this.social.group(this.chatId);
        if (!this.active) return;
        this.profile = profile; this.groupTitle = profile.title; this.description = profile.description;
        if (this.mode !== 'group') await this.loadMembers(false);
      } else if (this.mode === 'create' || this.mode === 'contacts') await this.loadContacts(false);
      else if (this.mode === 'profile') await this.loadUser(this.userId);
    });
  }
  aboutToDisappear(): void { this.active = false; ++this.eventReadEpoch; this.events = undefined; this.eventQuery = ''; this.eventActorName = ''; this.eventUnsubscribers.forEach(fn => fn()); this.eventContent?.close(); this.peerUnsubscribe?.(); this.peers?.close(this.peerScope); this.onBackHandler(undefined); this.onBusyChange(false); this.qrPng = undefined; this.album?.stop(); this.unsubscribe?.(); if (this.timer !== -1) clearTimeout(this.timer); }
  private loadFacts(userId: number): void {
    try { this.peerScope = this.peers?.open(userId) || 0; if (this.peers) this.peerState = this.peers.snapshot(); } catch (_) {}
  }
  private async perform(action: () => Promise<void>): Promise<void> {
    if (this.busy || !this.active) return;
    this.busy = true; this.onBusyChange(true); this.error = ''; this.notice = '';
    try { await action(); } catch (error) { if (this.active) this.error = (error as Error).message || '操作失败，请重试'; }
    finally { if (this.active) { this.busy = false; this.onBusyChange(false); } }
  }
  private async loadUser(id: number): Promise<void> {
    const user = await this.social!.user(id, true);
    if (!this.active) return;
    this.user = user; this.firstName = user.firstName || user.name; this.lastName = user.lastName;
    this.screen = 'profile';
    this.loadFacts(user.id);
  }
  private async resolve(value: string, previous: string = 'scan'): Promise<void> {
    this.previous = previous;
    if (isMessageDeepLink(value)) { this.messageUri = value; this.link = ''; this.screen = 'messageLink'; return; }
    if (isProxyLink(value)) { this.link = ''; this.proxyLink = value; this.screen = 'proxyImport'; return; }
    const preview = await this.social!.resolve(value);
    if (!this.active) return;
    this.preview = preview; this.joinSubmitted = false;
    if (preview.user) { this.user = preview.user; this.firstName = preview.user.firstName || preview.user.name; this.lastName = preview.user.lastName; this.screen = 'profile'; this.loadFacts(preview.user.id); }
    else this.screen = 'linkPreview';
  }
  private async scan(): Promise<void> {
    const context = this.getUIContext().getHostContext();
    if (!context) throw new Error('页面上下文不可用');
    const result = await TelegramScanner.scan(context);
    if (result && this.active) await this.resolve(result);
  }
  private async scanAlbum(): Promise<void> {
    if (!this.album) this.album = new AlbumQrReader(new TelegramAlbumSource());
    await this.album.scan();
    if (!this.active) return;
    const state = this.album.snapshot(); this.qrCandidates = state.candidates;
    this.screen = 'scan';
    if (state.error) throw new Error(state.error);
    if (state.candidates.length === 1) await this.resolve(this.album.value(state.candidates[0].id));
    else if (state.candidates.length > 1) { this.previous = 'scan'; this.screen = 'albumChoices'; }
  }
  private demoQr(index: number): void {
    this.qrDemoName = ['alice', 'group', 'multiple', 'invalid', 'empty'][index] || 'alice';
    this.qrDemoImage = this.qrDemoName === 'group' ? $rawfile('qr-demo/group.png') :
      this.qrDemoName === 'multiple' ? $rawfile('qr-demo/multiple.png') : this.qrDemoName === 'invalid' ? $rawfile('qr-demo/invalid.png') :
        this.qrDemoName === 'empty' ? $rawfile('qr-demo/empty.png') : $rawfile('qr-demo/alice.png');
  }
  private async saveQr(demo: boolean): Promise<void> {
    const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    if (!context) throw new Error('页面上下文不可用');
    try {
      if (demo) await TelegramScanner.saveDemoQr(context, this.qrDemoName);
      else { if (this.codeExpired || !this.qrPng) throw new Error('二维码已过期'); await TelegramScanner.saveQr(context, this.qrPng); }
      if (this.active) this.notice = '图片已保存到相册，可返回使用相册识码';
    } catch (_) { throw new Error('图片未能保存，请重新点击原生保存按钮授权后重试'); }
  }
  @Builder private saveQrButton(demo: boolean) {
    SaveButton({ icon: SaveIconStyle.LINES, text: SaveDescription.SAVE_TO_GALLERY, buttonType: ButtonType.Capsule })
      .id('qr-save-image').enabled(!this.busy && (demo || (!this.codeExpired && !!this.qrPng))).width('100%')
      .onClick((_event: ClickEvent, result: SaveButtonOnClickResult) => {
        if (result === SaveButtonOnClickResult.SUCCESS) this.perform(() => this.saveQr(demo));
        else this.error = '未获得保存授权，图片未保存';
      })
  }
  private async loadMembers(append: boolean): Promise<void> {
    const query = this.query.trim();
    const page = await this.social!.members(this.chatId, append ? this.nextOffset : 0, query);
    if (!this.active || query !== this.query.trim()) return;
    this.members = append ? this.members.concat(page.members.filter(m => !this.members.some(old => old.user.id === m.user.id))) : page.members;
    this.nextOffset = page.nextOffset; this.total = page.total;
  }
  private async loadContacts(append: boolean): Promise<void> {
    const page: ContactPage = await this.social!.contacts(append ? this.nextOffset : 0);
    if (!this.active) return;
    const users = append ? this.contacts.concat(page.users.filter(user => !this.contacts.some(old => old.id === user.id))) : page.users;
    this.contacts = this.mode === 'contacts' ? users.slice(0, 200) : users;
    this.nextOffset = page.nextOffset; this.total = page.total;
  }
  private reviewingHere(social: SocialService, chatId: number): boolean {
    return this.active && AppSession.visible && AppSession.current?.social === social &&
      AppSession.current?.auth.state === 'authorizationStateReady' && this.chatId === chatId && this.screen === 'joinRequests';
  }
  private async loadJoinRequests(next: boolean): Promise<void> {
    const social = this.social, chatId = this.chatId, page = this.requests;
    if (!social || !this.reviewingHere(social, chatId)) return;
    this.requestTarget = 0;
    this.requests = undefined;
    const result = await social.joinRequests(chatId, next ? page?.next : undefined, next ? page?.ownerId : undefined);
    if (this.reviewingHere(social, chatId)) this.requests = result;
  }
  private async confirmJoinRequest(): Promise<void> {
    const social = this.social, page = this.requests, chatId = this.chatId;
    const row = page?.rows.find(item => item.userId === this.requestTarget);
    if (!social || !page || page.chatId !== chatId || !row || !this.reviewingHere(social, chatId)) return;
    const approve = this.requestApproval;
    this.requestTarget = 0;
    this.requests = undefined;
    await social.reviewJoinRequest(page, row, approve, () => this.reviewingHere(social, chatId));
    if (!this.reviewingHere(social, chatId)) return;
    try {
      await this.loadJoinRequests(false);
      if (this.reviewingHere(social, chatId)) this.notice = approve ? '已批准入群申请' : '已拒绝入群申请';
    } catch (_) {
      if (this.reviewingHere(social, chatId)) this.notice = 'Telegram 已确认处理，请刷新申请列表';
    }
  }
  private async openAdministrator(member: MemberSummary): Promise<void> {
    const social = this.social, chatId = this.chatId;
    if (!social) return;
    const editor = await social.administratorEditor(chatId, member.user.id);
    if (!this.active || !AppSession.visible || AppSession.current?.social !== social || this.chatId !== chatId || this.screen !== 'members') return;
    this.adminEditor = editor;
    this.adminName = member.user.name;
    this.adminKeys = editor.permissions.filter(item => item.editable && item.enabled).map(item => item.key);
    this.adminConfirmation = '';
    this.screen = 'administrator';
  }
  private async saveAdministrator(): Promise<void> {
    const social = this.social, editor = this.adminEditor, action = this.adminConfirmation;
    if (!social || !editor || !action) return;
    const current = (): boolean => this.active && AppSession.visible && AppSession.current?.social === social &&
      AppSession.current?.auth.state === 'authorizationStateReady' && this.chatId === editor.chatId && this.screen === 'administrator';
    const rights = action === 'remove' ? null : this.adminKeys.slice();
    this.adminConfirmation = '';
    this.adminEditor = undefined;
    await social.changeAdministrator(editor, rights, current);
    if (!current()) return;
    this.screen = 'members';
    this.notice = action === 'remove' ? '已撤销管理员权限' : '管理员权限已更新';
    try { await this.loadMembers(false); } catch (_) { this.members = []; this.notice = 'Telegram 已确认变更，请刷新成员列表'; }
  }
  private async loadGroupEvents(next: boolean): Promise<void> {
    const social = this.social, chatId = this.chatId, page = this.events;
    if (!social || !this.active || !AppSession.visible || AppSession.current?.social !== social) return;
    if (next && (!page || !page.next)) return;
    const epoch = ++this.eventReadEpoch;
    const current = (): boolean => this.active && AppSession.visible && this.eventReadEpoch === epoch && AppSession.current?.social === social &&
      AppSession.current?.auth.state === 'authorizationStateReady' && !AppSession.current?.logout.snapshot().locked && this.chatId === chatId && this.screen === 'groupEvents';
    const search: EventSearch = next && page ? page.search : { query: this.eventQuery, categories: this.eventKinds.slice(), userIds: this.eventActor ? [this.eventActor] : [] };
    this.events = undefined;
    this.refreshEventProtection();
    const result = await social.groupEvents(chatId, next ? page?.next : undefined, next ? page?.ownerId : undefined, search, next ? page : undefined, current);
    if (current()) this.events = result;
    this.refreshEventProtection();
  }
  private refreshEventProtection(): void {
    if (!this.active) return;
    this.eventContent?.update(this.screen === 'groupEvents' ? [this.chatId] : []);
    const privacy = AppSession.privacy.snapshot(), service = AppSession.current;
    const valid = AppSession.visible && service?.social === this.social && service?.auth.state === 'authorizationStateReady' && !service?.logout.snapshot().locked;
    this.eventRevealed = !!valid && (!privacy.required || privacy.canRevealProtected);
    if (!valid || this.events && !this.social?.canReadGroupEvents(this.chatId)) { this.events = undefined; ++this.eventReadEpoch; }
  }
  private changeEventFilter(): void { this.events = undefined; ++this.eventReadEpoch; this.error = ''; }
  private channelCurrent(social: SocialService, screen: string): boolean {
    return this.active && AppSession.visible && AppSession.current?.social === social &&
      AppSession.current?.auth.state === 'authorizationStateReady' && this.screen === screen;
  }
  private async loadChannel(): Promise<void> {
    const social = this.social, chatId = this.chatId;
    if (!social || !this.channelCurrent(social, 'channelSettings')) return;
    this.channel = undefined;
    this.discussionGroups = [];
    this.channelConfirm = '';
    const result = await social.channelSettings(chatId);
    if (this.channelCurrent(social, 'channelSettings') && this.chatId === chatId) { this.channel = result; this.channelUsername = result.username; }
  }
  private async createChannel(): Promise<void> {
    const social = this.social;
    if (!social || this.channelConfirm !== 'create') return;
    this.channelConfirm = '';
    const chat = await social.createChannel(this.groupTitle, this.description, () => this.channelCurrent(social, 'createChannel'));
    if (this.channelCurrent(social, 'createChannel')) this.onChat(chat, '频道已创建');
  }
  private async applyChannelSetting(): Promise<void> {
    const social = this.social, channel = this.channel, action = this.channelConfirm;
    if (!social || !channel || !action) return;
    this.channel = undefined;
    this.channelConfirm = '';
    this.discussionGroups = [];
    const current = (): boolean => this.channelCurrent(social, 'channelSettings') && this.chatId === channel.chatId;
    const updated = action === 'username' ? await social.changeChannelUsername(channel, this.channelUsername, current) :
      await social.changeChannelDiscussion(channel, this.discussionTarget, current);
    if (current()) { this.channel = updated; this.channelUsername = updated.username; this.notice = '频道设置已保存'; }
  }
  private back(): void {
    if (this.screen === 'secretCreate') { this.childBack?.(); return; }
    if (this.screen === 'messageLink') { this.childBack?.(); return; }
    if (this.busy) return;
    if (this.screen === 'blocking') { this.childBack?.(); return; }
    if (this.mode === 'link' || this.mode === 'discovery') { if (!this.busy) this.onClose(); return; }
    if (this.screen === this.mode || (this.mode === 'mention' && this.screen === 'mention')) { this.onClose(); return; }
    if (this.screen === 'albumChoices') { this.screen = 'scan'; this.previous = 'scan'; this.notice = ''; this.error = ''; return; }
    if (this.screen === 'members' || this.screen === 'inviteMembers') { this.screen = 'group'; this.query = ''; return; }
    if (this.screen === 'joinRequests') {
      if (this.requestTarget) { this.requestTarget = 0; return; }
      this.screen = 'group'; this.requests = undefined; this.notice = ''; this.error = ''; return;
    }
    if (this.screen === 'administrator') {
      if (this.adminConfirmation) { this.adminConfirmation = ''; return; }
      this.adminEditor = undefined; this.screen = 'members'; this.error = ''; return;
    }
    if (this.screen === 'groupEvents') { this.screen = 'group'; this.events = undefined; this.eventQuery = ''; this.eventKinds = []; this.eventActor = 0; this.eventActorName = ''; ++this.eventReadEpoch; this.refreshEventProtection(); this.error = ''; return; }
    if (this.screen === 'channelSettings') { this.screen = 'group'; this.channel = undefined; this.channelConfirm = ''; return; }
    if (this.screen === 'profile') { this.peers?.close(this.peerScope); this.peerScope = 0; }
    this.screen = this.previous; this.notice = ''; this.error = '';
  }
  private title(): string {
    if (this.screen === 'contacts') return 'Telegram 联系人';
    if (this.screen === 'joinRequests') return '入群申请';
    if (this.screen === 'administrator') return '管理员权限';
    if (this.screen === 'groupEvents') return '管理日志';
    if (this.screen === 'channelSettings') return '频道设置';
    if (this.screen === 'createChannel') return '创建频道';
    return this.screen === 'qrImage' ? '演示二维码图片' : this.screen === 'albumChoices' ? '选择二维码' : this.screen === 'scan' ? '扫码加好友' : this.screen === 'profile' ? '用户资料' : this.screen === 'create' ? '创建群聊' :
      this.screen === 'myCode' ? '我的二维码' : this.screen === 'linkPreview' ? (this.mode === 'discovery' ? '公开聊天资料' : '群邀请') : this.screen === 'inviteMembers' ? '邀请联系人' :
        this.screen === 'members' || this.screen === 'mention' ? '群成员' : '群资料';
  }

  @Builder private scanBody() {
    Text('扫描 Telegram 联系人、消息或群邀请').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650')
    Text('识别后先查看目标，再选择添加、加入或定位消息。').fontSize(14).fontColor('#718298')
    Button('打开相机 / 相册扫码').width('100%').enabled(!this.busy).onClick(() => this.perform(() => this.scan()))
    Button('从相册识别二维码').id('social-scan-album').width('100%').enabled(!this.busy).onClick(() => this.perform(() => this.scanAlbum()))
    TextInput({ text: this.link, placeholder: '也可以粘贴 t.me 或 tg:// 链接' }).id('social-link-input').onChange(value => this.link = value)
    Button('查看链接资料').id('social-preview-link').width('100%').enabled(!this.busy && !!this.link.trim()).onClick(() => this.perform(() => this.resolve(this.link)))
    Button('我的二维码').width('100%').enabled(!this.busy).onClick(() => this.perform(async () => {
      const result = await this.social!.myLink(); if (!this.active) return;
      this.myCode = result.link; this.codeExpired = false; this.previous = 'scan'; this.screen = 'myCode';
      this.qrPng = undefined;
      try {
        const png = await TelegramScanner.qrPng(result.link, async () => {
          await new Promise<void>(resolve => setTimeout(resolve, 100));
          if (!this.active || this.screen !== 'myCode' || this.myCode !== result.link) throw new Error('二维码已失效');
          return this.getUIContext().getComponentSnapshot().get('my-qr-code', { scale: 2, waitUntilRenderFinished: true });
        });
        if (!this.active) return;
        this.qrPng = png;
      } catch (error) { throw new Error((error as Error).message); }
      this.expiresText = `有效至 ${new Date(result.expiresAt).toLocaleTimeString()}`;
      if (this.timer !== -1) clearTimeout(this.timer);
      this.timer = setTimeout(() => { if (this.active) { this.codeExpired = true; this.qrPng = undefined; } }, Math.max(0, result.expiresAt - Date.now()));
    }))
    if (this.demo) {
      Button('演示二维码图片').id('social-demo-qr-image').enabled(!this.busy)
        .onClick(() => { this.previous = 'scan'; this.demoQr(0); this.screen = 'qrImage'; this.error = ''; this.notice = ''; })
      Text('以下入口模拟扫码结果，仅演示后续流程。').fontSize(12).fontColor('#B87923')
      Button('演示联系人码').enabled(!this.busy).onClick(() => this.perform(() => this.resolve('https://t.me/contact/demo-alice')))
      Button('演示群邀请').enabled(!this.busy).onClick(() => this.perform(() => this.resolve('https://t.me/+harmogram-demo')))
      Button('演示代理码').id('social-demo-proxy').enabled(!this.busy).onClick(() => this.perform(() => this.resolve(DEMO_MTPROTO_LINK)))
      Button('演示消息链接').id('social-demo-message-link').enabled(!this.busy).onClick(() => this.perform(() => this.resolve('https://t.me/tgx_demo/10')))
      Button('演示论坛话题').id('social-demo-forum-link').enabled(!this.busy).onClick(() => this.perform(() => this.resolve('https://t.me/forum_demo/7/20')))
    }
  }
  private presenceLine(): string {
    const profile = this.peerState.profile;
    if (!profile) return '';
    if (profile.presenceText !== '最近上线' || !profile.presence.at) return profile.presenceText;
    const date = new Date(profile.presence.at * 1000), pad = (value: number): string => value.toString().padStart(2, '0');
    return `最近上线：${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  @Builder private userIdentity() {
    if (this.user.scam) { Text('Telegram 标记：诈骗').id('peer-scam').fontSize(15).fontColor('#A63B2E').width('100%').padding(10).backgroundColor('#FDE9E5').borderRadius(12) }
    if (this.user.fake) { Text('Telegram 标记：假冒').id('peer-fake').fontSize(15).fontColor('#A63B2E').width('100%').padding(10).backgroundColor('#FDE9E5').borderRadius(12) }
    Flex({ wrap: FlexWrap.Wrap }) {
      if (this.user.verified) { Text('✓ Telegram 已认证').id('peer-verified').fontSize(12).fontColor('#187CFF').padding(6).backgroundColor('#DDEAFF').borderRadius(8).margin({ right: 6, bottom: 4 }) }
      if (this.user.thirdParty) { Text('第三方验证标记').id('peer-third-party').fontSize(12).fontColor('#536C90').padding(6).backgroundColor('#E7EDF6').borderRadius(8).margin({ right: 6, bottom: 4 }) }
      if (this.user.premium) { Text('Premium').id('peer-premium').fontSize(12).fontColor('#7855A9').padding(6).backgroundColor('#EEE4FD').borderRadius(8).margin({ right: 6, bottom: 4 }) }
      if (this.user.support) { Text('Telegram 支持').id('peer-support').fontSize(12).fontColor('#187CFF').padding(6).backgroundColor('#DDEAFF').borderRadius(8) }
    }.width('100%')
    if (this.user.unavailable) { Text('资料暂不可用，当前无法对该用户执行操作').id('peer-unavailable').fontSize(13).fontColor('#A85D28').width('100%') }
    else if (this.user.deleted) { Text('此账号已注销').id('peer-deleted').fontSize(13).fontColor('#78889C').width('100%') }
  }
  @Builder private userFacts() {
    if (!this.user.unavailable && !this.user.deleted && this.peerState.userId === this.user.id && this.peerState.profile) {
      if (!this.user.isBot) { Text(this.presenceLine()).id('peer-presence').fontSize(13).fontColor('#63758C').width('100%') }
      if (this.peerState.profile.presence.hiddenByMyPrivacy) { Text('精确上线时间受你当前的隐私设置影响').id('peer-presence-privacy').fontSize(12).fontColor('#78889C').width('100%') }
      if (this.peerState.profile.restriction) { Text(`访问限制：${this.peerState.profile.restriction}`).id('peer-restriction').fontSize(13).fontColor('#A85D28').width('100%') }
      if (this.peerState.profile.infoLoaded) {
        Text(this.peerState.profile.bio || '暂无可见简介').id('peer-bio').fontSize(14).fontColor('#3E5878').width('100%').copyOption(CopyOptions.LocalDevice)
        if (this.peerState.profile.birthday) { Text(`生日：${this.peerState.profile.birthday}`).id('peer-birthday').fontSize(13).fontColor('#63758C').width('100%') }
        if (this.peerState.profile.verificationBotId) {
          Text(`第三方验证来源：机器人 ID ${this.peerState.profile.verificationBotId}`).id('peer-verification-bot').fontSize(12).fontColor('#63758C').width('100%')
          if (this.peerState.profile.verificationDescription) { Text(this.peerState.profile.verificationDescription).id('peer-verification-description').fontSize(12).fontColor('#78889C').width('100%') }
        } else if (this.user.thirdParty) { Text('第三方标记详情暂不可用').fontSize(12).fontColor('#78889C').width('100%') }
      }
    }
    if (this.peerState.userId === this.user.id) {
      if (this.peerState.busy) { Text('正在读取详细资料…').fontSize(12).fontColor('#78889C').width('100%') }
      if (this.peerState.error) { Text(this.peerState.error).id('peer-error').fontSize(12).fontColor('#A63B2E').width('100%') }
      if (this.peerState.stale) { Text('详细资料可能已更新，可刷新核对').id('peer-stale').fontSize(12).fontColor('#A85D28').width('100%') }
      Button('刷新资料').id('peer-refresh').fontSize(12).height(30).backgroundColor('#EAF2FF').fontColor('#187CFF')
        .enabled(!this.peerState.busy).onClick(() => { this.peers?.refresh(); })
    }
  }
  @Builder private userBody() {
    UserAvatar({ userId: this.user.id, name: this.user.name, diameter: 72 })
    Text(this.user.name).fontSize(22).fontWeight(FontWeight.Medium).fontColor('#233650')
    if (this.user.username) { Text(`@${this.user.username}`).fontSize(14).fontColor('#187CFF').copyOption(CopyOptions.LocalDevice) }
    if (this.user.isBot) { Text('机器人').fontSize(13).fontColor('#718298') }
    this.userIdentity()
    if (this.user.isContact) { Text('已在 Telegram 联系人中').fontSize(13).fontColor('#187CFF') }
    if (!this.user.isContact && !this.user.isBot && !this.user.deleted && !this.user.unavailable && this.user.id !== this.social?.meId) {
      TextInput({ text: this.firstName, placeholder: '名字' }).maxLength(64).onChange(value => this.firstName = value)
      TextInput({ text: this.lastName, placeholder: '姓氏（可选）' }).maxLength(64).onChange(value => this.lastName = value)
      Text('添加到 Telegram 联系人，不共享你的手机号。').fontSize(12).fontColor('#718298')
      Button('确认添加联系人').id('social-add-contact').width('100%').enabled(!this.busy && !!this.firstName.trim()).onClick(() => this.perform(async () => {
        const user = await this.social!.addContact(this.user.id, this.firstName, this.lastName);
        if (this.active) { this.user = user; this.notice = '已添加联系人'; }
      }))
    }
    Button('开始聊天').id('social-start-chat').width('100%').enabled(!this.busy && this.user.id > 0 && !this.user.deleted && !this.user.unavailable).onClick(() => this.perform(async () => {
      const chat = await this.social!.privateChat(this.user.id); if (this.active) this.onChat(chat, '');
    }))
    if (this.user.id && !this.user.isBot && !this.user.deleted && !this.user.unavailable && this.user.id !== this.social?.meId) {
      Button('发起秘密聊天…').id('social-secret-create').width('100%').enabled(!this.busy).onClick(() => { this.screen = 'secretCreate'; })
    }
    if (this.user.id && !this.user.unavailable && this.user.id !== this.social?.meId) {
      Button('屏蔽设置').id('social-block-settings').width('100%').backgroundColor('#FDEAE7').fontColor('#A53B30').enabled(!this.busy)
        .onClick(() => { this.contactsInput.stopEditing(); this.screen = 'blocking'; this.error = ''; this.notice = ''; })
    }
    this.userFacts()
  }
  @Builder private inviteBody() {
    Text(this.preview.title).id('social-preview-title').fontSize(22).fontWeight(FontWeight.Medium).fontColor('#233650')
    if (this.preview.count) { Text(`${this.preview.count} 位成员`).fontSize(14).fontColor('#718298') }
    if (this.preview.description) { Text(this.preview.description).fontSize(14).fontColor('#718298').width('100%') }
    Button(this.preview.requestNeeded ? '确认申请入群' : AppSession.current?.store.getChat(this.preview.chatId)?.kind === 'channel' ? '确认订阅频道' : '确认加入群')
      .id('social-confirm-join').width('100%').enabled(!this.busy && !this.joinSubmitted)
      .onClick(() => this.perform(async () => {
        const result = await this.social!.join(this.preview); if (!this.active) return;
        this.notice = result.notice; this.joinSubmitted = true; if (result.chat) this.onChat(result.chat, result.notice);
      }))
  }
  @Builder private groupBody() {
    Column({ space: 12 }) {
      GroupAvatar({ chatId: this.chatId, name: this.profile.title, diameter: 76 })
      Text(this.profile.title).id('group-title').fontSize(24).fontWeight(FontWeight.Bold).fontColor('#233650')
        .textAlign(TextAlign.Center).width('100%')
      Text(`${this.profile.kind === 'channel' ? '频道' : this.profile.kind === 'supergroup' ? '超级群' : '群聊'} · ${this.profile.count} 位成员 · ${this.profile.access.role}`)
        .fontSize(12).fontColor('#59718F').padding({ left: 12, right: 12, top: 6, bottom: 6 }).backgroundColor('#BFEAF2FD').borderRadius(16)
      if (this.profile.identity?.verified) { Text(this.profile.kind === 'channel' ? '✓ Telegram 已认证频道' : '✓ Telegram 已认证群').id('group-verified').fontSize(13).fontColor('#187CFF') }
    }.width('100%').padding(22).attributeModifier(this.cardGlass)
    if (this.profile.identity?.scam) { Text('Telegram 标记：诈骗').id('group-scam').fontSize(15).fontColor('#A63B2E').width('100%').padding(10).backgroundColor('#FDE9E5').borderRadius(12) }
    if (this.profile.identity?.fake) { Text('Telegram 标记：假冒').id('group-fake').fontSize(15).fontColor('#A63B2E').width('100%').padding(10).backgroundColor('#FDE9E5').borderRadius(12) }
    if (this.profile.description) {
      Column({ space: 8 }) {
        Text('简介').fontSize(12).fontWeight(FontWeight.Medium).fontColor('#59718F')
        Text(this.profile.description).id('group-description').fontSize(14).fontColor('#415976').width('100%')
      }.alignItems(HorizontalAlign.Start).width('100%').padding(16).attributeModifier(this.cardGlass)
    }
    if (!this.profile.access.canSend) { Text(this.profile.access.reason).fontSize(13).fontColor('#B87923') }
    Button('查看群成员').id('group-members').height(46).fontSize(15).width('100%').enabled(!this.busy && this.profile.membersVisible).onClick(() => this.perform(async () => {
      this.query = ''; await this.loadMembers(false); if (this.active) this.screen = 'members';
    }))
    if (!this.profile.membersVisible) { Text('该群未向你开放成员列表').fontSize(12).fontColor('#718298') }
    if (this.social?.canReviewJoinRequests(this.profile.chatId)) {
      Button('审核入群申请').id('group-join-requests').width('100%').height(46).enabled(!this.busy)
        .onClick(() => this.perform(async () => { this.screen = 'joinRequests'; await this.loadJoinRequests(false); }))
    }
    if (this.social?.canReadGroupEvents(this.profile.chatId)) {
      Button('查看管理日志').id('group-events-open').width('100%').height(46).enabled(!this.busy)
        .onClick(() => this.perform(async () => { this.screen = 'groupEvents'; await this.loadGroupEvents(false); }))
    }
    if (this.profile.kind === 'channel' && this.profile.access.canEdit) {
      Button('频道设置').id('channel-settings-open').width('100%').height(46).enabled(!this.busy)
        .onClick(() => this.perform(async () => { this.screen = 'channelSettings'; await this.loadChannel(); }))
    }
    if (this.profile.access.canEdit) {
      TextInput({ text: this.groupTitle, placeholder: '群名' }).maxLength(128).onChange(value => this.groupTitle = value)
      TextArea({ text: this.description, placeholder: '群简介' }).height(96).maxLength(255).onChange(value => this.description = value)
      Button('保存群资料').width('100%').enabled(!this.busy && !!this.groupTitle.trim()).onClick(() => this.perform(async () => {
        await this.social!.editGroup(this.chatId, this.groupTitle, this.description); if (this.active) this.notice = '群资料已保存';
      }))
    }
    if (this.profile.access.canInvite) {
      Button('邀请联系人').height(46).fontSize(15).backgroundColor('#D9E8F1FF').fontColor('#187CFF').width('100%').enabled(!this.busy).onClick(() => this.perform(async () => {
        this.selected = []; this.query = ''; await this.loadContacts(false); if (this.active) this.screen = 'inviteMembers';
      }))
      if (this.profile.access.canCreateInvite) {
      Button('生成邀请二维码').width('100%').enabled(!this.busy).onClick(() => this.perform(async () => {
        const link = await this.social!.inviteLink(this.chatId);
        if (this.active) this.generatedInviteLink = link;
      }))
      }
    }
    if (this.generatedInviteLink || this.profile.inviteLink) {
      Column({ space: 12 }) {
        Text('群邀请链接').fontSize(14).fontWeight(FontWeight.Medium).fontColor('#415976')
        QRCode(this.generatedInviteLink || this.profile.inviteLink).width(180).height(180).padding(12).backgroundColor(Color.White).borderRadius(16)
        Text(this.generatedInviteLink || this.profile.inviteLink).fontSize(12).fontColor('#187CFF').copyOption(CopyOptions.LocalDevice).width('100%').textAlign(TextAlign.Center)
      }.width('100%').padding(18).attributeModifier(this.cardGlass)
    }
    if (this.profile.access.canSetPermissions && this.profile.kind !== 'channel') {
      Button(AppSession.current?.store.getChat(this.chatId)?.permissions?.can_send_basic_messages === true ? '禁止普通成员发送文本' : '允许普通成员发送文本')
        .width('100%').enabled(!this.busy).onClick(() => this.perform(async () => {
          const allowed = AppSession.current?.store.getChat(this.chatId)?.permissions?.can_send_basic_messages !== true;
          await this.social!.setTextPermission(this.chatId, allowed); if (this.active) this.notice = '群权限已更新';
        }))
    }
    if (this.profile.access.role !== '群主' && this.profile.access.role !== '未加入' && this.profile.access.role !== '已移出') {
      Button(this.leaving ? '确认退出该群' : '退出群聊').id('group-leave').height(44).width('100%').fontSize(14)
        .backgroundColor('#FCECE9').fontColor('#B44739').enabled(!this.busy).onClick(() => {
        if (!this.leaving) { this.leaving = true; return; }
        this.perform(async () => { await this.social!.leave(this.chatId); if (this.active) this.onLeft(); });
      })
    }
  }
  @Builder private memberRow(member: MemberSummary) {
    Row({ space: 10 }) {
      UserAvatar({ userId: member.user.id, name: member.user.name, diameter: 40 })
      Column({ space: 3 }) {
        Text(member.user.name).fontSize(15).fontColor('#233650')
        Text(`${member.role}${member.user.username ? ` · @${member.user.username}` : ''}`).fontSize(11).fontColor('#718298')
      }.alignItems(HorizontalAlign.Start).layoutWeight(1).onClick(() => this.perform(async () => {
        this.previous = this.screen; await this.loadUser(member.user.id);
      }))
      Button('@').fontSize(17).enabled(!this.busy && this.profile.access.canSend).onClick(() => this.onMention(member.user))
      if (this.screen === 'members' && this.social?.canManageAdministrators(this.chatId) && member.user.id !== this.social?.meId &&
        (member.role === '成员' || member.role === '管理员')) {
        Button('权限').fontSize(11).enabled(!this.busy).onClick(() => this.perform(() => this.openAdministrator(member)))
      }
      if (member.removable) {
        Button(this.removeTarget === member.user.id ? '确认移出' : '移出').fontSize(11).fontColor('#B44739').enabled(!this.busy).onClick(() => {
          if (this.removeTarget !== member.user.id) { this.removeTarget = member.user.id; return; }
          this.perform(async () => {
            await this.social!.removeMember(this.chatId, member.user.id); await this.loadMembers(false);
            if (this.active) { this.removeTarget = 0; this.notice = '成员已移出'; }
          });
        })
      }
    }.width('100%').padding({ top: 12, bottom: 12 })
  }
  @Builder private administratorBody() {
    if (this.adminEditor) {
      Text(this.adminName).fontSize(19).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
      if (this.adminEditor.basicGroup) { Text('普通群管理员拥有全部适用的管理权限').fontSize(14).fontColor('#415976').width('100%') }
      ForEach(this.adminEditor.basicGroup ? [] : this.adminEditor.permissions.filter(item => item.editable || item.enabled), (item: AdministratorPermission) => {
        Row({ space: 12 }) {
          Text(item.label).fontSize(15).fontColor('#233650').layoutWeight(1)
          Toggle({ type: ToggleType.Switch, isOn: item.editable ? this.adminKeys.includes(item.key) : item.enabled })
            .enabled(item.editable && !this.busy && !this.adminConfirmation).onChange((enabled: boolean) => {
              this.adminKeys = enabled ? this.adminKeys.filter(key => key !== item.key).concat([item.key]) : this.adminKeys.filter(key => key !== item.key);
            })
        }.width('100%').padding(12).attributeModifier(this.cardGlass)
      }, (item: AdministratorPermission) => item.key)
      if (this.adminConfirmation) {
        Text(this.adminConfirmation === 'remove' ? `撤销 ${this.adminName} 的管理员权限？` : `保存 ${this.adminName} 的管理员权限？`)
          .fontSize(15).fontColor('#233650').width('100%')
        Button('确认变更').id('administrator-confirm').width('100%').enabled(!this.busy).onClick(() => this.perform(() => this.saveAdministrator()))
        Button('取消').width('100%').enabled(!this.busy).onClick(() => { this.adminConfirmation = ''; })
      } else {
        Button(this.adminEditor.basicGroup ? '设为管理员' : '保存权限').width('100%').enabled(!this.busy).onClick(() => { this.adminConfirmation = 'save'; })
        if (this.adminEditor.administrator) {
          Button('撤销管理员身份').width('100%').enabled(!this.busy).onClick(() => { this.adminConfirmation = 'remove'; })
        }
      }
    } else if (!this.busy) {
      Button('返回成员列表').width('100%').onClick(() => this.back())
    }
  }
  @Builder private createChannelBody() {
    TextInput({ text: this.groupTitle, placeholder: '频道名称' }).maxLength(128).enabled(!this.busy && !this.channelConfirm).onChange(value => { this.groupTitle = value; })
    TextArea({ text: this.description, placeholder: '频道简介（可选）' }).maxLength(255).height(100).enabled(!this.busy && !this.channelConfirm).onChange(value => { this.description = value; })
    if (this.channelConfirm) {
      Text(`创建频道「${this.groupTitle.trim()}」？`).fontSize(15).fontColor('#233650').width('100%')
      Button('确认创建').id('channel-create-confirm').width('100%').enabled(!this.busy).onClick(() => this.perform(() => this.createChannel()))
      Button('取消').width('100%').enabled(!this.busy).onClick(() => { this.channelConfirm = ''; })
    } else {
      Button('创建频道').width('100%').enabled(!this.busy && !!this.groupTitle.trim()).onClick(() => { this.channelConfirm = 'create'; })
    }
  }
  @Builder private channelSettingsBody() {
    if (this.channel) {
      if (this.channel.canSetUsername) {
        TextInput({ text: this.channelUsername, placeholder: '公开用户名，留空可移除' }).maxLength(33).enabled(!this.busy && !this.channelConfirm)
          .onChange(value => { this.channelUsername = value; })
        Button('修改公开用户名').width('100%').enabled(!this.busy && !this.channelConfirm && this.channelUsername !== this.channel.username)
          .onClick(() => { this.channelConfirm = 'username'; })
      }
      Text(this.channel.linkedChatId ? '已关联讨论组' : '尚未关联讨论组').fontSize(15).fontColor('#233650').width('100%')
      Button('查找可选讨论组').width('100%').enabled(!this.busy && !this.channelConfirm).onClick(() => this.perform(async () => {
        const social = this.social, channel = this.channel;
        if (!social || !channel) return;
        const groups = await social.discussionCandidates(channel);
        if (this.channelCurrent(social, 'channelSettings')) { this.discussionGroups = groups; if (!groups.length) this.notice = '没有可选的超级群'; }
      }))
      ForEach(this.discussionGroups, (group: ChatSummary) => {
        Button(group.title).width('100%').enabled(!this.busy && !this.channelConfirm && group.id !== this.channel?.linkedChatId)
          .onClick(() => { this.discussionTarget = group.id; this.channelConfirm = 'link'; })
      }, (group: ChatSummary) => `${group.id}`)
      if (this.channel.linkedChatId) {
        Button('解除讨论组关联').width('100%').enabled(!this.busy && !this.channelConfirm)
          .onClick(() => { this.discussionTarget = 0; this.channelConfirm = 'unlink'; })
      }
      if (this.channelConfirm) {
        Text(this.channelConfirm === 'username' ? `将公开用户名改为 ${this.channelUsername.trim() || '空'}？` :
          this.channelConfirm === 'unlink' ? '解除当前讨论组关联？' :
          `关联「${this.discussionGroups.find(group => group.id === this.discussionTarget)?.title || ''}」为讨论组？`).fontSize(15).fontColor('#233650').width('100%')
        Button('确认修改').id('channel-setting-confirm').width('100%').enabled(!this.busy).onClick(() => this.perform(() => this.applyChannelSetting()))
        Button('取消').width('100%').enabled(!this.busy).onClick(() => { this.channelConfirm = ''; })
      }
    }
    Button('刷新频道设置').width('100%').enabled(!this.busy).onClick(() => this.perform(() => this.loadChannel()))
  }
  @Builder private groupEventsBody() {
    if (!this.eventRevealed) { Text('管理日志已隐藏，请回到会话后重新打开。').fontSize(14).fontColor('#718298') }
    else {
    TextInput({ text: this.eventQuery, placeholder: '搜索过去 48 小时的管理日志' }).id('events-query').maxLength(128).enabled(!this.busy)
      .onChange((value: string) => { this.eventQuery = value; this.changeEventFilter(); })
    Scroll() {
      Row({ space: 8 }) {
        Button('全部类别').fontColor('#187CFF').backgroundColor(!this.eventKinds.length ? '#D3E3FC' : '#60FFFFFF').enabled(!this.busy)
          .onClick(() => { this.eventKinds = []; this.changeEventFilter(); })
        ForEach(this.eventChoices, (choice: EventCategory) => {
          Button(choice.label).id(`events-kind-${choice.key}`).fontColor('#187CFF').backgroundColor(this.eventKinds.includes(choice.key) ? '#D3E3FC' : '#60FFFFFF').enabled(!this.busy)
            .onClick(() => { this.eventKinds = this.eventKinds.includes(choice.key) ? this.eventKinds.filter(key => key !== choice.key) : this.eventKinds.concat([choice.key]); this.changeEventFilter(); })
        }, (choice: EventCategory) => `${choice.key}:${this.eventKinds.includes(choice.key)}`)
      }
    }.width('100%').scrollable(ScrollDirection.Horizontal).scrollBar(BarState.Off)
    Text(this.eventActor ? `操作者：${this.eventActorName}` : '操作者：全部，可在结果卡片中选择一个人').fontSize(13).fontColor('#718298').width('100%')
    if (this.eventActor) { Button('清除操作者筛选').enabled(!this.busy).onClick(() => { this.eventActor = 0; this.eventActorName = ''; this.changeEventFilter(); }) }
    Button('应用筛选').id('events-apply').enabled(!this.busy).width('100%').onClick(() => this.perform(() => this.loadGroupEvents(false)))
    if (this.events && this.social?.canReadGroupEvents(this.chatId)) {
      Text('过去 48 小时').fontSize(14).fontColor('#59718F').width('100%')
      if (!this.events.rows.length) { Text('没有更多管理事件').fontSize(15).fontColor('#718298') }
      ForEach(this.events.rows, (event: GroupEventRow) => {
        Column({ space: 6 }) {
          Text(event.action).fontSize(16).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
          Text(`${event.actor} · ${new Date(event.date * 1000).toLocaleString()}`).fontSize(13).fontColor('#718298').width('100%')
          ForEach(event.details, (line: string, index: number) => { Text(line).fontSize(14).fontColor('#4B6481').width('100%').wordBreak(WordBreak.BREAK_WORD) }, (line: string, index: number) => `${event.id}:${index}`)
          if (event.actorUserId && !this.eventActor) {
            Button('只看该操作者').fontSize(12).height(32).fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.busy)
              .onClick(() => { this.eventActor = event.actorUserId; this.eventActorName = event.actor; this.changeEventFilter(); })
          }
        }.width('100%').padding(16).attributeModifier(this.cardGlass)
      }, (event: GroupEventRow) => event.id)
      if (this.events.next) {
        Button('更早的事件').enabled(!this.busy).width('100%').onClick(() => this.perform(() => this.loadGroupEvents(true)))
      }
    }
    Button('刷新日志').enabled(!this.busy).width('100%').onClick(() => this.perform(() => this.loadGroupEvents(false)))
    }
  }
  @Builder private joinRequestsBody() {
    if (this.requests && this.social?.canReviewJoinRequests(this.chatId)) {
      Text(`待处理 ${this.requests.total} 项`).fontSize(14).fontColor('#59718F').width('100%')
      if (!this.requests.rows.length) { Text('当前没有待处理申请').fontSize(15).fontColor('#718298') }
      ForEach(this.requests.rows, (row: JoinRequestRow) => {
        Column({ space: 9 }) {
          Text(row.name).fontSize(16).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
          Text(new Date(row.date * 1000).toLocaleString()).fontSize(12).fontColor('#718298').width('100%')
          if (row.bio) { Text(row.bio.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')).fontSize(14).fontColor('#415976').width('100%').maxLines(5).textOverflow({ overflow: TextOverflow.Ellipsis }) }
          if (this.requestTarget === row.userId) {
            Text(this.requestApproval ? `批准 ${row.name} 加入？` : `拒绝 ${row.name} 的申请？`).fontSize(14).fontColor('#233650').width('100%')
            Row({ space: 8 }) {
              Button('取消').enabled(!this.busy).onClick(() => { this.requestTarget = 0; })
              Button(this.requestApproval ? '确认批准' : '确认拒绝').id('join-request-confirm').enabled(!this.busy && !!this.social?.canReviewJoinRequests(this.chatId))
                .onClick(() => this.perform(() => this.confirmJoinRequest()))
            }
          } else {
            Row({ space: 8 }) {
              Button('批准').enabled(!this.busy && !!this.social?.canReviewJoinRequests(this.chatId))
                .onClick(() => { this.requestTarget = row.userId; this.requestApproval = true; })
              Button('拒绝').enabled(!this.busy && !!this.social?.canReviewJoinRequests(this.chatId))
                .onClick(() => { this.requestTarget = row.userId; this.requestApproval = false; })
            }
          }
        }.width('100%').padding(16).alignItems(HorizontalAlign.Start).attributeModifier(this.cardGlass)
      }, (row: JoinRequestRow) => `${row.userId}:${row.date}`)
      if (this.requests.next) {
        Button('下一页').id('join-requests-next').width('100%').enabled(!this.busy && !this.requestTarget)
          .onClick(() => this.perform(() => this.loadJoinRequests(true)))
      }
    }
    Button('刷新申请').id('join-requests-refresh').width('100%').enabled(!this.busy)
      .onClick(() => this.perform(() => this.loadJoinRequests(false)))
  }

  @Builder private membersBody() {
    TextInput({ text: this.query, placeholder: '按成员姓名或用户名搜索' }).onChange(value => this.query = value)
    Button('搜索成员').enabled(!this.busy).onClick(() => this.perform(() => this.loadMembers(false)))
    ForEach(this.members, (member: MemberSummary) => { this.memberRow(member) }, (member: MemberSummary) => `${member.user.id}`)
    if (!this.members.length && !this.busy) { Text('没有匹配的成员').fontSize(14).fontColor('#718298') }
    if (this.nextOffset < this.total) { Button('加载更多成员').enabled(!this.busy).onClick(() => this.perform(() => this.loadMembers(true))) }
  }
  @Builder private contactsBody() {
    Text('仅使用 Telegram 联系人，不读取设备通讯录。').fontSize(13).fontColor('#718298').width('100%')
    TextInput({ text: this.query, placeholder: '搜索已加载的姓名或 @用户名', controller: this.contactsInput }).id('contacts-query').maxLength(128).onChange(value => this.query = value)
    Row({ space: 12 }) {
      Text(`已加载 ${this.contacts.length} 位 · 已检查 ${this.nextOffset}/${this.total} 条记录`).id('contacts-count').fontSize(12).fontColor('#718298').layoutWeight(1)
      Button('清空').id('contacts-clear').enabled(!this.busy && !!this.query).onClick(() => { this.query = ''; })
      Button('刷新').id('contacts-refresh').enabled(!this.busy).onClick(() => this.perform(async () => { await this.loadContacts(false); }))
    }.width('100%')
    ForEach(directoryContacts(this.contacts, this.query), (user: UserSummary) => {
      Row({ space: 12 }) {
        UserAvatar({ userId: user.id, name: user.name, diameter: 44 })
        Column({ space: 4 }) {
          Text(user.name).fontSize(16).fontColor('#233650')
          if (user.username) { Text(`@${user.username}`).fontSize(12).fontColor('#718298') }
        }.layoutWeight(1).alignItems(HorizontalAlign.Start)
        Text('查看资料 ›').fontSize(12).fontColor('#187CFF')
      }.id(`contacts-user-${user.id}`).width('100%').padding(14).borderRadius(18).backgroundColor('#80FFFFFF')
        .onClick(() => this.perform(async () => { this.contactsInput.stopEditing(); this.previous = 'contacts'; await this.loadUser(user.id); }))
    }, (user: UserSummary) => `${user.id}:${user.name}:${user.username}`)
    if (!directoryContacts(this.contacts, this.query).length && !this.busy) {
      Text(this.query ? '已加载联系人中没有匹配项' : '暂无 Telegram 联系人').id('contacts-empty').fontSize(14).fontColor('#718298')
    }
    if (this.nextOffset < this.total && this.contacts.length < 200) {
      Button('加载更多联系人').id('contacts-more').enabled(!this.busy).onClick(() => this.perform(() => this.loadContacts(true)))
    }
    if (this.contacts.length >= 200 && this.nextOffset < this.total) { Text('已达本页 200 位上限，可在公开聊天搜索中按用户名查找其他联系人。').id('contacts-limit').fontSize(12).fontColor('#718298') }
  }
  @Builder private contactPicker() {
    if (this.screen === 'create') { TextInput({ text: this.groupTitle, placeholder: '群名称' }).maxLength(128).onChange(value => this.groupTitle = value) }
    Text(`已选择 ${this.selected.length} 位联系人`).fontSize(14).fontColor('#718298')
    TextInput({ text: this.query, placeholder: '搜索已加载的联系人' }).onChange(value => this.query = value)
    ForEach(this.contacts.filter(user => !this.query || `${user.name} ${user.username}`.toLowerCase().includes(this.query.toLowerCase())),
      (user: UserSummary) => {
        Row({ space: 10 }) {
          UserAvatar({ userId: user.id, name: user.name, diameter: 40 })
          Text(user.name).fontSize(15).fontColor('#233650').layoutWeight(1)
          Text(this.selected.includes(user.id) ? '已选择' : '选择').fontSize(13).fontColor('#187CFF')
        }.width('100%').padding(12).backgroundColor(this.selected.includes(user.id) ? '#CCE0EDFE' : Color.Transparent).borderRadius(16)
          .onClick(() => { this.selected = this.selected.includes(user.id) ? this.selected.filter(id => id !== user.id) : this.selected.concat([user.id]); })
      }, (user: UserSummary) => `${user.id}`)
    if (!this.contacts.length && !this.busy) { Text('暂无联系人，可先扫码添加').fontSize(14).fontColor('#718298') }
    if (this.nextOffset < this.total) { Button('加载更多联系人').enabled(!this.busy).onClick(() => this.perform(() => this.loadContacts(true))) }
    Button(this.screen === 'create' ? '确认创建群聊' : '确认邀请').width('100%').enabled(!this.busy &&
      (this.screen === 'create' ? !!this.groupTitle.trim() : this.selected.length > 0)).onClick(() => this.perform(async () => {
      if (this.screen === 'create') {
        const result = await this.social!.createGroup(this.groupTitle, this.selected); if (!this.active) return;
        this.notice = result.notice; this.onChat(result.chat, result.notice);
      } else {
        const notice = await this.social!.inviteMembers(this.chatId, this.selected); if (this.active) this.notice = notice;
      }
    }))
  }
  build() {
    Column() {
      if (this.screen === 'secretCreate') {
        SecretChatPanel({ userId: this.user.id, demo: this.demo, onClose: () => this.screen = 'profile',
          onBackHandler: (handler: (() => void) | undefined) => this.childBack = handler,
          onCreated: (chat: ChatSummary) => { if (this.active) this.onChat(chat, '秘密聊天状态已读取'); } })
      } else if (this.screen === 'blocking') {
        BlockingPanel({ kind: 'user', senderId: this.user.id, demo: this.demo,
          onClose: () => { this.screen = 'profile'; this.error = ''; this.notice = ''; },
          onBackHandler: (handler: (() => void) | undefined) => { this.childBack = handler; },
          onBusyChange: (busy: boolean) => { this.busy = busy; this.onBusyChange(busy); } })
      } else if (this.screen === 'messageLink') {
        MessageLinkPanel({ initialLink: this.messageUri, demo: this.demo, onConsumed: () => { this.messageUri = ''; },
          onBackHandler: (handler: (() => void) | undefined) => { this.childBack = handler; },
          onBusyChange: (busy: boolean) => { this.busy = busy; this.onBusyChange(busy); },
          onClose: () => { if (this.mode === 'link') this.onClose(); else this.screen = this.previous; }, onOpen: this.onMessage })
      } else if (this.screen === 'proxyImport') {
        ProxyImportPanel({ demo: this.demo, initialLink: this.proxyLink, onConsumed: () => { this.proxyLink = ''; },
          onBusyChange: (busy: boolean) => { this.busy = busy; this.onBusyChange(busy); },
          onClose: () => { this.proxyLink = ''; this.screen = this.previous; },
          onSaved: () => { this.proxyLink = ''; this.screen = 'scan'; this.notice = '代理已导入，可到设置查看状态'; }
        })
      } else {
      Row({ space: 12 }) {
        Button('返回').id('social-back').fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.back())
        Text(this.title()).fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
        if (this.demo) { Text('演示').fontSize(12).fontColor('#B87923') }
      }.width('100%').padding(14).attributeModifier(this.glass)
      Scroll() {
        Column({ space: 14 }) {
          if (this.busy) { Text('处理中…').fontSize(13).fontColor('#718298') }
          if (this.error) { Text(this.error).id('social-error').fontSize(14).fontColor('#B44739').width('100%') }
          if (this.notice) { Text(this.notice).id('social-notice').fontSize(14).fontColor('#187CFF').width('100%') }
          if (this.screen === 'scan') { this.scanBody() }
          else if (this.screen === 'profile') { this.userBody() }
          else if (this.screen === 'contacts') { this.contactsBody() }
          else if (this.screen === 'group') { this.groupBody() }
          else if (this.screen === 'joinRequests') { this.joinRequestsBody() }
          else if (this.screen === 'administrator') { this.administratorBody() }
          else if (this.screen === 'groupEvents') { this.groupEventsBody() }
          else if (this.screen === 'createChannel') { this.createChannelBody() }
          else if (this.screen === 'channelSettings') { this.channelSettingsBody() }
          else if (this.screen === 'members' || this.screen === 'mention') { this.membersBody() }
          else if (this.screen === 'create' || this.screen === 'inviteMembers') { this.contactPicker() }
          else if (this.screen === 'linkPreview') { this.inviteBody() }
          else if (this.screen === 'albumChoices') {
            Text('图片中有多个二维码，请选择要查看的内容。').fontSize(15).fontColor('#718298')
            ForEach(this.qrCandidates, (item: QrCandidate) => {
              Button(item.label).id(`qr-choice-${item.id}`).enabled(!this.busy).width('100%')
                .onClick(() => this.perform(() => this.resolve(this.album!.value(item.id), 'albumChoices')))
            }, (item: QrCandidate) => `${item.id}:${item.label}`)
            Button('重新选图').id('qr-choose-again').enabled(!this.busy).onClick(() => this.perform(() => this.scanAlbum()))
          }
          else if (this.screen === 'qrImage') {
            Text('原始合成测试图。先保存到相册，再返回选图识别；不会访问 Telegram。').fontSize(14).fontColor('#718298').width('100%')
            Select([{ value: '联系人码' }, { value: '群邀请' }, { value: '两个二维码' }, { value: '非 Telegram 链接' }, { value: '无二维码图片' }])
              .id('qr-demo-kind').selected(['alice', 'group', 'multiple', 'invalid', 'empty'].indexOf(this.qrDemoName))
              .value(['联系人码', '群邀请', '两个二维码', '非 Telegram 链接', '无二维码图片'][['alice', 'group', 'multiple', 'invalid', 'empty'].indexOf(this.qrDemoName)])
              .enabled(!this.busy).onSelect((index: number) => { this.demoQr(index); this.notice = ''; this.error = ''; })
            Image(this.qrDemoImage).id('qr-demo-image').width('100%').height(320).objectFit(ImageFit.Contain).backgroundColor(Color.White)
            this.saveQrButton(true)
          }
          else if (this.screen === 'myCode') {
            if (this.codeExpired) { Text('二维码已过期，请返回刷新').fontSize(16).fontColor('#B87923') }
            else { QRCode(this.myCode).id('my-qr-code').width(240).height(240).padding(16).backgroundColor(Color.White) }
            Text(this.expiresText).fontSize(12).fontColor('#718298')
            Text(this.myCode).fontSize(12).fontColor('#187CFF').copyOption(CopyOptions.LocalDevice).width('100%')
            if (!this.codeExpired) { this.saveQrButton(false) }
          }
        }.padding(20).width('100%').constraintSize({ maxWidth: 680 })
      }.layoutWeight(1).width('100%')
      }
    }.width('100%').height('100%').padding({ top: 10, bottom: 4 })
  }
}
