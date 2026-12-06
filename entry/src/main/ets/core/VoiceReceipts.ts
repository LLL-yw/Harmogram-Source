import { asObject } from './Models';
import { TdClient } from './TdClient';
import type { MusicSnapshot } from './MusicPlayer';
export class VoiceReceipts {
  private client: TdClient;
  private allowed: () => boolean;
  private stopped: boolean = false;
  private attempted = new Set<string>();
  constructor(client: TdClient, allowed: () => boolean) { this.client = client; this.allowed = allowed; }
  stop(): void { this.stopped = true; this.attempted.clear(); }
  async heard(snapshot: MusicSnapshot, current: () => boolean): Promise<void> {
    const track = snapshot.track;
    if (this.stopped || !this.allowed() || !current() || snapshot.state !== 'playing' || !Number.isFinite(snapshot.position) || snapshot.position < 500 || track?.kind !== 'voice' ||
      !Number.isSafeInteger(track.sourceChatId) || !track.sourceChatId || !Number.isSafeInteger(track.sourceMessageId) || (track.sourceMessageId || 0) <= 0 || typeof track.id !== 'string' || !/^[1-9]\d{0,9}$/.test(track.id) || Number(track.id) > 2147483647) return;
    const chatId = track.sourceChatId, messageId = track.sourceMessageId, key = `${chatId}:${messageId}:${track.id}`;
    if (this.attempted.has(key) || this.attempted.size >= 200) return;
    this.attempted.add(key);
    try {
      const raw = await this.client.request('getMessage', { chat_id: chatId, message_id: messageId });
      if (this.stopped || !this.allowed() || !current()) { this.attempted.delete(key); return; }
      const content = asObject(raw.content), voice = asObject(content.voice_note), file = asObject(voice.voice);
      if (raw['@type'] !== 'message' || raw.chat_id !== chatId || raw.id !== messageId || raw.is_outgoing !== false || raw.sending_state != null || raw.scheduling_state != null || raw.self_destruct_type != null || raw.ephemeral_content != null ||
        raw.self_destruct_in != null && (typeof raw.self_destruct_in !== 'number' || !Number.isFinite(raw.self_destruct_in) || raw.self_destruct_in !== 0) || content['@type'] !== 'messageVoiceNote' || content.is_listened !== false || voice['@type'] !== 'voiceNote' || file['@type'] !== 'file' || file.id !== Number(track.id)) return;
      await this.client.request('openMessageContent', { chat_id: chatId, message_id: messageId });
      // Only the TDLib update/new message snapshot changes the listened badge. Never replay uncertain opens.
    } catch (_) { /* Bounded one attempt per message/file, no guessed success or automatic mutation retry. */ }
  }
}
