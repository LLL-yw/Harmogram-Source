import { window } from '@kit.ArkUI';
import { PrivacyWindowAdapter } from '../core/ContentWindowPolicy';

export class PrivacyWindow implements PrivacyWindowAdapter {
  private target: window.Window;
  constructor(target: window.Window) { this.target = target; }
  async setPrivacy(enabled: boolean): Promise<void> {
    await this.target.setWindowPrivacyMode(enabled);
    if (this.target.getWindowProperties().isPrivacyMode !== enabled) throw new Error('窗口保护状态未确认');
  }
}
