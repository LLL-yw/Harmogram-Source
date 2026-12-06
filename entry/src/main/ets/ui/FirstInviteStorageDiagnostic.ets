import { FirstInviteSubmissionJournal, FirstInviteSubmissionMarker, FirstInviteSubmissionOwner } from '../core/FirstInviteSubmissionJournal';
import { FirstInviteSubmissionAssets } from '../platform/FirstInviteSubmissionAssets';

@Component
export struct FirstInviteStorageDiagnostic {
  @Prop disabled: boolean = false;
  @State private expanded: boolean = false;
  @State private busy: boolean = false;
  @State private checked: boolean = false;
  @State private exists: boolean = false;
  @State private status: string = '';
  @State private error: string = '';
  private active: boolean = false;
  private marker: FirstInviteSubmissionMarker | undefined;
  private owner: FirstInviteSubmissionOwner = { mode: 'demo', userId: 1000 };
  private journal: FirstInviteSubmissionJournal = new FirstInviteSubmissionJournal(new FirstInviteSubmissionAssets('diagnostic'));
  aboutToAppear(): void { this.active = true; }
  aboutToDisappear(): void { this.active = false; }
  private async run(action: string): Promise<void> {
    if (this.busy || this.disabled || !this.active) return;
    if (action !== 'read' && !this.checked || action === 'write' && this.exists || action === 'clear' && !this.marker) return;
    this.busy = true; this.error = '';
    try {
      let marker: FirstInviteSubmissionMarker | undefined;
      if (action === 'write') marker = await this.journal.reserve(this.owner, 4, Date.now());
      else if (action === 'clear') { await this.journal.clear(this.owner, this.marker!); marker = await this.journal.load(this.owner); }
      else marker = await this.journal.load(this.owner);
      if (!this.active) return;
      this.marker = marker; this.checked = true; this.exists = !!marker;
      this.status = marker ? '已读取：合成首次邀请未确认标记' : '已读取：无合成首次邀请标记';
    } catch (error) {
      if (!this.active) return;
      this.checked = false; this.marker = undefined; this.exists = false;
      this.error = error instanceof Error ? error.message : '首次邀请存储检查失败，请重新读取';
      this.status = '';
    } finally { if (this.active) this.busy = false; }
  }
  build() {
    Column({ space: 10 }) {
      Button(this.expanded ? '收起首次邀请存储诊断' : '本地首次邀请存储诊断').id('first-invite-storage-open').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.disabled && !this.busy).onClick(() => { this.expanded = !this.expanded; })
      if (this.expanded) {
        Text('独立首次邀请诊断 · ASSET').id('first-invite-storage-title').fontSize(16).fontColor('#233650').width('100%')
        Text('只读写一条合成创建标记，不创建邀请链接、不发送消息、不处理真实账号。此诊断独立于实际首次分享事务，当前不恢复正式邀请写入门禁。').id('first-invite-storage-scope').fontSize(12).fontColor('#62758E').width('100%')
        Button(this.busy ? '正在检查…' : '读取合成创建标记').id('first-invite-storage-read').width('100%').enabled(!this.disabled && !this.busy).onClick(() => this.run('read'))
        Button('写入一条合成创建标记').id('first-invite-storage-write').width('100%').enabled(!this.disabled && !this.busy && this.checked && !this.exists).onClick(() => this.run('write'))
        Button('清理已读取的合成创建标记').id('first-invite-storage-clear').width('100%').enabled(!this.disabled && !this.busy && this.checked && this.exists).onClick(() => this.run('clear'))
        if (this.status) { Text(this.status).id('first-invite-storage-status').fontSize(14).fontColor('#317D54').width('100%') }
        if (this.error) { Text(this.error).id('first-invite-storage-error').fontSize(13).fontColor('#B44739').width('100%') }
        Text('与文件夹创建、投票及正式首建区隔离。仅保留操作、模式、账号、文件夹编号、随机令牌和时间；不保存名称、链接、成员或规则，不自动清除未知结果。').fontSize(11).fontColor('#718298').width('100%')
        Text('正常应用重启测试不能证明突然断电或多进程并发保证。').fontSize(11).fontColor('#718298').width('100%')
      }
    }.width('100%')
  }
}
