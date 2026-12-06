import { FolderSubmissionJournal, FolderSubmissionMarker, FolderSubmissionOwner } from '../core/FolderSubmissionJournal';
import { FolderSubmissionAssets } from '../platform/FolderSubmissionAssets';

@Component
export struct FolderStorageDiagnostic {
  @Prop disabled: boolean = false;
  @State private expanded: boolean = false;
  @State private busy: boolean = false;
  @State private checked: boolean = false;
  @State private exists: boolean = false;
  @State private status: string = '';
  @State private error: string = '';
  private active: boolean = false;
  private marker: FolderSubmissionMarker | undefined;
  private owner: FolderSubmissionOwner = { mode: 'demo', userId: 1000 };
  private journal: FolderSubmissionJournal = new FolderSubmissionJournal(new FolderSubmissionAssets('diagnostic'));
  aboutToAppear(): void { this.active = true; }
  aboutToDisappear(): void { this.active = false; }
  private async run(action: string): Promise<void> {
    if (this.busy || this.disabled || !this.active) return;
    if (action !== 'read' && !this.checked || action === 'write' && this.exists || action === 'clear' && !this.marker) return;
    this.busy = true; this.error = '';
    try {
      let marker: FolderSubmissionMarker | undefined;
      if (action === 'write') marker = await this.journal.reserve(this.owner, Date.now());
      else if (action === 'clear') { await this.journal.clear(this.owner, this.marker!); marker = await this.journal.load(this.owner); }
      else marker = await this.journal.load(this.owner);
      if (!this.active) return;
      this.marker = marker; this.checked = true; this.exists = !!marker;
      this.status = marker ? '已读取：合成文件夹未确认标记' : '已读取：无合成文件夹标记';
    } catch (error) {
      if (!this.active) return;
      this.checked = false; this.marker = undefined; this.exists = false;
      this.error = error instanceof Error ? error.message : '文件夹存储检查失败，请重新读取';
      this.status = '';
    } finally { if (this.active) this.busy = false; }
  }
  build() {
    Column({ space: 10 }) {
      Button(this.expanded ? '收起文件夹存储诊断' : '本地文件夹存储诊断').id('folder-storage-open').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.disabled && !this.busy).onClick(() => { this.expanded = !this.expanded; })
      if (this.expanded) {
        Text('独立文件夹诊断 · ASSET').id('folder-storage-title').fontSize(16).fontColor('#233650').width('100%')
        Text('只读写一条合成创建标记，不创建文件夹、不发送消息、不处理真实账号。此诊断独立于文件夹创建流程。').id('folder-storage-scope').fontSize(12).fontColor('#62758E').width('100%')
        Button(this.busy ? '正在检查…' : '读取合成创建标记').id('folder-storage-read').width('100%').enabled(!this.disabled && !this.busy).onClick(() => this.run('read'))
        Button('写入一条合成创建标记').id('folder-storage-write').width('100%').enabled(!this.disabled && !this.busy && this.checked && !this.exists).onClick(() => this.run('write'))
        Button('清理已读取的合成创建标记').id('folder-storage-clear').width('100%').enabled(!this.disabled && !this.busy && this.checked && this.exists).onClick(() => this.run('clear'))
        if (this.status) { Text(this.status).id('folder-storage-status').fontSize(14).fontColor('#317D54').width('100%') }
        if (this.error) { Text(this.error).id('folder-storage-error').fontSize(13).fontColor('#B44739').width('100%') }
        Text('与投票及正式创建区隔离。仅保留操作、模式、账号、随机令牌和时间，不保存名称、成员或规则；不自动清除未知结果。').fontSize(11).fontColor('#718298').width('100%')
        Text('正常应用重启测试不能证明突然断电或多进程并发保证。').fontSize(11).fontColor('#718298').width('100%')
      }
    }.width('100%')
  }
}
