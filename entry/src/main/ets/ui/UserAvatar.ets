import { AppSession } from '../platform/AppSession';
import { MediaFiles } from '../platform/MediaFiles';
import { avatarInitial } from '../core/UserIdentity';
import { AvatarIdentity, avatarIdentity } from '../core/AvatarIdentity';

@Component
export struct UserAvatar {
  @Prop @Watch('refresh') userId: number = 0;
  @Prop name: string = '';
  @Prop diameter: number = 36;
  @State private path: string = '';
  @State private identity: AvatarIdentity = { kind: '', symbol: '', label: '' };
  private unsubscribe: (() => void) | undefined = undefined;
  private active: boolean = false;
  private requesting: boolean = false;
  aboutToAppear(): void {
    this.active = true;
    this.unsubscribe = AppSession.current?.store.subscribe(() => this.refresh());
    this.refresh();
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.unsubscribe = undefined; }
  private refresh(): void {
    if (!this.active) return;
    const service = AppSession.current;
    const user = service?.store.getUser(this.userId);
    this.path = user?.avatarPath || '';
    const identity = avatarIdentity(user);
    if (identity.kind !== this.identity.kind || identity.symbol !== this.identity.symbol || identity.label !== this.identity.label) {
      this.identity = identity;
    }
    const file = service?.store.getFile(user?.avatarFileId || 0);
    if (service && file && !this.requesting && !file.completed && !file.downloading && file.canDownload &&
      !file.error && service.store.downloadingCount() < 3) {
      this.requesting = true;
      service.downloads.download(file.id).catch(() => {}).finally(() => { this.requesting = false; this.refresh(); });
    }
  }
  build() {
    Stack({ alignContent: Alignment.BottomEnd }) {
      if (this.path) {
        Image(MediaFiles.uri(this.path)).width(this.diameter).height(this.diameter).objectFit(ImageFit.Cover).borderRadius(this.diameter / 2)
      } else {
        Text(avatarInitial(this.name)).fontSize(this.diameter * 0.42).fontColor(Color.White)
          .width(this.diameter).height(this.diameter).textAlign(TextAlign.Center)
          .backgroundColor(this.userId % 2 ? '#70AEA9' : '#7C9DCC').borderRadius(this.diameter / 2)
      }
      if (this.identity.kind) {
        Text(this.identity.symbol).id(`user-avatar-badge-${this.userId}`).accessibilityText(this.identity.label)
          .fontSize(Math.min(18, Math.max(12, this.diameter * 0.36)) * 0.7).fontWeight(FontWeight.Bold).fontColor(Color.White)
          .width(Math.min(18, Math.max(12, this.diameter * 0.36))).height(Math.min(18, Math.max(12, this.diameter * 0.36)))
          .textAlign(TextAlign.Center).backgroundColor(this.identity.kind === 'warning' ? '#B63126' : '#187CFF')
          .border({ width: 1.5, color: Color.White }).borderRadius(12)
      }
    }.width(this.diameter).height(this.diameter).accessibilityText(this.identity.label ? `${this.name}，${this.identity.label}` : this.name)
  }
}
