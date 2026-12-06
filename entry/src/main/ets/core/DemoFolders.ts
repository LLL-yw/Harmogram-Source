import {firstInviteFolder} from './FolderFirstInviteProof';
import { fixedSharedInviteFolder } from './FolderInvitePolicy';
import { validInviteName } from './FolderInviteRenaming';
import { asObject, numberValue } from './Models';
import type { TdObject } from './Models';
import { newFolderConfiguration } from './FolderCreation';
import { renameFolderSnapshot } from './FolderRename';
import { stateFolderConfiguration } from './FolderStateRules';
import { folderTypeConfiguration } from './FolderTypeConfiguration';
import { fixedFolderConfiguration, fixedPinnedPositionConfiguration, sameFixedFolderConfiguration } from './FolderFixedConfiguration';
import { addFixedFolderConfiguration } from './FolderFixedAddition';
import type { FolderFixedAdditionKind } from './FolderFixedAddition';
export interface DemoFolderState { muted:boolean; unread:boolean; archived:boolean; mentioned:boolean; listed?:boolean; }
// Explicit synthetic folder membership; rules are not used to guess remote membership.
export class DemoFolders {
  private firstInvites=new Map<number,TdObject[]>();
  private inviteAssociations=new Map<string,number[]>();
  private createdInvites:TdObject[]=[];
  private nextInvite=1;
  private revokedInvites=new Set<string>();
  private inviteNames=new Map<string,string>();
  private loaded = new Set<number>();
  private names = new Map<number, TdObject>();
  private created = new Map<number, TdObject>();
  private edited = new Map<number, TdObject>();
  private typeEdited = new Set<number>();
  private fixedEdited = new Set<number>();
  private order:number[]=[2,1,3,4];
  private mainPosition:number=1;
  private stateOf:(chatId:number)=>DemoFolderState;
  private nextId: number = 5;
  private members = new Map<number, number[]>([[1,[8,3,1]],[2,[12,13,14,9]],[3,[5,2]],[4,[]]]);
  constructor(stateOf:(chatId:number)=>DemoFolderState=(chatId:number)=>({muted:false,unread:chatId===2,archived:false,mentioned:false,listed:[1,2,3,4,5,8,9,10,11,12,13,14,15,16].includes(chatId)})){this.stateOf=stateOf;}
  reset(): void { this.firstInvites.clear();this.inviteAssociations.clear();this.createdInvites=[];this.nextInvite=1;this.revokedInvites.clear(); this.inviteNames.clear(); this.loaded.clear(); this.names.clear(); this.created.clear(); this.edited.clear(); this.typeEdited.clear(); this.fixedEdited.clear(); this.order=[2,1,3,4];this.mainPosition=1; this.nextId=5; this.members=new Map<number,number[]>([[1,[8,3,1]],[2,[12,13,14,9]],[3,[5,2]],[4,[]]]); }
  private name(folderId: number): TdObject { return this.names.get(folderId) || (this.edited.has(folderId)?asObject(this.edited.get(folderId)?.name):undefined) || (this.created.has(folderId) ? asObject(this.created.get(folderId)?.name) : undefined) || { '@type':'chatFolderName', text:{ '@type':'formattedText', text:['','工作 · 演示','兴趣 · 演示','保护内容 · 演示','空文件夹 · 演示'][folderId],entities:[] }, animate_custom_emoji:false }; }
  private effective(folderId:number):number[]{
    const ids=this.members.get(folderId)||[],folder=this.edited.get(folderId)||this.created.get(folderId);
    if(!folder)return ids.slice(); // Legacy read-only fixtures keep their explicit membership.
    const always=(folder.pinned_chat_ids as number[]).concat(folder.included_chat_ids as number[]),excluded=folder.excluded_chat_ids as number[];
    // Explicit joined fixtures only: contacts 1/4/13, noncontact 9, no bot fixture.
    // Public discovery-only chats 6/7 are deliberately absent.
    const automatic=(folder.include_contacts?[1,4,13]:[]).concat(folder.include_non_contacts?[9]:[],folder.include_groups?[2,3,8,10,11,12,14,15,16]:[],folder.include_channels?[5]:[]);
    const candidates=this.typeEdited.has(folderId)?Array.from(new Set(always.concat(automatic))):this.fixedEdited.has(folderId)?Array.from(new Set(always.concat(ids.filter(id=>automatic.includes(id))))):ids;
    return candidates.filter(chatId=>{
      if(always.includes(chatId))return true;if(excluded.includes(chatId))return false;
      const state=this.stateOf(chatId);
      if(!state.mentioned&&(folder.exclude_muted&&state.muted||folder.exclude_read&&!state.unread))return false;
      return !(folder.exclude_archived&&state.archived);
    });
  }
  update(): TdObject { return { '@type':'updateChatFolders', main_chat_list_position:this.mainPosition, are_tags_enabled:false, chat_folders:this.order.map(folderId=>{
    const folder=this.created.get(folderId),icon=folder?(folder.include_groups?(folder.include_channels?'All':'Groups'):'Channels'):(folderId===1?'Work':'All');
    return { '@type':'chatFolderInfo',id:folderId,name:this.name(folderId),icon:{ '@type':'chatFolderIcon',name:icon },color_id:folder?-1:folderId-1,is_shareable:folderId===2||this.firstInvites.has(folderId),has_my_invite_links:folderId===2||this.firstInvites.has(folderId) };
  }) }; }
  positions(chatId: number): TdObject[] {
    const positions: TdObject[]=[];
    this.members.forEach((_ids,folderId)=>{ const ids=this.effective(folderId),index=ids.indexOf(chatId),folder=this.edited.get(folderId)||this.created.get(folderId);if(index>=0)positions.push({ '@type':'chatPosition',list:{ '@type':'chatListFolder',chat_folder_id:folderId },order:'900719925474200'+String(ids.length-index),is_pinned:folder?(folder.pinned_chat_ids as number[]).includes(chatId):folderId===1&&index===0,source:null }); });
    return positions;
  }
  handle(request: TdObject, emit: (value: TdObject) => void = () => {}): TdObject | undefined {
    if(request['@type']==='getOption'&&request.name==='chat_folder_invite_link_count_max')return {'@type':'optionValueInteger',value:'3'};
    if(request['@type']==='createChatFolderInviteLink'&&request.chat_folder_id!==2){
      try{
        const folderId=numberValue(request.chat_folder_id),current=this.handle({'@type':'getChatFolder',chat_folder_id:folderId}),first=!this.firstInvites.has(folderId),folder=firstInviteFolder(current,!first),configured=(folder.pinned_chat_ids as number[]).concat(folder.included_chat_ids as number[]),links=this.handle({'@type':'getChatFolderInviteLinks',chat_folder_id:folderId}),ids=request.chat_ids;
        if(configured.length!==1||configured[0]!==12||typeof request.name!=='string'||!validInviteName(request.name)||!Array.isArray(ids)||ids.length!==1||ids[0]!==12||!Array.isArray(links?.invite_links)||links.invite_links.length>=3)throw new Error('合成首次共享范围无效');
        const result={'@type':'chatFolderInviteLink',invite_link:`https://t.me/addlist/HarmogramSyntheticFirst${folderId}_${this.nextInvite++}`,name:request.name,chat_ids:ids.slice()};
        const list=this.firstInvites.get(folderId)||[];list.push(result);this.firstInvites.set(folderId,list);
        if(first){this.edited.set(folderId,{...folder,is_shareable:true});emit(this.update());}
        if(request.name==='首次回执未确认演示')return {'@type':'error',code:500,message:'合成首次共享已改变，但回执故意失败'};
        return {...result,chat_ids:ids.slice()};
      }catch(_){return {'@type':'error',code:400,message:'合成首建只支持固定超级群12，禁止改规则或普通群升级'};}
    }
    if(request['@type']==='createChatFolderInviteLink'){

      const links=this.handle({'@type':'getChatFolderInviteLinks',chat_folder_id:request.chat_folder_id}),folder=this.handle({'@type':'getChatFolder',chat_folder_id:request.chat_folder_id}),ids=request.chat_ids;
      if(!folder||!fixedSharedInviteFolder(folder)||!Array.isArray(links?.invite_links)||links.invite_links.length>=3||typeof request.name!=='string'||!validInviteName(request.name)||!Array.isArray(ids)||ids.length!==1||ids[0]!==12)return {'@type':'error',code:400,message:'合成创建只允许当前固定共享目录中的超级群12与剩余数量'};
      const result={'@type':'chatFolderInviteLink',invite_link:`https://t.me/addlist/HarmogramSyntheticCreated${this.nextInvite++}`,name:request.name,chat_ids:ids.slice()};this.createdInvites.push(result);return {...result,chat_ids:ids.slice()};
    }
    if(request['@type']==='deleteChatFolderInviteLink'){
      const existing=this.handle({'@type':'getChatFolderInviteLinks',chat_folder_id:request.chat_folder_id});
      if(!Array.isArray(existing?.invite_links)||!existing.invite_links.map(asObject).some(value=>value.invite_link===request.invite_link))return {'@type':'error',code:400,message:'合成撤销要求当前账号确切存在的链接'};
      this.revokedInvites.add(String(request.invite_link));this.inviteNames.delete(String(request.invite_link));this.inviteAssociations.delete(String(request.invite_link));return {'@type':'ok'};
    }
    if(request['@type']==='getChatsForChatFolderInviteLink'){
      if(request.chat_folder_id===2)return {'@type':'chats',total_count:2,chat_ids:[12,14]};
      const folder=this.handle({'@type':'getChatFolder',chat_folder_id:request.chat_folder_id});
      if(folder?.['@type']!=='chatFolder')return {'@type':'error',code:404,message:'合成目录不存在'};
      const ids=(folder.pinned_chat_ids as number[]).concat(folder.included_chat_ids as number[]),suitable=ids.filter(id=>id===12);
      return {'@type':'chats',total_count:suitable.length,chat_ids:suitable};
    }
    if(request['@type']==='editChatFolderInviteLink'){
      const existing=this.handle({'@type':'getChatFolderInviteLinks',chat_folder_id:request.chat_folder_id});
      const link=Array.isArray(existing?.invite_links)?existing.invite_links.map(asObject).find(value=>value.invite_link===request.invite_link):undefined;
      const nameOnly=JSON.stringify(link?.chat_ids)===JSON.stringify(request.chat_ids),associationOnly=request.name===link?.name&&Array.isArray(request.chat_ids)&&request.chat_ids.length===1&&request.chat_ids[0]===12;
      if(!link||typeof request.name!=='string'||!validInviteName(request.name)||!Array.isArray(request.chat_ids)||(!nameOnly&&!associationOnly))return {'@type':'error',code:400,message:'合成编辑只允许名称或原名称不变的适用超级群12名单，禁止混合修改/升级'};
      this.inviteNames.set(String(request.invite_link),request.name);this.inviteAssociations.set(String(request.invite_link),(request.chat_ids as number[]).slice());return {...link,name:request.name,chat_ids:(request.chat_ids as number[]).slice()};
    }
    if(request['@type']==='getChatFolderInviteLinks'){
      if(request.chat_folder_id!==2){
        const folderId=numberValue(request.chat_folder_id);
        if(!this.members.has(folderId))return {'@type':'error',code:404,message:'合成目录不存在'};
        return {'@type':'chatFolderInviteLinks',invite_links:(this.firstInvites.get(folderId)||[]).filter(link=>!this.revokedInvites.has(String(link.invite_link))).map(link=>({...link,name:this.inviteNames.get(String(link.invite_link))??String(link.name),chat_ids:(this.inviteAssociations.get(String(link.invite_link))??link.chat_ids as number[]).slice()}))};
      }
      return {'@type':'chatFolderInviteLinks',invite_links:[
        {'@type':'chatFolderInviteLink',invite_link:'https://t.me/addlist/HarmogramSyntheticA',name:this.inviteNames.get('https://t.me/addlist/HarmogramSyntheticA')??'兴趣小组 · 演示',chat_ids:(this.inviteAssociations.get('https://t.me/addlist/HarmogramSyntheticA')??[12,14]).slice()},
        {'@type':'chatFolderInviteLink',invite_link:'https://t.me/addlist/HarmogramSyntheticB',name:this.inviteNames.get('https://t.me/addlist/HarmogramSyntheticB')??'',chat_ids:(this.inviteAssociations.get('https://t.me/addlist/HarmogramSyntheticB')??[12]).slice()}
      ].concat(this.createdInvites.map(link=>({'@type':'chatFolderInviteLink',invite_link:String(link.invite_link),name:this.inviteNames.get(String(link.invite_link))??String(link.name),chat_ids:(this.inviteAssociations.get(String(link.invite_link))??link.chat_ids as number[]).slice()}))).filter(link=>!this.revokedInvites.has(link.invite_link))};
    }
    if(request['@type']==='getOption'&&request.name==='is_premium')return {'@type':'optionValueBoolean',value:false};
    if(request['@type']==='reorderChatFolders'){
      const ids=request.chat_folder_ids,position=request.main_chat_list_position;
      if(!Array.isArray(ids)||ids.length!==this.order.length||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='number'||!this.order.includes(id))||typeof position!=='number'||!Number.isInteger(position)||position<0||position>ids.length)return {'@type':'error',code:400,message:'合成排序必须包含所有确切文件夹，主列表位置有效'};
      this.order=ids.slice() as number[];this.mainPosition=0; // Pinned TDLib forces Main first for non-Premium.
      emit(this.update());return {'@type':'ok'};
    }
    if(request['@type']==='deleteChatFolder'){
      const folderId=numberValue(request.chat_folder_id),folder=this.handle({'@type':'getChatFolder',chat_folder_id:folderId});
      if(!Array.isArray(request.leave_chat_ids)||request.leave_chat_ids.length||folder?.is_shareable===true)return {'@type':'error',code:400,message:'合成移除只支持非共享文件夹，且不得退出任何聊天'};
      if(!this.members.has(folderId))return {'@type':'ok'};
      const unconfirmed=asObject(asObject(folder?.name).text).text==='移除回执演示';
      const ids=Array.from(new Set(this.members.get(folderId)!.concat(this.effective(folderId))));this.members.delete(folderId);this.names.delete(folderId);this.created.delete(folderId);this.edited.delete(folderId);this.typeEdited.delete(folderId);this.fixedEdited.delete(folderId);this.loaded.delete(folderId);
      const position=this.order.indexOf(folderId);if(position<this.mainPosition)this.mainPosition--;this.order=this.order.filter(id=>id!==folderId);
      for(const chatId of ids)emit({'@type':'updateChatPosition',chat_id:chatId,position:{'@type':'chatPosition',list:{'@type':'chatListFolder',chat_folder_id:folderId},order:'0',is_pinned:false,source:null}});
      emit(this.update());return unconfirmed?{'@type':'error',code:500,message:'合成移除结果已改变，但回执故意失败'}:{'@type':'ok'};
    }
    if(request['@type']==='getOption'&&['chat_folder_count_max','chat_folder_chosen_chat_count_max'].includes(String(request.name)))return {'@type':'optionValueInteger',value:request.name==='chat_folder_count_max'?'10':'100'};
    if(request['@type']==='createChatFolder'){
      try{
        const folder=renameFolderSnapshot(request.folder),text=asObject(asObject(folder.name).text).text;
        const expected=newFolderConfiguration(String(text),folder.include_groups===true,folder.include_channels===true);
        if(this.members.size>=10||JSON.stringify(folder)!==JSON.stringify(expected))throw new Error('范围无效');
        const folderId=this.nextId++;this.created.set(folderId,folder);this.order.push(folderId);
        // Fixed, explicitly synthetic initial memberships, not a remote rule evaluator.
        this.members.set(folderId,(folder.include_groups?[2,3,8,10,11,12,14,15,16]:[]).concat(folder.include_channels?[5]:[]));
        const update=this.update();emit(update);
        if(text==='回执未确认演示')return {'@type':'ok'}; // Created locally, intentionally malformed receipt.
        return (update.chat_folders as TdObject[]).find(info=>info.id===folderId);
      }catch(_){return {'@type':'error',code:400,message:'合成创建只支持非共享的群组/频道类型范围'};}
    }
    if (request['@type'] === 'editChatFolder') {
      const folderId = numberValue(request.chat_folder_id), current = this.handle({ '@type':'getChatFolder',chat_folder_id:folderId }), folder = asObject(request.folder), name = asObject(folder.name), text = asObject(name.text);
      if(current?.['@type']!=='chatFolder')return {'@type':'error',code:404,message:'合成文件夹不存在'};
      const nameOnly=Object.keys(current).every(key=>key==='name'||JSON.stringify(current[key])===JSON.stringify(folder[key]));
      const stateOnly=Object.keys(current).every(key=>['exclude_muted','exclude_read','exclude_archived'].includes(key)||JSON.stringify(current[key])===JSON.stringify(folder[key]));
      const typeOnly=Object.keys(current).every(key=>['include_contacts','include_non_contacts','include_bots','include_groups','include_channels'].includes(key)||JSON.stringify(current[key])===JSON.stringify(folder[key]));
      const fixedOnly=Object.keys(current).every(key=>['pinned_chat_ids','included_chat_ids','excluded_chat_ids'].includes(key)||JSON.stringify(current[key])===JSON.stringify(folder[key]));
      try{
        renameFolderSnapshot(folder);
        if(nameOnly){
          if(name['@type']!=='chatFolderName'||text['@type']!=='formattedText'||typeof text.text!=='string'||!text.text.trim()||Array.from(text.text).length>12||/[\u0000-\u001f\u007f]/.test(text.text)||!Array.isArray(text.entities)||text.entities.length||name.animate_custom_emoji!==asObject(current.name).animate_custom_emoji)throw new Error('名称无效');
          this.names.set(folderId,asObject(JSON.parse(JSON.stringify(name))));
        }else if(stateOnly){
          const checked=stateFolderConfiguration(current,folder.exclude_muted as boolean,folder.exclude_read as boolean,folder.exclude_archived as boolean);
          if(JSON.stringify(checked)!==JSON.stringify(renameFolderSnapshot(folder)))throw new Error('状态范围无效');
          this.edited.set(folderId,checked);this.loaded.delete(folderId);
        }else if(typeOnly){
          const checked=folderTypeConfiguration(current,{contacts:folder.include_contacts as boolean,nonContacts:folder.include_non_contacts as boolean,bots:folder.include_bots as boolean,groups:folder.include_groups as boolean,channels:folder.include_channels as boolean},100);
          if(JSON.stringify(checked)!==JSON.stringify(renameFolderSnapshot(folder)))throw new Error('类型范围无效');
          const previous=this.effective(folderId);this.edited.set(folderId,checked);this.typeEdited.add(folderId);this.loaded.delete(folderId);
          const next=this.effective(folderId);
          for(const chatId of previous.filter(id=>!next.includes(id)))emit({'@type':'updateChatPosition',chat_id:chatId,position:{'@type':'chatPosition',list:{'@type':'chatListFolder',chat_folder_id:folderId},order:'0',is_pinned:false,source:null}});
        }else if(fixedOnly){
          const before=renameFolderSnapshot(current),after=renameFolderSnapshot(folder),kinds=['pinned','included','excluded'];
          const locate=(value:TdObject,id:number):string=>kinds.find(kind=>(value[`${kind}_chat_ids`] as number[]).includes(id))||'removed';
          const ids=Array.from(new Set(kinds.flatMap(kind=>(before[`${kind}_chat_ids`] as number[]).concat(after[`${kind}_chat_ids`] as number[])))),changed=ids.filter(id=>locate(before,id)!==locate(after,id));
          let checked:TdObject|undefined;
          if(changed.length===1){
            const id=changed[0],from=locate(before,id),to=locate(after,id);
            if(from==='removed'&&['pinned','included','excluded'].includes(to)){
              if(this.stateOf(id).listed!==true)throw new Error('新增目标不是现有已列出合成会话');
              checked=addFixedFolderConfiguration(before,id,to as FolderFixedAdditionKind,100);
            }
            else{
              if(!['pinned','included','excluded'].includes(from)||!['pinned','included','excluded','removed'].includes(to))throw new Error('目标位置无效');
              checked=fixedFolderConfiguration(before,{chatId:id,from:from as 'pinned'|'included'|'excluded',to:to as 'pinned'|'included'|'excluded'|'removed'},100);
            }
          }else if(changed.length===0){
            const pins=after.pinned_chat_ids as number[],old=before.pinned_chat_ids as number[];
            for(const id of old){const position=pins.indexOf(id)+1;if(position===old.indexOf(id)+1||position<1)continue;const candidate=fixedPinnedPositionConfiguration(before,id,position,100);if(sameFixedFolderConfiguration(candidate,after)){checked=candidate;break;}}
          }
          if(!checked)throw new Error('合成名单只支持单项新增、调整或置顶位移');
          if(!sameFixedFolderConfiguration(checked,after))throw new Error('名单配置不一致');
          const previous=this.effective(folderId);this.edited.set(folderId,checked);this.fixedEdited.add(folderId);this.loaded.delete(folderId);
          // Keep explicit existing synthetic type fixtures; add no discovered or
          // invented membership. Include only the already configured targets.
          const candidates=Array.from(new Set((this.members.get(folderId)||[]).concat(checked.pinned_chat_ids as number[],checked.included_chat_ids as number[])));
          this.members.set(folderId,candidates);
          const next=this.effective(folderId);for(const chatId of previous.filter(chatId=>!next.includes(chatId)))emit({'@type':'updateChatPosition',chat_id:chatId,position:{'@type':'chatPosition',list:{'@type':'chatListFolder',chat_folder_id:folderId},order:'0',is_pinned:false,source:null}});
        }else throw new Error('混合修改不可用');
      }catch(_){return {'@type':'error',code:400,message:'合成编辑仅支持独立名称、状态、类型或单项固定名单，其他配置保留'};}
      const update=this.update();emit(update);
      return (update.chat_folders as TdObject[]).find(info=>info.id===folderId);
    }
    if(request['@type']==='getChatFolder'){
      const folderId=numberValue(request.chat_folder_id),ids=this.members.get(folderId);
      if(!ids)return { '@type':'error',code:404,message:'合成文件夹不存在' };
      const changed=this.edited.get(folderId)||this.created.get(folderId);if(changed)return {...asObject(JSON.parse(JSON.stringify(changed))),name:this.name(folderId)};
      return { '@type':'chatFolder',name:this.name(folderId),icon:{ '@type':'chatFolderIcon',name:folderId===1?'Work':'All' },color_id:folderId-1,is_shareable:folderId===2,pinned_chat_ids:folderId===1?[8]:[],included_chat_ids:folderId===1?ids.filter(id=>id!==8):ids.slice(),excluded_chat_ids:[],exclude_muted:false,exclude_read:false,exclude_archived:false,include_contacts:false,include_non_contacts:false,include_bots:false,include_groups:folderId===1,include_channels:folderId===3 };
    }
    const list=asObject(request.chat_list);
    if(list['@type']!=='chatListFolder'||!['loadChats','getChats'].includes(request['@type']))return undefined;
    const folderId=numberValue(list.chat_folder_id),ids=this.effective(folderId);
    if(!this.members.has(folderId))return { '@type':'error',code:404,message:'合成文件夹不存在' };
    if(request['@type']==='loadChats'){
      if(this.loaded.has(folderId)||!ids.length)return { '@type':'error',code:404,message:'合成文件夹已读完' };
      this.loaded.add(folderId);return { '@type':'ok' };
    }
    return { '@type':'chats',total_count:ids.length,chat_ids:this.loaded.has(folderId)?ids.slice(0,numberValue(request.limit)):[] };
  }
}
