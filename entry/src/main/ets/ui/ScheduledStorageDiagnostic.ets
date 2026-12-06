import { ScheduledSubmissionJournal, ScheduledSubmissionMarker, ScheduledSubmissionOwner } from '../core/ScheduledSubmissionJournal';
import { ScheduledSubmissionAssets } from '../platform/ScheduledSubmissionAssets';

@Component
export struct ScheduledStorageDiagnostic {
  @Prop disabled: boolean = false;
  @State private expanded: boolean = false;
  @State private busy: boolean = false;
  @State private checked: boolean = false;
  @State private exists: boolean = false;
  @State private status: string = '';
  @State private identity: string = '';
  @State private error: string = '';
  private active: boolean = false;
  private marker: ScheduledSubmissionMarker | undefined;
  private owner: ScheduledSubmissionOwner = { mode: 'demo', userId: 1000 };
  private journal: ScheduledSubmissionJournal = new ScheduledSubmissionJournal(new ScheduledSubmissionAssets('diagnostic'));
  aboutToAppear(): void { this.active = true; }
  aboutToDisappear(): void { this.active = false; }
  private async run(action: string): Promise<void> {
    if (this.busy || this.disabled || !this.active) return;
    if (action !== 'read' && !this.checked || action === 'write' && this.exists || action === 'clear' && !this.marker) return;
    this.busy = true; this.error = '';
    try {
      let marker: ScheduledSubmissionMarker | undefined;
      if (action === 'write') marker = await this.journal.reserve(this.owner, -1000123, Date.now());
      else if (action === 'clear') { await this.journal.clear(this.owner, this.marker!); marker = await this.journal.load(this.owner); }
      else marker = await this.journal.load(this.owner);
      if (!this.active) return;
      this.marker = marker; this.checked = true; this.exists = !!marker;
      this.status = marker ? '已读取：合成定时文字未确认标记' : '已读取：无合成定时文字标记';
      this.identity = marker ? `${marker.chatId}/${marker.token}/${marker.createdAt}` : '';
    } catch (error) {
      if (!this.active) return;
      this.checked = false; this.marker = undefined; this.exists = false; this.identity = '';
      this.error = error instanceof Error ? error.message : '定时文字存储检查失败，请重新读取';
      this.status = '';
    } finally { if (this.active) this.busy = false; }
  }
  build() {
    Column({ space: 10 }) {
      Button(this.expanded ? '收起定时文字存储诊断' : '本地定时文字存储诊断').id('scheduled-storage-open').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.disabled && !this.busy).onClick(() => { this.expanded = !this.expanded; })
      if (this.expanded) {
        Text('独立定时文字诊断 · ASSET').id('scheduled-storage-title').fontSize(16).fontColor('#233650').width('100%')
        Text('只读写一条合成提交标记，不创建定时消息、不发送消息、不处理真实账号。此诊断独立于定时文字创建流程。').id('scheduled-storage-scope').fontSize(12).fontColor('#62758E').width('100%')
        Button(this.busy ? '正在检查…' : '读取合成定时标记').id('scheduled-storage-read').width('100%').enabled(!this.disabled && !this.busy).onClick(() => this.run('read'))
        Button('写入一条合成定时标记').id('scheduled-storage-write').width('100%').enabled(!this.disabled && !this.busy && this.checked && !this.exists).onClick(() => this.run('write'))
        Button('清理已读取的合成定时标记').id('scheduled-storage-clear').width('100%').enabled(!this.disabled && !this.busy && this.checked && this.exists).onClick(() => this.run('clear'))
        if (this.status) { Text(this.status).id('scheduled-storage-status').fontSize(14).fontColor('#317D54').width('100%') }
        if (this.identity) { Text(this.identity).id('scheduled-storage-marker').fontSize(10).fontColor('#718298').width('100%') }
        if (this.error) { Text(this.error).id('scheduled-storage-error').fontSize(13).fontColor('#B44739').width('100%') }
        Text('独立于正式提交区、投票与文件夹。仅保留操作、模式、账号、目标、随机令牌和时间，不保存正文或计划时间；不自动清除未知结果。').fontSize(11).fontColor('#718298').width('100%')
        Text('正常应用重启测试不能证明突然断电或多进程并发保证。').fontSize(11).fontColor('#718298').width('100%')
      }
    }.width('100%')
  }
}
