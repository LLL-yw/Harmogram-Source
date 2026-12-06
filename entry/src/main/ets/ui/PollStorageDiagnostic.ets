import { PollSubmissionJournal, PollSubmissionMarker, PollSubmissionOwner } from '../core/PollSubmissionJournal';
import { PollSubmissionAssets } from '../platform/PollSubmissionAssets';

@Component
export struct PollStorageDiagnostic {
  @Prop disabled: boolean = false;
  @State private expanded: boolean = false;
  @State private busy: boolean = false;
  @State private checked: boolean = false;
  @State private exists: boolean = false;
  @State private status: string = '';
  @State private error: string = '';
  private active: boolean = false;
  private marker: PollSubmissionMarker | undefined;
  private owner: PollSubmissionOwner = { mode: 'demo', userId: 1000 };
  private journal: PollSubmissionJournal = new PollSubmissionJournal(new PollSubmissionAssets('diagnostic'));
  aboutToAppear(): void { this.active = true; }
  aboutToDisappear(): void { this.active = false; }
  private async run(action: string): Promise<void> {
    if (this.busy || this.disabled || !this.active) return;
    if (action !== 'read' && !this.checked || action === 'write' && this.exists || action === 'clear' && !this.marker) return;
    this.busy = true; this.error = '';
    try {
      let marker: PollSubmissionMarker | undefined;
      if (action === 'write') marker = await this.journal.reserve(this.owner, 8, Date.now());
      else if (action === 'clear') { await this.journal.clear(this.owner, this.marker!); marker = await this.journal.load(this.owner, 8); }
      else marker = await this.journal.load(this.owner, 8);
      if (!this.active) return;
      this.marker = marker; this.checked = true; this.exists = !!marker;
      this.status = marker ? '已读取：合成未确认标记' : '已读取：无合成标记';
    } catch (error) {
      if (!this.active) return;
      this.checked = false; this.marker = undefined; this.exists = false;
      this.error = error instanceof Error ? error.message : '存储检查失败，请重新读取';
      this.status = '';
    } finally { if (this.active) this.busy = false; }
  }
  build() {
    Column({ space: 10 }) {
      Button(this.expanded ? '收起提交保护存储诊断' : '本地提交保护存储诊断').id('poll-storage-open').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.disabled && !this.busy).onClick(() => { this.expanded = !this.expanded; })
      if (this.expanded) {
        Text('独立合成诊断 · ASSET').id('poll-storage-title').fontSize(16).fontColor('#233650').width('100%')
        Text('仅测试一条离线标记的写入、重启后读取与清理。不发送消息，不处理真实账号。此诊断独立于投票发送流程。').id('poll-storage-scope').fontSize(12).fontColor('#62758E').width('100%')
        Button(this.busy ? '正在检查…' : '读取合成标记').id('poll-storage-read').width('100%').enabled(!this.disabled && !this.busy).onClick(() => this.run('read'))
        Button('写入一条合成标记').id('poll-storage-write').width('100%').enabled(!this.disabled && !this.busy && this.checked && !this.exists).onClick(() => this.run('write'))
        Button('清理已读取的合成标记').id('poll-storage-clear').width('100%').enabled(!this.disabled && !this.busy && this.checked && this.exists).onClick(() => this.run('clear'))
        if (this.status) { Text(this.status).id('poll-storage-status').fontSize(14).fontColor('#317D54').width('100%') }
        if (this.error) { Text(this.error).id('poll-storage-error').fontSize(13).fontColor('#B44739').width('100%') }
        Text('诊断区与正式提交区隔离；只验证正常进程重启，不能证明突然断电后的落盘保证。').fontSize(11).fontColor('#718298').width('100%')
      }
    }.width('100%')
  }
}
