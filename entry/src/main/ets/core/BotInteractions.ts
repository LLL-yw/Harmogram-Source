import { asObject } from './Models';
import { TdClient } from './TdClient';
import { displayUserText } from './UserIdentity';
import { isScheduledMessage } from './MessageSchedule';

export interface BotCommandChoice { key: number; command: string; description: string; supported: boolean; }
export interface BotButtonChoice { key: number; label: string; kind: string; supported: boolean; hint: string; }
interface BotButtonRecord extends BotButtonChoice { data: string; text: string; }
interface BotSource { botId: number; name: string; keyboard: boolean; markupFlags: string; commands: BotCommandChoice[]; buttons: BotButtonRecord[]; }
export interface BotSnapshot { scope: number; chatId: number; messageId: number; name: string; keyboard: boolean; commands: BotCommandChoice[]; buttons: BotButtonChoice[]; selected: string; phase: string; busy: boolean; answer: string; alert: boolean; externalLink: boolean; error: string; }
export function emptyBot(scope: number = 0): BotSnapshot { return { scope, chatId: 0, messageId: 0, name: '', keyboard: false, commands: [], buttons: [], selected: '', phase: 'closed', busy: false, answer: '', alert: false, externalLink: false, error: '' }; }
export function validCallbackData(value: unknown): value is string {
  if (typeof value !== 'string' || !value.length || value.length > 88 || value.length % 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return false;
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0, bytes = value.length / 4 * 3 - padding, alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  return bytes > 0 && bytes <= 64 && (padding !== 2 || (alphabet.indexOf(value[value.length - 3]) & 15) === 0) && (padding !== 1 || (alphabet.indexOf(value[value.length - 2]) & 3) === 0);
}
export class BotInteractions {
  private state = emptyBot();
  private owner = 0;
  private generation = 0;
  private source?: BotSource;
  private selected = -1;
  private stopped = false;
  private work?: Promise<void>;
  private uncertain = new Set<string>();
  private listeners = new Set<() => void>();
  private client: TdClient;
  private allowed: () => boolean;
  private unsubscribe: () => void;
  constructor(client: TdClient, allowed: () => boolean) {
    this.client = client; this.allowed = allowed;
    this.unsubscribe = client.subscribe(update => {
      if (update['@type'] === 'updateAuthorizationState' && asObject(update.authorization_state)['@type'] !== 'authorizationStateReady') this.suspend();
      if (update.chat_id !== this.state.chatId || (!this.state.messageId && !this.state.keyboard)) return;
      if (update['@type'] === 'updateChatReplyMarkup' && this.state.keyboard || (update['@type'] === 'updateMessageContent' || update['@type'] === 'updateMessageReplyMarkup') && update.message_id === this.state.messageId ||
        update['@type'] === 'updateDeleteMessages' && Array.isArray(update.message_ids) && update.message_ids.includes(this.state.messageId)) this.suspend();
    });
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private changed(): void { this.listeners.forEach(listener => listener()); }
  snapshot(): BotSnapshot { return { ...this.state, busy: this.state.busy || !!this.work, commands: this.state.commands.map(command => ({ ...command })), buttons: this.state.buttons.map(button => ({ ...button })) }; }
  private guard(scope: number): void { if (this.stopped || scope !== this.state.scope || !this.allowed() || this.generation !== this.client.connectionGeneration) throw new Error('机器人操作已结束'); }
  private async read(scope: number): Promise<BotSource> {
    const me = await this.client.request('getMe'); this.guard(scope);
    if (me['@type'] !== 'user' || !Number.isSafeInteger(me.id) || Number(me.id) <= 0 || this.owner && me.id !== this.owner) throw new Error('机器人操作账号已变化');
    this.owner = Number(me.id);
    const chat = await this.client.request('getChat', { chat_id: this.state.chatId }); this.guard(scope); const type = asObject(chat.type);
    if (chat['@type'] !== 'chat' || chat.id !== this.state.chatId || type['@type'] !== 'chatTypePrivate' || !Number.isSafeInteger(type.user_id) || Number(type.user_id) <= 0 || asObject(chat.block_list)['@type'] === 'blockListMain') throw new Error('此入口仅支持未屏蔽的机器人私聊');
    if (this.state.keyboard && !this.state.messageId) {
      const activeId = chat.reply_markup_message_id ?? 0;
      if (!Number.isSafeInteger(activeId) || Number(activeId) < 0) throw new Error('回复键盘编号无效');
      this.state.messageId = Number(activeId);
    }
    const user = await this.client.request('getUser', { user_id: type.user_id }); this.guard(scope);
    if (user['@type'] !== 'user' || user.id !== type.user_id || user.have_access !== true || asObject(user.type)['@type'] !== 'userTypeBot') throw new Error('收件人不是可访问的机器人');
    const source: BotSource = { botId: Number(user.id), name: displayUserText(user.first_name, 80) || '机器人', keyboard: this.state.keyboard, markupFlags: '', commands: [], buttons: [] };
    if (this.state.messageId) {
      const message = await this.client.request('getMessage', { chat_id: this.state.chatId, message_id: this.state.messageId }); this.guard(scope);
      const sender = asObject(message.sender_id), markup = asObject(message.reply_markup);
      if (message['@type'] !== 'message' || message.chat_id !== this.state.chatId || message.id !== this.state.messageId || message.is_outgoing !== false || message.sending_state != null ||
        isScheduledMessage(message) || message.forward_info != null || message.ephemeral_content != null || message.self_destruct_type != null ||
        sender['@type'] !== 'messageSenderUser' || sender.user_id !== user.id || !['replyMarkupInlineKeyboard', 'replyMarkupShowKeyboard'].includes(markup['@type']) || !Array.isArray(markup.rows) || markup.rows.length > 16) throw new Error('原机器人消息或按钮已变化');
      source.keyboard = markup['@type'] === 'replyMarkupShowKeyboard';
      if (this.state.keyboard && !source.keyboard) throw new Error('回复键盘已变化');
      if (source.keyboard) {
        this.state.keyboard = true;
        if (chat.reply_markup_message_id !== message.id || [markup.is_persistent, markup.resize_keyboard, markup.one_time, markup.is_personal, markup.force_reply].some(value => typeof value !== 'boolean')) throw new Error('此回复键盘已不再生效');
        source.markupFlags = JSON.stringify([markup.is_persistent, markup.resize_keyboard, markup.one_time, markup.is_personal, markup.force_reply]);
      }
      for (const rawRow of markup.rows) {
        if (!Array.isArray(rawRow) || rawRow.length > 8 || source.buttons.length + rawRow.length > 64) throw new Error('机器人按钮超出当前支持范围');
        for (const raw of rawRow) {
          const button = asObject(raw), action = asObject(button.type);
          const callback = !source.keyboard && button['@type'] === 'inlineKeyboardButton' && action['@type'] === 'inlineKeyboardButtonTypeCallback' && validCallbackData(action.data);
          const text = source.keyboard && markup.force_reply === false && button['@type'] === 'keyboardButton' && action['@type'] === 'keyboardButtonTypeText' && typeof button.text === 'string' &&
            button.text.trim().length > 0 && Array.from(button.text).length <= 1024 && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(button.text);
          source.buttons.push({ key: source.buttons.length, label: displayUserText(button.text, 128) || '未命名按钮', kind: callback ? 'callback' : text ? 'text' : 'unsupported', supported: callback || text,
            data: callback ? String(action.data) : '', text: text ? String(button.text) : '', hint: callback || text ? '' :
              action['@type'] === 'keyboardButtonTypeRequestPhoneNumber' ? '此按钮请求手机号，当前不支持' : action['@type'] === 'keyboardButtonTypeRequestLocation' ? '此按钮请求位置，当前不支持' :
              action['@type'] === 'inlineKeyboardButtonTypeCallbackWithPassword' ? '此按钮要求密码，当前不支持' : '此按钮类型尚未接入，请在支持的客户端处理' });
        }
      }
    } else if (!this.state.keyboard) {
      const full = await this.client.request('getUserFullInfo', { user_id: user.id }); this.guard(scope); const bot = asObject(full.bot_info);
      if (full['@type'] !== 'userFullInfo' || bot['@type'] !== 'botInfo' || !Array.isArray(bot.commands) || bot.commands.length > 100) throw new Error('机器人命令暂不可用');
      source.commands = bot.commands.map((raw, key) => { const command = asObject(raw), text = typeof command.command === 'string' && /^[a-z0-9_]{1,32}$/.test(command.command) ? command.command : '';
        return { key, command: text, description: displayUserText(command.description, 256), supported: command['@type'] === 'botCommand' && !!text && command.is_ephemeral === false }; });
    }
    const current = await this.client.request('getChat', { chat_id: this.state.chatId }); this.guard(scope);
    if (current['@type'] !== 'chat' || current.id !== this.state.chatId || asObject(current.type)['@type'] !== 'chatTypePrivate' || asObject(current.type).user_id !== source.botId ||
      asObject(current.block_list)['@type'] === 'blockListMain' || source.keyboard && (current.reply_markup_message_id ?? 0) !== this.state.messageId) throw new Error('机器人会话或键盘已变化');
    const checked = await this.client.request('getMe'); this.guard(scope);
    if (checked['@type'] !== 'user' || checked.id !== this.owner) throw new Error('账号回读未确认');
    return source;
  }
  private run(scope: number, action: () => Promise<void>): Promise<void> {
    if (this.work) return Promise.reject(new Error('机器人操作正在进行'));
    this.state.busy = true; this.state.error = '';
    const work = action().catch(() => { if (scope === this.state.scope) this.state.error = '操作未确认，请核对原消息并刷新；不自动重试按钮'; throw new Error('机器人操作未完成'); })
      .finally(() => { if (this.work === work) { this.work = undefined; this.state.busy = false; this.changed(); } });
    this.work = work; this.changed(); return work;
  }
  async open(chatId: number, messageId: number = 0, activeKeyboard: boolean = false): Promise<void> {
    if (this.work || this.stopped || !Number.isSafeInteger(chatId) || !chatId || !Number.isSafeInteger(messageId) || messageId < 0) throw new Error('机器人目标无效');
    this.state = { ...emptyBot(this.state.scope + 1), chatId, messageId, keyboard: activeKeyboard, phase: 'loading' }; this.generation = this.client.connectionGeneration; this.source = undefined; this.selected = -1;
    const scope = this.state.scope;
    await this.run(scope, async () => { const source = await this.read(scope); this.guard(scope); this.source = source; this.state.name = source.name; this.state.commands = source.commands; this.state.keyboard = source.keyboard;
      this.state.buttons = source.buttons.map(button => ({ key: button.key, label: button.label, kind: button.kind, supported: button.supported, hint: button.hint })); this.state.phase = 'ready'; });
  }
  choose(key: number): void {
    this.guard(this.state.scope); const button = this.source?.buttons.find(button => button.key === key);
    if (this.work || this.state.phase !== 'ready' || !button?.supported || button.kind !== 'callback') throw new Error('此按钮不可用');
    this.selected = key; this.state.selected = button.label; this.state.phase = 'confirm'; this.changed();
  }
  cancel(): void { if (this.work || this.state.phase !== 'confirm') return; this.selected = -1; this.state.selected = ''; this.state.phase = 'ready'; this.changed(); }
  async confirm(): Promise<void> {
    if (this.state.phase !== 'confirm' || !this.source) throw new Error('请先明确选择按钮');
    const scope = this.state.scope, expected = this.source, button = expected.buttons.find(button => button.key === this.selected);
    if (!button?.supported || button.kind !== 'callback') throw new Error('按钮不可用');
    const key = JSON.stringify([this.state.chatId, this.state.messageId, expected.botId, button.data]);
    if (this.uncertain.has(key) || this.uncertain.size >= 64) throw new Error('此按钮上次结果未确认，当前连接不重复提交');
    await this.run(scope, async () => {
      if (JSON.stringify(await this.read(scope)) !== JSON.stringify(expected)) { this.suspend(); throw new Error('按钮已变化'); }
      this.guard(scope);
      this.uncertain.add(key);
      const answer = await this.client.request('getCallbackQueryAnswer', { chat_id: this.state.chatId, message_id: this.state.messageId, payload: { '@type': 'callbackQueryPayloadData', data: button.data } }); this.guard(scope);
      const me = await this.client.request('getMe'); this.guard(scope);
      if (me['@type'] !== 'user' || me.id !== this.owner || answer['@type'] !== 'callbackQueryAnswer' || typeof answer.text !== 'string' || answer.text.length > 4096 || typeof answer.show_alert !== 'boolean' || typeof answer.url !== 'string') throw new Error('机器人回执未确认');
      this.uncertain.delete(key); this.state.answer = displayUserText(answer.text, 1024); this.state.alert = answer.show_alert; this.state.externalLink = !!answer.url;
      this.state.phase = 'ready'; this.state.selected = ''; this.selected = -1;
    });
  }
  async command(key: number): Promise<string> {
    if (this.state.phase !== 'ready' || this.state.messageId || !this.source) throw new Error('命令目录不可用');
    const scope = this.state.scope, expected = this.source, command = expected.commands.find(command => command.key === key); let result = '';
    if (!command?.supported) throw new Error('临时命令或此命令类型暂不支持');
    await this.run(scope, async () => { if (JSON.stringify(await this.read(scope)) !== JSON.stringify(expected)) { this.suspend(); throw new Error('命令已变化'); } this.guard(scope); result = command.command; }); this.guard(scope); return result;
  }
  async keyboardText(key: number): Promise<string> {
    if (this.state.phase !== 'ready' || !this.state.keyboard || !this.source) throw new Error('回复键盘不可用');
    const scope = this.state.scope, expected = this.source, button = expected.buttons.find(button => button.key === key); let result = '';
    if (!button?.supported || button.kind !== 'text') throw new Error('此按钮不支持填入普通文字');
    await this.run(scope, async () => { if (JSON.stringify(await this.read(scope)) !== JSON.stringify(expected)) { this.suspend(); throw new Error('回复键盘已变化'); } this.guard(scope); result = button.text; }); this.guard(scope); return result;
  }
  suspend(): void { if (this.state.phase === 'changed' && !this.source) return; ++this.state.scope; this.source = undefined; this.selected = -1; this.state.commands = []; this.state.buttons = []; this.state.selected = ''; this.state.answer = ''; this.state.alert = false; this.state.externalLink = false; this.state.phase = 'changed'; this.state.error = '状态已变化，请重新读取机器人资料或原消息'; this.changed(); }
  close(): void { this.suspend(); this.state = emptyBot(this.state.scope); this.changed(); }
  stop(): void { this.stopped = true; this.close(); this.unsubscribe(); this.listeners.clear(); }
}
