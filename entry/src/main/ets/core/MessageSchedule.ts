import { asObject } from './Models';
export interface MessageSchedule { kind: string; known: boolean; sendDate: number; repeatPeriod: number; }
// Presence, not recognized kind, decides stream isolation. Unknown future states stay scheduled.
export function isScheduledMessage(value: unknown): boolean { return asObject(value).scheduling_state != null; }
export function messageSchedule(value: unknown): MessageSchedule {
  const raw = asObject(value).scheduling_state, state = asObject(raw), kind = state['@type'];
  if (raw == null) return { kind: 'none', known: true, sendDate: 0, repeatPeriod: 0 };
  const unknown = { kind: 'unknown', known: false, sendDate: 0, repeatPeriod: 0 };
  if (kind === 'messageSchedulingStateSendWhenOnline') return { kind: 'whenOnline', known: true, sendDate: 0, repeatPeriod: 0 };
  const date = state.send_date;
  if (typeof date !== 'number' || !Number.isInteger(date) || date <= 0 || date > 2147483647) return unknown;
  if (kind === 'messageSchedulingStateSendWhenVideoProcessed') return { kind: 'videoProcessing', known: true, sendDate: date, repeatPeriod: 0 };
  if (kind === 'messageSchedulingStateSendAtDate' && typeof state.repeat_period === 'number' && [0,60,300,86400,604800,1209600,2592000,7862400,15724800,31536000].includes(state.repeat_period)) return { kind: 'atDate', known: true, sendDate: date, repeatPeriod: state.repeat_period };
  return unknown;
}
