import { textValue } from './Models';
import type { TdObject } from './Models';

// Documentation-reserved IPs and synthetic device names. No real account or host inventory.
export class DemoDevices {
  private items: TdObject[] = [];
  private connected: boolean = true;
  reset(): void {
    this.connected = true;
    this.items = [
      this.session('9223372036854775807', true, 'Harmogram', '鸿蒙模拟器 · 演示', 'HarmonyOS', '7', '192.0.2.1', '演示区域 A', 1792112400),
      this.session('9007199254740993', false, 'Telegram Desktop', '桌面设备 · 演示', 'Windows', '11', '198.51.100.2', '演示区域 B', 1792108800),
      { ...this.session('-9223372036854775808', false, 'Telegram', '平板设备 · 演示', 'Android', '16', '203.0.113.3', '演示区域 C', 1792105200), is_unconfirmed: true }
    ];
  }
  private session(id: string, current: boolean, app: string, model: string, platform: string, system: string, ip: string, location: string, active: number): TdObject {
    return { '@type': 'session', id, is_current: current, is_password_pending: false, is_unconfirmed: false,
      can_accept_secret_chats: !current, can_accept_calls: true, device_type: { '@type': 'sessionDeviceTypeUnknown' },
      api_id: 1, application_name: app, application_version: '演示版', is_official_application: !current,
      device_model: model, platform, system_version: system, log_in_date: 1792000000, last_active_date: active, ip_address: ip, location };
  }
  handle(request: TdObject): TdObject | undefined {
    switch (request['@type']) {
      case 'getActiveSessions': return { '@type': 'sessions', sessions: this.items, inactive_session_ttl_days: 180 };
      case 'getBusinessConnectedBot': return this.connected ? { '@type': 'businessConnectedBotInfo', bot: { '@type': 'businessConnectedBot', bot_user_id: 9000 },
        connection_date: 1792000000, device_model: '企业连接设备 · 演示', location: '演示区域 D' } : { '@type': 'error', code: 404, message: 'No synthetic bot' };
      case 'terminateSession': {
        const id = textValue(request.session_id), item = this.items.find(item => item.id === id);
        if (!item || item.is_current) return { '@type': 'error', code: 400, message: 'Invalid synthetic session' };
        this.items = this.items.filter(item => item.id !== id); return { '@type': 'ok' };
      }
      case 'terminateAllOtherSessions': this.items = this.items.filter(item => item.is_current); return { '@type': 'ok' };
      case 'deleteBusinessConnectedBot':
        if (!this.connected || request.bot_user_id !== 9000) return { '@type': 'error', code: 400, message: 'Invalid synthetic bot' };
        this.connected = false; return { '@type': 'ok' };
    }
    return undefined;
  }
}
