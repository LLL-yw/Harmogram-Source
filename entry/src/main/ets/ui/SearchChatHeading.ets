import { AppSession } from '../platform/AppSession';
import { AvatarIdentity, avatarIdentity } from '../core/AvatarIdentity';
import { groupAvatarIdentity } from '../core/GroupAvatarIdentity';
import { avatarInitial, displayUserText } from '../core/UserIdentity';
import { GroupAvatar } from './GroupAvatar';
import { UserAvatar } from './UserAvatar';
@Component
export struct SearchChatHeading {
  @Prop @Watch('refresh') chatId: number = 0;
  @Prop title: string = '';
  @State private kind: string = '';
  @State private peerId: number = 0;
  @State private name: string = '';
  @State private identity: AvatarIdentity = { kind: '', symbol: '', label: '' };
  private active: boolean = false;
  private unsubscribe: (() => void) | undefined;
  aboutToAppear(): void { this.active = true; this.unsubscribe = AppSession.current?.store.subscribe(() => this.refresh()); this.refresh(); }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); }
  private refresh(): void {
    if (!this.active) return;
    const store = AppSession.current?.store, chat = store?.getChat(this.chatId);
    this.kind = chat?.kind || ''; this.peerId = chat?.peerId || 0; this.name = displayUserText(chat?.title || this.title, 128);
    const identity = this.kind === 'private' ? avatarIdentity(store?.getUser(this.peerId)) : groupAvatarIdentity(chat, store?.getGroupBase(this.chatId));
    if (identity.kind !== this.identity.kind || identity.label !== this.identity.label || identity.symbol !== this.identity.symbol) this.identity = identity;
  }
  build() {
    Row({ space: 10 }) {
      if (this.kind === 'group' || this.kind === 'supergroup' || this.kind === 'channel') { GroupAvatar({ chatId: this.chatId, name: this.name, diameter: 36 }) }
      else if (this.kind === 'private' && this.peerId) { UserAvatar({ userId: this.peerId, name: this.name, diameter: 36 }) }
      else { Text(avatarInitial(this.name || this.title)).fontSize(17).fontColor(Color.White).width(36).height(36).textAlign(TextAlign.Center).backgroundColor('#7C9DCC').borderRadius(13) }
      Column({ space: 3 }) {
        Text(this.name || this.title).id(`search-chat-title-${this.chatId}`).fontSize(15).fontWeight(FontWeight.Medium).fontColor('#345A87').maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }).width('100%')
        if (this.identity.kind) { Text(this.identity.label).id(`search-chat-identity-${this.chatId}`).fontSize(11).fontColor(this.identity.kind === 'warning' ? '#B44739' : '#597CA8').maxLines(2).width('100%') }
      }.layoutWeight(1).alignItems(HorizontalAlign.Start)
    }.width('100%')
  }
}
