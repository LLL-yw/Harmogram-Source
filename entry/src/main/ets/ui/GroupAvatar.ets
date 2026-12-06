import { AppSession } from '../platform/AppSession';
import { avatarInitial } from '../core/UserIdentity';
import { AvatarIdentity } from '../core/AvatarIdentity';
import { groupAvatarIdentity } from '../core/GroupAvatarIdentity';
import { MediaFiles } from '../platform/MediaFiles';
import { canFetchChatPhoto } from '../core/ChatPhoto';

@Component
export struct GroupAvatar {
  @Prop @Watch('refresh') chatId: number = 0;
  @Prop name: string = '';
  @Prop diameter: number = 48;
  @State private channel: boolean = false;
  @State private path: string = '';
  @State private photoLoaded: boolean = false;
  @State private failedPath: string = '';
  private requesting: boolean = false;
  @State private identity: AvatarIdentity = { kind: '', symbol: '', label: '' };
  private active: boolean = false;
  private unsubscribe: (() => void) | undefined;

  aboutToAppear(): void {
    this.active = true;
    this.unsubscribe = AppSession.current?.store.subscribe(() => this.refresh());
    this.refresh();
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.unsubscribe = undefined; }
  private refresh(): void {
    if (!this.active) return;
    const store = AppSession.current?.store, chat = store?.getChat(this.chatId);
    const nextPath = chat?.avatarPath || '';
    if (this.path !== nextPath) { this.path = nextPath && MediaFiles.available(nextPath) ? nextPath : ''; this.photoLoaded = false; this.failedPath = ''; }
    this.channel = chat?.kind === 'channel';
    const identity = groupAvatarIdentity(chat, store?.getGroupBase(this.chatId));
    if (identity.kind !== this.identity.kind || identity.symbol !== this.identity.symbol || identity.label !== this.identity.label) this.identity = identity;
    const service = AppSession.current, file = store?.getFile(chat?.avatarFileId || 0);
    if (service && canFetchChatPhoto(file) && !this.requesting && service.store.downloadingCount() < 3) {
      this.requesting = true;
      service.downloads.download(file!.id).catch(() => {}).finally(() => { this.requesting = false; this.refresh(); });
    }
  }
  @Builder private photo(path: string) {
    Image(MediaFiles.uri(path)).id(this.photoLoaded ? `group-avatar-photo-ready-${this.chatId}` : `group-avatar-photo-loading-${this.chatId}`)
      .width(this.diameter).height(this.diameter).objectFit(ImageFit.Cover).borderRadius(this.diameter * 0.35).border({ width: 1, color: '#70FFFFFF' })
      .onComplete(() => { if (this.path === path) this.photoLoaded = true; }).onError(() => { if (this.path === path) { this.failedPath = path; this.photoLoaded = false; } })
  }
  build() {
    Stack({ alignContent: Alignment.BottomEnd }) {
      if (this.path && this.path !== this.failedPath) { this.photo(this.path) } else {
      Text(avatarInitial(this.name)).fontSize(this.diameter * 0.40).fontWeight(FontWeight.Medium).fontColor(Color.White)
        .width(this.diameter).height(this.diameter).textAlign(TextAlign.Center)
        .linearGradient({ angle: 140, colors: this.channel ? [['#78BFE0', 0], ['#3B83C9', 1]] : [['#8AACE3', 0], ['#7777BA', 1]] })
        .borderRadius(this.diameter * 0.35).border({ width: 1, color: '#70FFFFFF' })
      }
      if (this.identity.kind) {
        Text(this.identity.symbol).id(`group-avatar-badge-${this.chatId}`).accessibilityText(this.identity.label)
          .fontSize(Math.min(22, Math.max(14, this.diameter * 0.36)) * 0.7).fontWeight(FontWeight.Bold).fontColor(Color.White)
          .width(Math.min(22, Math.max(14, this.diameter * 0.36))).height(Math.min(22, Math.max(14, this.diameter * 0.36)))
          .textAlign(TextAlign.Center).backgroundColor(this.identity.kind === 'warning' ? '#B63126' : '#187CFF')
          .border({ width: 1.5, color: Color.White }).borderRadius(14)
      }
    }.id(`group-avatar-${this.chatId}`).width(this.diameter).height(this.diameter)
      .accessibilityText(this.identity.label ? `${this.name}，${this.identity.label}` : this.name)
  }
}
