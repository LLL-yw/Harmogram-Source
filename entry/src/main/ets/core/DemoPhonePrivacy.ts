import { asObject } from './Models';
import type { TdObject } from './Models';
export class DemoPhonePrivacy {
  private rules = new Map<string, TdObject>();
  reset(): void {
    this.rules.clear();
    this.rules.set('userPrivacySettingShowPhoneNumber', { '@type': 'userPrivacySettingRules', rules: [
      { '@type': 'userPrivacySettingRuleAllowUsers', user_ids: [1001] }, { '@type': 'userPrivacySettingRuleAllowContacts' }] });
    this.rules.set('userPrivacySettingAllowFindingByPhoneNumber', { '@type': 'userPrivacySettingRules', rules: [{ '@type': 'userPrivacySettingRuleAllowAll' }] });
  }
  handle(request: TdObject, emit: (update: TdObject) => void): TdObject | undefined {
    if (!['getUserPrivacySettingRules', 'setUserPrivacySettingRules'].includes(request['@type'])) return undefined;
    const type = asObject(request.setting)['@type']; if (!this.rules.has(type)) return { '@type': 'error', code: 400, message: 'Unknown synthetic setting' };
    if (request['@type'] === 'setUserPrivacySettingRules') {
      const rules = asObject(request.rules); if (rules['@type'] !== 'userPrivacySettingRules' || !Array.isArray(rules.rules)) return { '@type': 'error', code: 400, message: 'Invalid synthetic rules' };
      const normalized = JSON.parse(JSON.stringify(rules)) as TdObject, vector = normalized.rules as TdObject[];
      if (vector[vector.length - 1]?.['@type'] === 'userPrivacySettingRuleRestrictAll') vector.pop();
      this.rules.set(type, normalized); emit({ '@type': 'updateUserPrivacySettingRules', setting: request.setting, rules: normalized }); return { '@type': 'ok' };
    }
    return JSON.parse(JSON.stringify(this.rules.get(type))) as TdObject;
  }
}
