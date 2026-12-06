import { asObject, decodeMessage } from './Models';
import type { TdObject } from './Models';
import { TdClient } from './TdClient';
import { NotificationGroups } from './NotificationGroups';
import type { NotificationDeliveryCandidate } from './NotificationDeliveryMetadata';
import { NotificationScopes } from './NotificationScopes';
import { decodeMessageNotificationSettings, notificationScopeForChat, resolveMessageNotifications } from './NotificationPreferences';
import type { MessageNotificationSettings } from './NotificationPreferences';

export interface NotificationSourceSample { token: number; muted: boolean; sound: string; previewAllowed: boolean; }
// Internal account witness. Never put this object in OS payloads, UI snapshots,
// logs or persistence; only an unrelated opaque click URI may leave the process.
export interface NotificationSourceBinding {
  instance: number; authorizationRevision: number; owner: number; clientGeneration: number; synthetic: boolean;
  groupId: number; notificationId: number; notificationConnection: number;
}
interface Context {
  token: number; owner: number; clientGeneration: number; candidate: NotificationDeliveryCandidate; scope: string;
  settings: MessageNotificationSettings; receivedAt: number; verifiedAt: number; scopeRevision: number;
}
function member(value: unknown): boolean {
  const status = asObject(value), type = status['@type'];
  return type === 'chatMemberStatusAdministrator' || type === 'chatMemberStatusCreator' && status.is_member === true ||
    type === 'chatMemberStatusMember' && status.member_until_date === 0 || type === 'chatMemberStatusRestricted' && status.is_member === true;
}

// Explicit source/settings verification only, with a five-second monotonic
// lifetime. No OS permission, enablement, foreground policy or publishing grant.
export class NotificationDeliverySource {
  private static nextToken = 0;
  private static nextInstance = 0;
  private instance = ++NotificationDeliverySource.nextInstance;
  private authorizationRevision = 0;
  private client: TdClient; private groups: NotificationGroups; private scopes: NotificationScopes;
  private allowed: () => boolean; private mode: boolean; private closed = false; private epoch = 0;
  private readingGeneration = 0;
  private context: Context | undefined;
  private flight: { group: number; id: number; intent: string; job: Promise<NotificationSourceSample> } | undefined;
  private unsubscribe: () => void;
  private invalidations = new Set<() => void>();
  subscribeInvalidation(listener: () => void): () => void { if (this.closed) return () => {}; this.invalidations.add(listener); return () => { this.invalidations.delete(listener); }; }
  constructor(client: TdClient, groups: NotificationGroups, scopes: NotificationScopes, allowed: () => boolean) {
    this.client = client; this.groups = groups; this.scopes = scopes; this.allowed = allowed; this.mode = client.synthetic;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') ++this.authorizationRevision;
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady' ||
        update['@type'] === 'updateConnectionState' && asObject(update.state)['@type'] !== 'connectionStateReady' ||
        ['updateUser', 'updateBasicGroup', 'updateSupergroup', 'updateChatPermissions'].includes(update['@type'])) this.suspend();
    });
  }
  private available(): boolean { return !this.closed && this.allowed() && this.client.connectionGeneration > 0 && this.mode === this.client.synthetic; }
  private guard(epoch: number, candidate: NotificationDeliveryCandidate): void {
    if (!this.available() || this.client.connectionGeneration !== this.readingGeneration || this.epoch !== epoch || !this.groups.deliveryCurrent(candidate)) throw new Error();
  }
  sample(token: number): NotificationSourceSample | undefined {
    const context = this.context;
    if (!context || context.token !== token || context.clientGeneration !== this.client.connectionGeneration || !this.available() || this.epoch !== token ||
      !this.groups.deliveryCurrent(context.candidate) || !this.scopes.ownedBy(context.owner)) return undefined;
    const now = this.scopes.sample(context.scope);
    if (!now || now.revision !== context.scopeRevision || now.observedAt < context.verifiedAt || now.observedAt - context.verifiedAt > 5000) return undefined;
    const settings = resolveMessageNotifications(context.scope, context.settings, now, context.receivedAt);
    if (!settings) return undefined;
    const sound = context.candidate.silent || context.candidate.soundId === '0' || settings.soundId === '0' ? 'off' :
      context.candidate.soundId === '-1' && settings.soundId === '-1' ? 'default' : 'custom';
    return { token, muted: settings.remainingMute > 0, sound, previewAllowed: context.candidate.showPreview && settings.showPreview };
  }
  binding(token: number): NotificationSourceBinding | undefined {
    const context = this.context;
    if (!context || !this.sample(token)) return undefined;
    return { instance: this.instance, authorizationRevision: this.authorizationRevision, owner: context.owner,
      clientGeneration: context.clientGeneration, synthetic: this.mode, groupId: context.candidate.groupId,
      notificationId: context.candidate.notificationId, notificationConnection: context.candidate.connection };
  }
  sameSession(binding: NotificationSourceBinding): boolean {
    return !!binding && this.available() && binding.instance === this.instance && binding.authorizationRevision === this.authorizationRevision &&
      binding.clientGeneration === this.client.connectionGeneration && binding.synthetic === this.mode && Number.isSafeInteger(binding.owner) && binding.owner > 0;
  }
  matchesBinding(token: number, binding: NotificationSourceBinding): boolean {
    const current = this.binding(token);
    return !!current && !!binding && this.sameSession(binding) && current.owner === binding.owner && current.groupId === binding.groupId &&
      current.notificationId === binding.notificationId && current.notificationConnection === binding.notificationConnection;
  }
  prepare(group: number, id: number, expected?: NotificationSourceBinding): Promise<NotificationSourceSample> {
    const binding = expected ? { ...expected } : undefined;
    const intent = binding ? `${binding.instance}:${binding.authorizationRevision}:${binding.owner}:${binding.clientGeneration}:${binding.synthetic}:${binding.groupId}:${binding.notificationId}:${binding.notificationConnection}` : '';
    if (this.flight) return this.flight.group === group && this.flight.id === id && this.flight.intent === intent ? this.flight.job : Promise.reject(new Error('提醒来源正在核对'));
    const epoch = this.epoch = ++NotificationDeliverySource.nextToken; this.context = undefined;
    const candidate = this.groups.deliveryCandidate(group, id);
    if (!this.available() || !candidate) return Promise.reject(new Error('提醒来源不可确认'));
    if (binding && (!this.sameSession(binding) || binding.groupId !== group || binding.notificationId !== id || binding.notificationConnection !== candidate.connection)) return Promise.reject(new Error('通知账号或来源已变化'));
    this.readingGeneration = this.client.connectionGeneration;
    const job = this.read(epoch, candidate, binding).catch(() => {
      if (this.epoch === epoch) this.context = undefined;
      throw new Error('提醒来源与设置未能完整确认');
    }).finally(() => { if (this.flight?.job === job) this.flight = undefined; });
    this.flight = { group, id, intent, job }; return job;
  }
  private validateChat(chat: TdObject, expected: number): string {
    const scope = notificationScopeForChat(chat), block = asObject(chat.block_list)['@type'];
    if (chat.id !== expected || !scope || chat.has_protected_content !== false ||
      chat.block_list !== null && block !== 'blockListStories' || chat.message_auto_delete_time !== 0 || chat.business_bot_manage_bar !== null) throw new Error();
    return scope;
  }
  private async access(epoch: number, candidate: NotificationDeliveryCandidate, chat: TdObject, owner: number): Promise<void> {
    const type = asObject(chat.type); let raw: TdObject;
    if (type['@type'] === 'chatTypePrivate') {
      if (type.user_id === owner) throw new Error();
      raw = await this.client.request('getUser', { user_id: type.user_id }); this.guard(epoch, candidate);
      if (raw['@type'] !== 'user' || raw.id !== type.user_id || raw.have_access !== true || !['userTypeRegular', 'userTypeBot'].includes(asObject(raw.type)['@type'])) throw new Error();
    } else if (type['@type'] === 'chatTypeBasicGroup') {
      raw = await this.client.request('getBasicGroup', { basic_group_id: type.basic_group_id }); this.guard(epoch, candidate);
      if (raw['@type'] !== 'basicGroup' || raw.id !== type.basic_group_id || raw.is_active !== true || raw.upgraded_to_supergroup_id !== 0 || !member(raw.status)) throw new Error();
    } else {
      raw = await this.client.request('getSupergroup', { supergroup_id: type.supergroup_id }); this.guard(epoch, candidate);
      if (raw['@type'] !== 'supergroup' || raw.id !== type.supergroup_id || raw.is_channel !== type.is_channel || raw.is_forum !== false || raw.is_direct_messages_group !== false || !member(raw.status)) throw new Error();
    }
  }
  private async read(epoch: number, candidate: NotificationDeliveryCandidate, expected?: NotificationSourceBinding): Promise<NotificationSourceSample> {
    const first = await this.client.request('getMe'); this.guard(epoch, candidate);
    if (first['@type'] !== 'user' || typeof first.id !== 'number' || !Number.isSafeInteger(first.id) || first.id <= 0) throw new Error();
    if (expected && (!this.sameSession(expected) || first.id !== expected.owner)) throw new Error();
    await this.scopes.refresh(); this.guard(epoch, candidate);
    if (!this.scopes.ownedBy(first.id)) { this.scopes.suspend(); throw new Error(); }
    const started = this.scopes.sample('private'); if (!started) throw new Error();
    const args = { chat_id: candidate.chatId, message_id: candidate.messageId };
    const message = await this.client.request('getMessage', args); this.guard(epoch, candidate);
    const properties = await this.client.request('getMessageProperties', args); this.guard(epoch, candidate);
    if (message['@type'] !== 'message' || message.chat_id !== candidate.chatId || message.id !== candidate.messageId ||
      message.is_outgoing !== false || message.sending_state !== null || message.scheduling_state != null || message.can_be_saved !== true || decodeMessage(message).persistentMediaBlocked ||
      asObject(message.content).is_secret === true || properties['@type'] !== 'messageProperties' || properties.can_be_saved !== true ||
      properties.has_protected_content_by_current_user !== false || properties.has_protected_content_by_other_user !== false) throw new Error();
    const chat = await this.client.request('getChat', { chat_id: candidate.chatId }); this.guard(epoch, candidate);
    const sourceScope = this.validateChat(chat, candidate.chatId), sourceSample = this.scopes.sample(sourceScope);
    await this.access(epoch, candidate, chat, first.id);
    const settingsChat = candidate.settingsChatId === candidate.chatId ? chat : await this.client.request('getChat', { chat_id: candidate.settingsChatId }); this.guard(epoch, candidate);
    const scope = this.validateChat(settingsChat, candidate.settingsChatId);
    const settings = decodeMessageNotificationSettings(settingsChat.notification_settings), sample = settingsChat === chat ? sourceSample : this.scopes.sample(scope);
    if (!settings || !sample) throw new Error();
    if (settingsChat !== chat) await this.access(epoch, candidate, settingsChat, first.id);
    const last = await this.client.request('getMe'); this.guard(epoch, candidate);
    if (last['@type'] !== 'user' || last.id !== first.id || !this.scopes.ownedBy(first.id)) { this.scopes.suspend(); throw new Error(); }
    const final = this.scopes.sample(scope);
    if (!final || final.revision !== sample.revision || final.observedAt - started.observedAt > 5000 || !resolveMessageNotifications(scope, settings, final, sample.observedAt)) throw new Error();
    this.context = { token: epoch, owner: first.id, clientGeneration: this.readingGeneration, candidate, scope, settings, receivedAt: sample.observedAt, verifiedAt: started.observedAt, scopeRevision: final.revision };
    const result = this.sample(epoch); if (!result) throw new Error(); return result;
  }
  suspend(): void { this.epoch = ++NotificationDeliverySource.nextToken; this.context = undefined; this.invalidations.forEach(listener => listener()); }
  stop(): void { if (!this.closed) { this.closed = true; this.suspend(); this.unsubscribe(); this.invalidations.clear(); } }
}
