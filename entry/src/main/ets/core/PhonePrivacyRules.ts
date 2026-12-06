import { asObject } from './Models';
import type { TdObject } from './Models';
export interface PhonePrivacyRules { key: string; mode: string; canEdit: boolean; exceptions: string[]; prefix: TdObject[]; fingerprint: string; }
export function phonePrivacySetting(key: string): TdObject {
  if (key === 'number') return { '@type': 'userPrivacySettingShowPhoneNumber' };
  if (key === 'finding') return { '@type': 'userPrivacySettingAllowFindingByPhoneNumber' };
  throw new Error('隐私设置类型无效');
}
export function phonePrivacyKey(value: unknown): string {
  const type = asObject(value)['@type']; return type === 'userPrivacySettingShowPhoneNumber' ? 'number' : type === 'userPrivacySettingAllowFindingByPhoneNumber' ? 'finding' : '';
}
export function phonePrivacyModeLabel(mode: string): string { return mode === 'all' ? '所有人' : mode === 'contacts' ? '仅联系人' : mode === 'none' ? '没有人' : '自定义/只读'; }
export function validatePhonePrivacyMode(key: string, mode: string): void {
  phonePrivacySetting(key);
  if (!['all', 'contacts', 'none'].includes(mode) || key === 'finding' && mode === 'none') throw new Error('此项不支持所选隐私范围');
}
export function decodePhonePrivacyRules(key: string, value: TdObject): PhonePrivacyRules {
  phonePrivacySetting(key);
  if (value['@type'] !== 'userPrivacySettingRules' || !Array.isArray(value.rules) || value.rules.length > 100) throw new Error('隐私规则格式无效');
  const readonly: PhonePrivacyRules = { key, mode: 'custom', canEdit: false, exceptions: [], prefix: [], fingerprint: '' };
  if (Object.keys(value).some(name => !name.startsWith('@') && name !== 'rules')) return readonly;
  const exceptions: string[] = [], rules: TdObject[] = [], signatures: unknown[] = []; let users = 0, chats = 0;
  for (const raw of value.rules) {
    const rule = asObject(raw), type = rule['@type'];
    const field = ['userPrivacySettingRuleAllowUsers', 'userPrivacySettingRuleRestrictUsers'].includes(type) ? 'user_ids' :
      ['userPrivacySettingRuleAllowChatMembers', 'userPrivacySettingRuleRestrictChatMembers'].includes(type) ? 'chat_ids' : '';
    if (field) {
      const ids = rule[field];
      if (Object.keys(rule).some(name => !['@type', field].includes(name)) || !Array.isArray(ids) || ids.some(id => typeof id !== 'number' || !Number.isSafeInteger(id) || (field === 'user_ids' ? id <= 0 : !id))) return readonly;
      if (field === 'user_ids') users += ids.length; else chats += ids.length;
      if (users > 1000 || chats > 20) return readonly;
      rules.push(field === 'user_ids' ? { '@type': type, user_ids: [...ids] } : { '@type': type, chat_ids: [...ids] });
    } else {
      if (!['userPrivacySettingRuleAllowAll', 'userPrivacySettingRuleAllowContacts', 'userPrivacySettingRuleRestrictAll'].includes(type) || Object.keys(rule).some(name => name !== '@type')) return readonly;
      rules.push({ '@type': type });
    }
  }
  // TDLib removes a final RestrictAll on output: an unmatched rule is denied.
  if (rules[rules.length - 1]?.['@type'] === 'userPrivacySettingRuleRestrictAll') rules.pop();
  const last = rules[rules.length - 1]?.['@type']; let mode = 'none';
  if (last === 'userPrivacySettingRuleAllowAll' || last === 'userPrivacySettingRuleAllowContacts') { mode = last === 'userPrivacySettingRuleAllowAll' ? 'all' : 'contacts'; rules.pop(); }
  for (const rule of rules) {
    const type = rule['@type'], field = Array.isArray(rule.user_ids) ? 'user_ids' : 'chat_ids', ids = rule[field];
    if (!Array.isArray(ids)) return readonly;
    const unique = Array.from(new Set(ids as number[])).sort((a, b) => a === b ? 0 : a < b ? -1 : 1);
    signatures.push([type, unique]);
    exceptions.push(`${type.includes('Allow') ? '允许' : '限制'} ${unique.length} 个指定${field === 'user_ids' ? '用户' : '群的成员'}`);
  }
  const canEdit = key === 'number' || mode !== 'none' && !rules.length;
  return { key, mode, canEdit, exceptions, prefix: rules, fingerprint: JSON.stringify([key, mode, signatures]) };
}
export function replacePhonePrivacyMode(current: PhonePrivacyRules, mode: string): TdObject {
  validatePhonePrivacyMode(current.key, mode);
  if (!current.canEdit) throw new Error('当前规则不能由本版安全编辑');
  const rules = JSON.parse(JSON.stringify(current.prefix)) as TdObject[];
  if (mode === 'all') rules.push({ '@type': 'userPrivacySettingRuleAllowAll' });
  if (mode === 'contacts') rules.push({ '@type': 'userPrivacySettingRuleAllowContacts' });
  return { '@type': 'userPrivacySettingRules', rules };
}
