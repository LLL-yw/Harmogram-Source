import { PollCreation, PollCreationSnapshot, emptyPollCreation } from '../core/PollCreation';
import { AppSession } from '../platform/AppSession';
import { ContentScope } from '../core/ContentProtection';
import { GlassStyle } from './GlassStyle';

@Component
export struct PollCreationPanel {
  @Prop chatId: number = 0;
  @Prop demo: boolean = false;
  onClose: () => void = () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: PollCreationSnapshot = emptyPollCreation();
  @State private error: string = '';
  private actor: PollCreation | undefined;
  private scope: number = 0;
  private active: boolean = false;
  private unsubscribe: (() => void) | undefined;
  private content: ContentScope | undefined;
  private glass: GlassStyle = new GlassStyle(false, false, 26);
  aboutToAppear(): void {
    this.active = true; this.actor = AppSession.current?.pollCreation;
    this.content = AppSession.content?.open(); this.content?.update([this.chatId]);
    this.onBackHandler(() => { if (!this.state.busy) this.onClose(); });
    this.unsubscribe = this.actor?.subscribe(() => {
      if (!this.active) return;
      const next = this.actor!.snapshot();
      if (!next.chatId) { this.onClose(); return; }
      if (next.scope === this.scope) this.state = next;
    });
    this.load();
  }
  aboutToDisappear(): void { this.active = false; this.unsubscribe?.(); this.content?.close(); this.actor?.close(this.scope); this.onBackHandler(undefined); }
  private async load(): Promise<void> {
    if (this.state.busy || this.state.loading) return;
    try { this.error = ''; const work = this.actor?.open(this.chatId); this.scope = this.actor?.snapshot().scope || 0; this.state = this.actor?.snapshot() || emptyPollCreation(); await work; if (!this.actor) this.error = '连接不可用，请返回后重试'; }
    catch (_) { if (this.active) this.error = '创建投票暂不可用，请返回后重试'; }
  }
  private changeQuestion(text: string): void { try { this.actor?.question(this.scope, text); this.error = ''; } catch (_) { this.error = '当前无法修改问题'; } }
  private changeOption(index: number, text: string): void { try { this.actor?.option(this.scope, index, text); this.error = ''; } catch (_) { this.error = '当前无法修改选项'; } }
  private add(): void { try { this.actor?.add(this.scope); this.error = ''; } catch (_) { this.error = '已达到选项上限'; } }
  private remove(index: number): void { try { this.actor?.remove(this.scope, index); this.error = ''; } catch (_) { this.error = '至少需要两个选项'; } }
  private toggleQuiz(): void { try { this.actor?.quiz(this.scope, !this.state.quiz); this.error = ''; } catch (_) { this.error = '当前不能修改测验模式'; } }
  private correct(index: number): void { try { this.actor?.correct(this.scope, index); this.error = ''; } catch (_) { this.error = '请重新选择正确选项'; } }
  private correctSelected(index: number): boolean { return this.state.correctIndices ? this.state.correctIndices.includes(index) : this.state.correct === index; }
  private answerText(): string { return (this.state.correctIndices || (this.state.correct === undefined || this.state.correct < 0 ? [] : [this.state.correct])).map(index => this.state.options[index] || '').filter(text => !!text).join('、') || '未选择'; }
  private explanation(text: string): void { try { this.actor?.explanation(this.scope, text); this.error = ''; } catch (_) { this.error = '当前不能修改测验解析'; } }
  private setting(kind: string): void {
    try { this.actor?.settings(this.scope, kind === 'anonymous' ? !this.state.anonymous : this.state.anonymous, kind === 'multiple' ? !this.state.multiple : this.state.multiple, kind === 'revoting' ? !this.state.revoting : this.state.revoting); this.error = ''; }
    catch (_) { this.error = '当前不能修改投票类型'; }
  }
  private async prepare(): Promise<void> { try { this.error = ''; await this.actor?.prepare(this.scope); } catch (error) { if (this.active) this.error = error instanceof Error ? error.message : '请核对问题和选项'; } }
  private edit(): void { try { this.actor?.edit(this.scope); this.error = ''; } catch (_) { this.error = '当前不能返回编辑'; } }
  private async confirm(): Promise<void> { try { this.error = ''; await this.actor?.confirm(this.scope); } catch (_) { if (this.active) this.error = '请返回编辑后重新预览'; } }
  private async acknowledge(): Promise<void> { try { this.error = ''; await this.actor?.acknowledge(this.scope); } catch (_) { if (this.active) this.error = '请先检查聊天记录'; } }
  build() {
    Column({ space: 14 }) {
      Row() {
        Button('返回聊天').id('poll-create-back').enabled(!this.state.busy).fontColor('#187CFF').backgroundColor(Color.Transparent).onClick(() => this.onClose())
        Text(this.state.status === 'unconfirmed' ? '核对此前提交' : this.state.status === 'review' ? this.state.quiz ? '确认新测验' : '确认新投票' : this.state.quiz ? '创建测验' : '创建投票').id('poll-create-title').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').layoutWeight(1)
      }.width('100%').padding(10).attributeModifier(this.glass)
      Scroll() {
        Column({ space: 14 }) {
          if (this.demo) { Text('离线演示 · 只生成合成投票，不发送到Telegram').id('poll-create-demo').fontSize(12).fontColor('#A16E31').width('100%') }
          Text(this.state.title ? `发送到：${this.state.title}` : '正在核对群聊…').id('poll-create-target').fontSize(13).fontColor('#62758E').width('100%')
          if (this.state.loading || this.state.busy) { LoadingProgress().width(32).height(32) }
          if (this.state.status === 'editing' && this.state.permitted) {
            Button(this.state.quiz ? `✓ 测验模式 · ${this.state.multiple ? '多选' : '单选'}且${this.state.revoting ? '可改票' : '不可改票'}` : '○ 普通投票 · 点击切换测验').id('poll-create-quiz').width('100%').fontColor('#3677CC').backgroundColor('#E8F1FF').enabled(!this.state.busy).onClick(() => this.toggleQuiz())
            Text('投票问题').fontSize(16).fontColor('#233650').width('100%')
            TextInput({ text: this.state.question, placeholder: '输入问题，最多255个字符' }).id('poll-create-question').maxLength(510).enabled(!this.state.busy).onChange((text: string) => this.changeQuestion(text))
            ForEach(this.state.options, (option: string, index: number) => {
              Row({ space: 6 }) {
                TextInput({ text: this.state.options[index] || '', placeholder: `选项 ${index + 1}` }).id(`poll-create-option-${index}`).maxLength(200).layoutWeight(1).enabled(!this.state.busy).onChange((text: string) => this.changeOption(index, text))
                if (this.state.quiz) { Button(this.correctSelected(index) ? '✓ 正确' : '设为正确').id(`poll-create-correct-${index}`).fontSize(11).fontColor(this.correctSelected(index) ? Color.White : '#3677CC').backgroundColor(this.correctSelected(index) ? '#4B7EE4' : '#EDF4FD').enabled(!this.state.busy).onClick(() => this.correct(index)) }
                if (this.state.options.length > 2) { Button('移除').id(`poll-create-remove-${index}`).fontSize(12).backgroundColor(Color.Transparent).fontColor('#B44739').enabled(!this.state.busy).onClick(() => this.remove(index)) }
              }.width('100%')
            }, (_option: string, index: number) => `${index}`)
            Button(`添加选项（${this.state.options.length}/${this.state.optionLimit}）`).id('poll-create-add').width('100%').enabled(!this.state.busy && this.state.options.length < this.state.optionLimit).onClick(() => this.add())
            Button(this.state.anonymous ? '✓ 匿名投票' : '○ 公开投票').id('poll-create-anonymous').width('100%').fontColor('#233650').backgroundColor('#EEF4FC').enabled(!this.state.busy).onClick(() => this.setting('anonymous'))
            Button(this.state.multiple ? '✓ 允许多选' : '○ 单选投票').id('poll-create-multiple').width('100%').fontColor('#233650').backgroundColor('#EEF4FC').enabled(!this.state.busy).onClick(() => this.setting('multiple'))
            Button(this.state.revoting ? '✓ 允许改票与撤票' : '○ 提交后不可改票').id('poll-create-revoting').width('100%').fontColor('#233650').backgroundColor('#EEF4FC').enabled(!this.state.busy).onClick(() => this.setting('revoting'))
            if (this.state.quiz) {
              Text(this.state.multiple ? '可标记一个或多个正确答案；切回单选时，多个标记会清空并要求重新选择。解析最多200个字符和2个换行。' : '请在选项旁标记一个正确答案。解析可留空，最多200个字符和2个换行。').id('poll-create-quiz-hint').fontSize(12).fontColor('#62758E').width('100%')
              TextArea({ text: this.state.explanation || '', placeholder: '可选解析' }).id('poll-create-explanation').maxLength(400).height(80).width('100%').enabled(!this.state.busy).onChange((text: string) => this.explanation(text))
            }
            Button('预览并核对').id('poll-create-preview').width('100%').enabled(!this.state.busy).onClick(() => this.prepare())
          } else if (this.state.question) {
            Text(this.state.question).id('poll-create-review-question').fontSize(20).fontWeight(FontWeight.Medium).fontColor('#233650').width('100%')
            ForEach(this.state.options, (option: string, index: number) => { Text(option).id(`poll-create-review-option-${index}`).fontSize(15).fontColor('#233650').padding(14).width('100%').backgroundColor('#EEF4FC').borderRadius(12) }, (_option: string, index: number) => `${index}`)
            Text(`${this.state.anonymous ? '匿名' : '公开'} · ${this.state.quiz ? this.state.multiple ? '多选测验' : '单选测验' : this.state.multiple ? '多选' : '单选'} · ${this.state.revoting ? '允许改票与撤票' : '提交后不可改票'}`).id('poll-create-review-settings').fontSize(13).fontColor('#62758E').width('100%')
            if (this.state.quiz) {
              Text(`设置的正确答案：${this.answerText()}`).id('poll-create-review-answer').fontSize(14).fontColor('#317D54').width('100%')
              if (this.state.explanation) { Text(`设置的解析：${this.state.explanation}`).id('poll-create-review-explanation').fontSize(13).fontColor('#62758E').width('100%') }
            }
          }
          if (!this.state.anonymous && this.state.status !== 'created') { Text('公开投票会让其他参与者有机会看到投票者及其选择。').id('poll-create-public-warning').fontSize(13).fontColor('#A16E31').padding(12).width('100%').backgroundColor('#FFF1DC').borderRadius(12) }
          if (this.state.status === 'review') {
            Button(this.state.busy ? '正在检查并生成…' : '确认生成投票').id('poll-create-confirm').width('100%').enabled(!this.state.busy).onClick(() => this.confirm())
            Button('返回编辑').id('poll-create-edit').width('100%').backgroundColor(Color.Transparent).fontColor('#187CFF').enabled(!this.state.busy).onClick(() => this.edit())
          }
          if (this.state.status === 'created') { Text(this.state.quiz ? '测验消息已生成。请返回聊天核对发送状态，正确答案以发送完成后的更新为准。' : '投票消息已生成。请返回聊天查看发送状态。').id('poll-create-created').fontSize(16).fontColor('#317D54').width('100%') }
          if (this.state.status === 'unconfirmed') {
            Column({ space: 8 }) {
              Text('提交结果待核对').id('poll-create-unconfirmed-title').fontSize(16).fontWeight(FontWeight.Medium).fontColor('#8A5D28').width('100%')
              if (this.error || this.state.error) { Text(this.error || this.state.error).id('poll-create-error').fontSize(13).fontColor('#9F3F32').width('100%') }
              Text('先返回聊天检查，确认后才开始空白新投票；不会自动再次提交。').id('poll-create-unconfirmed-hint').fontSize(12).fontColor('#806448').width('100%')
            }.padding(14).width('100%').backgroundColor('#FFF2DE').borderRadius(16)
            Button(this.state.busy ? '正在核对并清理…' : '已核对聊天，开始新投票').id('poll-create-acknowledge').width('100%').enabled(!this.state.busy && !this.state.loading).onClick(() => this.acknowledge())
          }
          if (this.state.status !== 'unconfirmed' && (this.error || this.state.error)) { Text(this.error || this.state.error).id('poll-create-error').fontSize(13).fontColor('#B44739').width('100%') }
          if (!this.state.permitted && this.state.status === 'editing') { Button('重新检查群权限').id('poll-create-refresh').width('100%').enabled(!this.state.busy && !this.state.loading).onClick(() => this.load()) }
          Text('此页独立于聊天输入框。返回或退后台会丢弃尚未提交的新投票，保留原聊天草稿。').fontSize(11).fontColor('#718298').width('100%')
        }.padding(16).width('100%').alignItems(HorizontalAlign.Start).attributeModifier(this.glass)
      }.width('100%').layoutWeight(1).align(Alignment.Top)
    }.padding(14).width('100%').height('100%')
  }
}
