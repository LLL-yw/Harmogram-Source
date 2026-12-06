import {FirstInviteRecoveryPanel} from './FirstInviteRecoveryPanel';
import {FolderFirstInvitePanel} from './FolderFirstInvitePanel';
import { FolderInvitePanel } from './FolderInvitePanel';
import { ChatFolders, FolderInfo, FolderChatRow, FoldersSnapshot, emptyFolders } from '../core/ChatFolders';
import { ContentScope } from '../core/ContentProtection';
import { AppSession } from '../platform/AppSession';
import { GlassStyle } from './GlassStyle';
import { GroupAvatar } from './GroupAvatar';
import { FolderRenamePanel } from './FolderRenamePanel';
import { FolderCreationPanel } from './FolderCreationPanel';
import { FolderStatePanel } from './FolderStatePanel';
import { FolderTypePanel } from './FolderTypePanel';
import { FolderOrderingPanel } from './FolderOrderingPanel';
import { FolderDeletionPanel } from './FolderDeletionPanel';
import { FolderFixedPanel } from './FolderFixedPanel';

@Component
export struct ChatFoldersPanel {
  @Prop demo: boolean = false;
  @Prop initialFolderId: number = 0;
  @Prop initialQuery: string = '';
  onClose: () => void = () => {};
  onSelect: (chatId: number, folderId: number, query: string) => Promise<void> = async () => {};
  onBackHandler: (handler: (() => void) | undefined) => void = () => {};
  @State private state: FoldersSnapshot = emptyFolders();
  @State private error: string = '';
  @State private query: string = '';
  @State private rulesShown: boolean = false;
  @State private renameId: number = 0;
  @State private renameName: string = '';
  @State private creating: boolean = false;
  @State private ordering:boolean=false;
  @State private inviteProtectionShown:boolean=false;
  private inviteProtectionBack:(()=>void)|undefined;
  @State private firstInviteId:number=0;
  private firstInviteBack:(()=>void)|undefined;
  @State private inviteId:number=0;
  @State private inviteName:string='';
  private inviteReady:boolean=false;
  private inviteBack:(()=>void)|undefined;
  @State private fixedId:number=0;
  @State private fixedName:string='';
  private fixedBack:(()=>void)|undefined;
  private orderingBack:(()=>void)|undefined;
  @State private typeId: number = 0;
  @State private typeName: string = '';
  private typeBack: (() => void) | undefined;
  @State private stateId: number = 0;
  @State private stateName: string = '';
  @State private deleteId: number = 0;
  @State private deleteName: string = '';
  private deleteBack: (() => void) | undefined;
  private stateBack: (() => void) | undefined;
  private creationBack: (() => void) | undefined;
  private renameBack: (() => void) | undefined;
  private actor: ChatFolders | undefined;
  private content: ContentScope | undefined;
  private unsubscribe: (() => void) | undefined;
  private active: boolean = false;
  private queryController: TextInputController = new TextInputController();
  private glass: GlassStyle = new GlassStyle(false, false, 24);
  aboutToAppear(): void {
    this.active = true; this.actor = AppSession.current?.folders; this.content = AppSession.content?.open();
    this.unsubscribe = this.actor?.subscribe(() => this.refresh()); this.onBackHandler(() => this.back()); this.start();
  }
  aboutToDisappear(): void {
    this.queryController.stopEditing();
    this.active = false; this.unsubscribe?.(); this.actor?.close(this.state.scope); this.content?.close(); this.onBackHandler(undefined);
  }
  private refresh(): void {
    if (!this.active || !this.actor) return;
    const next = this.actor.snapshot(); this.content?.update(this.inviteProtectionShown || this.firstInviteId || this.inviteId&&this.inviteReady || this.fixedId || this.ordering || this.renameId || this.creating || this.stateId || this.typeId || this.deleteId ? [] : next.rows.map(row => row.chatId)); this.state = next;
  }
  private async start(): Promise<void> {
    if (!this.initialFolderId) { await this.directory(); return; }
    try {
      await this.actor?.restore(this.initialFolderId);
      if (this.active && this.state.folderId === this.initialFolderId && !this.state.error && !this.state.loading) this.query = this.initialQuery.slice(0, 80);
    } catch (error) { if (this.active) this.error = (error as Error).message || '无法返回原文件夹'; }
  }
  private async directory(): Promise<void> {
    this.queryController.stopEditing();
    this.query = ''; this.error = ''; try { await this.actor?.openCatalog(); } catch (error) { if (this.active) this.error = (error as Error).message; }
    if (this.active) this.rulesShown = false;
  }
  private async folder(folderId: number): Promise<void> {
    this.queryController.stopEditing();
    this.rulesShown = false;
    this.query = ''; this.error = ''; try { await this.actor?.openFolder(folderId); } catch (error) { if (this.active) this.error = (error as Error).message; }
  }
  private back(): void { if(this.inviteProtectionShown){this.inviteProtectionBack?.();return;} if(this.firstInviteId){this.firstInviteBack?.();return;} if(this.inviteId){this.inviteBack?.();return;} if(this.fixedId){this.fixedBack?.();return;} if(this.ordering){this.orderingBack?.();return;} if(this.typeId){this.typeBack?.();return;} if(this.deleteId){this.deleteBack?.();return;} if(this.stateId){this.stateBack?.();return;} if(this.creating){this.creationBack?.();return;} if(this.renameId){this.renameBack?.();return;} if (!this.state.opening) { if (this.state.folderId) this.directory(); else this.onClose(); } }
  private async returnFirstInvite():Promise<void>{const id=this.firstInviteId;this.content?.update([0]);this.firstInviteId=0;this.rulesShown=false;this.query='';try{await this.actor?.restore(id);}catch(_){if(this.active)this.error='文件夹已变化，请返回目录刷新';}}
  private async returnInvites():Promise<void>{const id=this.inviteId;this.content?.update([0]);this.inviteReady=false;this.inviteId=0;this.inviteName='';try{await this.actor?.restore(id);}catch(_){if(this.active)this.error='原文件夹已变化，请返回目录刷新';}}
  private async returnFixed():Promise<void>{const id=this.fixedId;this.fixedId=0;this.fixedName='';try{await this.actor?.restore(id);}catch(error){if(this.active)this.error=error instanceof Error?error.message:'原文件夹已变化，请返回目录刷新';}if(this.active&&this.state.folderId!==id){this.query='';this.rulesShown=false;}}
  private async select(chatId: number): Promise<void> {
    if (!this.actor || this.state.loading || this.state.opening) return;
    this.queryController.stopEditing();
    const owner = AppSession.current; this.error = '';
    try { const target = await this.actor.target(this.state.scope, chatId); if (this.active && AppSession.current === owner) await this.onSelect(target, this.state.folderId, this.query); }
    catch (error) { if (this.active) this.error = (error as Error).message || '无法打开会话'; }
  }
  private async more(): Promise<void> {
    try { await this.actor?.more(this.state.scope); } catch (error) { if (this.active) this.error = (error as Error).message; }
  }
  private visibleFolders(): FolderInfo[] { const query = this.query.trim().toLocaleLowerCase(); return this.state.folders.filter(info => !query || info.name.toLocaleLowerCase().includes(query)); }
  private visibleRows(): FolderChatRow[] { const query = this.query.trim().toLocaleLowerCase(); return this.state.rows.filter(row => !query || row.title.toLocaleLowerCase().includes(query)); }
  @Builder private folderRow(info: FolderInfo) {
    Button() {
      Row({ space: 14 }) {
        Text('▤').fontSize(25).fontColor('#187CFF').width(44).height(48).textAlign(TextAlign.Center)
        Column({ space: 5 }) {
          Text(info.name).fontSize(17).fontWeight(FontWeight.Medium).fontColor('#233650').maxLines(2)
          Text(info.shared ? '可共享文件夹 · 只读浏览' : '独立会话列表').fontSize(12).fontColor('#718298')
        }.alignItems(HorizontalAlign.Start).layoutWeight(1)
        Text('›').fontSize(25).fontColor('#718298')
      }.padding(16).width('100%')
    }.id(`folder-open-${info.id}`).padding(0).width('100%').type(ButtonType.Normal).attributeModifier(this.glass).borderRadius(24).clip(true)
      .enabled(!this.state.loading && !this.state.opening).onClick(() => this.folder(info.id))
  }
  @Builder private chatRow(row: FolderChatRow) {
    Button() {
      Row({ space: 12 }) {
        GroupAvatar({ chatId: row.chatId, name: row.title, diameter: 46 })
        Column({ space: 5 }) {
          Text(row.title).id(`folder-chat-title-${row.chatId}`).fontSize(16).fontColor('#233650').maxLines(2)
          Text(row.kind === 'secret' ? '秘密聊天暂不支持打开' : row.pinned ? '置顶会话' : '打开会话').fontSize(12).fontColor('#718298')
        }.alignItems(HorizontalAlign.Start).layoutWeight(1)
        if (row.unread || row.markedUnread) { Text(row.unread ? `${row.unread}` : '•').id(`folder-chat-unread-${row.chatId}`).fontSize(12).fontColor('#FFFFFF').padding(7).backgroundColor('#187CFF').borderRadius(16) }
      }.padding(14).width('100%')
    }.id(`folder-chat-${row.chatId}`).padding(0).width('100%').type(ButtonType.Normal).attributeModifier(this.glass).borderRadius(24).clip(true)
      .enabled(row.kind !== 'secret' && !this.state.loading && !this.state.opening).onClick(() => this.select(row.chatId))
  }
  build() {
    if(this.inviteProtectionShown){
      FirstInviteRecoveryPanel({demo:this.demo,onProtectionReady:()=>this.content?.update([]),onClose:()=>{this.inviteProtectionShown=false;this.directory();},onBackHandler:(handler:(()=>void)|undefined)=>this.inviteProtectionBack=handler})
    }else if(this.firstInviteId){
      FolderFirstInvitePanel({folderId:this.firstInviteId,demo:this.demo,onProtectionReady:()=>this.content?.update([]),onClose:()=>this.returnFirstInvite(),onBackHandler:(handler:(()=>void)|undefined)=>this.firstInviteBack=handler})
    }else if(this.inviteId){
      FolderInvitePanel({folderId:this.inviteId,originalName:this.inviteName,demo:this.demo,onProtectionReady:()=>{this.inviteReady=true;this.content?.update([]);},onClose:()=>this.returnInvites(),onBackHandler:(handler:(()=>void)|undefined)=>this.inviteBack=handler})
    }else if(this.fixedId){
      FolderFixedPanel({folderId:this.fixedId,originalName:this.fixedName,demo:this.demo,onProtectionReady:()=>this.content?.update([]),onClose:()=>{this.returnFixed();},onBackHandler:(handler:(()=>void)|undefined)=>this.fixedBack=handler})
    }else if(this.ordering){
      FolderOrderingPanel({demo:this.demo,onProtectionReady:()=>this.content?.update([]),onClose:()=>{this.ordering=false;this.directory();},onBackHandler:(handler:(()=>void)|undefined)=>this.orderingBack=handler})
    }else if(this.typeId){
      FolderTypePanel({folderId:this.typeId,originalName:this.typeName,demo:this.demo,onProtectionReady:()=>this.content?.update([]),onClose:()=>{this.typeId=0;this.typeName='';this.directory();},onBackHandler:(handler:(()=>void)|undefined)=>this.typeBack=handler})
    }else if(this.deleteId){
      FolderDeletionPanel({folderId:this.deleteId,originalName:this.deleteName,demo:this.demo,onProtectionReady:()=>this.content?.update([]),onClose:()=>{this.deleteId=0;this.deleteName='';this.directory();},onBackHandler:(handler:(()=>void)|undefined)=>this.deleteBack=handler})
    }else if(this.stateId){
      FolderStatePanel({folderId:this.stateId,originalName:this.stateName,demo:this.demo,onProtectionReady:()=>this.content?.update([]),onClose:()=>{this.stateId=0;this.stateName='';this.directory();},onBackHandler:(handler:(()=>void)|undefined)=>this.stateBack=handler})
    }else if(this.creating){
      FolderCreationPanel({demo:this.demo,onProtectionReady:()=>this.content?.update([]),onClose:()=>{this.creating=false;this.directory();},onBackHandler:(handler:(()=>void)|undefined)=>this.creationBack=handler})
    }else if(this.renameId){
      FolderRenamePanel({folderId:this.renameId,originalName:this.renameName,demo:this.demo,onProtectionReady:()=>this.content?.update([]),
        onClose:()=>{this.renameId=0;this.renameName='';this.directory();},onBackHandler:(handler:(()=>void)|undefined)=>this.renameBack=handler})
    }else{
    Column({ space: 12 }) {
      Row({ space: 10 }) {
        Button(this.state.folderId ? '目录' : '返回').id('folders-back').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.opening).onClick(() => this.back())
        Column({ space: 3 }) {
          Text(this.state.folderId ? this.state.folderName : '聊天文件夹').id('folders-title').fontSize(21).fontWeight(FontWeight.Medium).fontColor('#233650').maxLines(2)
          Text(this.demo ? (this.state.folderId?'合成演示 · 成员浏览':'合成演示 · 文件夹管理') : (this.state.folderId?'成员浏览':'文件夹管理')).fontSize(12).fontColor(this.demo ? '#B87923' : '#718298')
        }.alignItems(HorizontalAlign.Start).layoutWeight(1)
        Button('刷新').id('folders-refresh').fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.loading && !this.state.opening)
          .onClick(() => { if (this.state.folderId) this.folder(this.state.folderId); else this.directory(); })
      }.padding(10).width('100%').attributeModifier(this.glass)
      if (this.state.error || this.error) { Text(this.state.error || this.error).id('folders-error').fontSize(13).fontColor('#A74A24').padding(12).width('100%').backgroundColor('#FFF1E5').borderRadius(16) }
      if (this.state.loading || this.state.opening) { Text(this.state.opening ? '正在核对会话来源…' : '正在读取文件夹…').id('folders-loading').fontSize(13).fontColor('#718298') }
      if(!this.state.folderId){
        Row({space:8}){
          Button('创建文件夹').id('folder-create-open').height(44).layoutWeight(1).fontColor('#187CFF').backgroundColor('#CCE4EFFF').enabled(this.state.received&&!this.state.loading&&!this.state.opening&&!this.state.error)
            .onClick(()=>{this.queryController.stopEditing();this.creating=true;})
          Button('调整顺序').id('folder-order-open').height(44).layoutWeight(1).fontColor('#187CFF').backgroundColor('#CCE4EFFF').enabled(this.state.received&&!this.state.loading&&!this.state.opening&&!this.state.error)
            .onClick(()=>{this.queryController.stopEditing();this.ordering=true;})
          Button('提交保护').id('folder-invite-protection-open').height(44).layoutWeight(1).fontColor('#187CFF').backgroundColor('#CCE4EFFF').enabled(!!AppSession.current?.firstInviteRecovery&&this.state.received&&!this.state.loading&&!this.state.opening&&!this.state.error).onClick(()=>{this.queryController.stopEditing();this.inviteProtectionShown=true;})
        }.width('100%')
      }
      if (this.state.folderId) {
        Column({space:4}) {
          Text('成员以实际列表为准').fontSize(12).fontColor('#718298').width('100%')
          Row({space:6}) {
          Button('重命名').id('folder-rename-open').height(36).layoutWeight(1).fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent)
            .enabled(!this.state.loading&&!this.state.opening&&!this.state.error).onClick(()=>{this.queryController.stopEditing();this.renameName=this.state.folderName;this.renameId=this.state.folderId;})
          Button('状态筛选').id('folder-state-open').height(36).layoutWeight(1).fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent)
            .enabled(!this.state.loading&&!this.state.opening&&!this.state.error).onClick(()=>{this.queryController.stopEditing();this.stateName=this.state.folderName;this.stateId=this.state.folderId;})
          Button(this.rulesShown ? '收起规则' : '查看规则').id('folder-rules-toggle').height(36).layoutWeight(1).fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent)
            .enabled(!this.state.loading && !this.state.opening).onClick(() => { this.queryController.stopEditing(); this.rulesShown = !this.rulesShown; })
          }.width('100%')
        }.width('100%').padding({ left: 10 })
        if (this.rulesShown) {
          Column({ space: 7 }) {
            if(this.state.folders.some((info:FolderInfo)=>info.id===this.state.folderId&&info.shared)){
              Button('查看我的邀请链接').id('folder-invites-open').height(44).width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.loading&&!this.state.opening&&!this.state.error)
                .onClick(()=>{this.queryController.stopEditing();this.inviteReady=false;this.inviteName=this.state.folderName;this.inviteId=this.state.folderId;})
            }
            if(this.state.folders.some((info:FolderInfo)=>info.id===this.state.folderId&&!info.shared)){
              Button('首次分享文件夹').id('folder-first-invite-open').height(44).width('100%').fontColor('#187CFF').backgroundColor('#E4EFFB').enabled(!this.state.loading&&!this.state.opening&&!this.state.error)
                .onClick(()=>{this.queryController.stopEditing();this.firstInviteId=this.state.folderId;})
            }
            Text('本次读取的规则 · 只读').fontSize(14).fontWeight(FontWeight.Medium).fontColor('#233650')
            if (this.state.rules) {
              Text(`固定置顶 ${this.state.rules.pinned} · 总是包含 ${this.state.rules.included} · 总是排除 ${this.state.rules.excluded}`).id('folder-rules-counts').fontSize(12).fontColor('#718298').maxLines(2)
              Text(`按类型包含：${this.state.rules.includeKinds.join('、') || '无'}`).id('folder-rules-include').fontSize(13).fontColor('#233650').maxLines(3)
              Text(`按状态排除：${this.state.rules.excludeKinds.join('、') || '无'}`).id('folder-rules-exclude').fontSize(13).fontColor('#233650').maxLines(3)
              Text('上方是固定名单数量与筛选条件，不代表当前会话数量；刷新可重新读取。').fontSize(11).fontColor('#718298')
            } else { Text('规则暂无法确认，成员仍按实际列表读取').id('folder-rules-unavailable').fontSize(13).fontColor('#718298') }
            Button('编辑类型范围').id('folder-type-open').fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.loading&&!this.state.opening&&!this.state.error)
              .onClick(()=>{this.queryController.stopEditing();this.typeName=this.state.folderName;this.typeId=this.state.folderId;})
            Button('查看固定名单').id('folder-fixed-open').fontSize(12).fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!!this.state.rules&&!this.state.loading&&!this.state.opening&&!this.state.error)
              .onClick(()=>{this.queryController.stopEditing();this.fixedName=this.state.folderName;this.fixedId=this.state.folderId;})
            Button('移除此文件夹').id('folder-delete-open').fontSize(12).fontColor('#A84336').backgroundColor(Color.Transparent).enabled(!this.state.loading&&!this.state.opening&&!this.state.error)
              .onClick(()=>{this.queryController.stopEditing();this.deleteName=this.state.folderName;this.deleteId=this.state.folderId;})
          }.alignItems(HorizontalAlign.Start).padding(14).width('100%').attributeModifier(this.glass)
        }
      }
      if (this.state.folderId || this.state.folders.length) {
        Row({ space: 8 }) {
          TextInput({ placeholder: this.state.folderId ? '筛选此文件夹已加载的会话' : '筛选已同步的文件夹', text: this.query, controller: this.queryController }).id('folders-query')
            .maxLength(80).height(46).layoutWeight(1).backgroundColor('#99FFFFFF').borderRadius(23).enabled(!this.state.loading && !this.state.opening)
            .onChange((value: string) => { this.query = value; }).onSubmit(() => this.queryController.stopEditing())
          if (this.query) { Button('清除').id('folders-query-clear').height(40).fontColor('#187CFF').backgroundColor(Color.Transparent).enabled(!this.state.loading && !this.state.opening).onClick(() => { this.queryController.stopEditing(); this.query = ''; }) }
        }.width('100%')
        Text(this.state.folderId ? `显示 ${this.visibleRows().length} / 已加载 ${this.state.rows.length} 个会话` : `显示 ${this.visibleFolders().length} / 已同步 ${this.state.folders.length} 个文件夹`)
          .id('folders-filter-count').fontSize(12).fontColor('#718298').width('100%').padding({ left: 10 })
      }
      Scroll() {
        Column({ space: 10 }) {
          if (!this.state.folderId) {
            ForEach(this.visibleFolders(), (info: FolderInfo) => { this.folderRow(info) }, (info: FolderInfo) => `${info.id}`)
            if (this.query.trim() && !this.visibleFolders().length && !this.state.loading && !this.state.error) { Text('已同步的文件夹中没有匹配项').id('folders-filter-empty').fontSize(14).fontColor('#718298').padding(24) }
            if (this.state.received && !this.state.folders.length && !this.state.loading && !this.state.error) { Text('尚未创建聊天文件夹').id('folders-empty-catalog').fontSize(15).fontColor('#718298').padding(24) }
          } else {
            ForEach(this.visibleRows(), (row: FolderChatRow) => { this.chatRow(row) }, (row: FolderChatRow) => `${this.state.scope}:${row.chatId}`)
            if (this.query.trim() && this.state.rows.length && !this.visibleRows().length && !this.state.loading && !this.state.error) { Text('已加载的会话中没有匹配项').id('folders-filter-empty').fontSize(14).fontColor('#718298').padding(24) }
            if (!this.state.rows.length && !this.state.loading && !this.state.error) { Text(this.state.exhausted ? '这个文件夹暂无会话' : '暂未读到会话，可继续加载').id('folders-empty').fontSize(15).fontColor('#718298').padding(24) }
            if (this.state.exhausted && this.state.rows.length) { Text('已读完此文件夹').id('folders-exhausted').fontSize(12).fontColor('#718298').padding(12) }
            if (this.state.limited) { Text('已显示 100 个会话，请在官方客户端调整文件夹后刷新').id('folders-limited').fontSize(12).fontColor('#718298').padding(12) }
            if (!this.state.exhausted && !this.state.limited && !this.state.error) { Button('继续加载').id('folders-more').enabled(!this.state.loading && !this.state.opening).onClick(() => this.more()) }
          }
        }.width('100%').padding({ bottom: 18 })
      }.id('folders-scroll').layoutWeight(1).width('100%').align(Alignment.Top).scrollBar(BarState.Auto)
    }.width('100%').height('100%').padding(12)
    }
  }
}
