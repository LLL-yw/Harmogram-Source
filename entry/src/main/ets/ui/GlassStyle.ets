import { uiMaterial } from '@kit.ArkUI';
import { deviceInfo } from '@kit.BasicServicesKit';

// Construct API 26 materials lazily. Older systems keep the same layout with a frosted fallback.
export class GlassStyle implements AttributeModifier<CommonAttribute> {
  private dark: boolean;
  private interactive: boolean;
  private radius: number;
  private material: uiMaterial.Material | undefined = undefined;
  private static checked: boolean = false;
  private static supported: boolean = false;

  constructor(dark: boolean = false, interactive: boolean = false, radius: number = 26) {
    this.dark = dark; this.interactive = interactive; this.radius = radius;
  }

  static nativeSupported(): boolean {
    if (!GlassStyle.checked) {
      GlassStyle.checked = true;
      try {
        GlassStyle.supported = typeof deviceInfo.apiAvailable === 'function' && deviceInfo.apiAvailable('26.0.0') &&
          typeof uiMaterial?.isImmersiveMaterialSupported === 'function' &&
          uiMaterial.isImmersiveMaterialSupported();
      } catch (_) { GlassStyle.supported = false; }
      console.info(`[HarmogramGlass] nativeMaterial=${GlassStyle.supported}`);
      if (GlassStyle.supported) {
        try { console.info(`[HarmogramGlass] state=${uiMaterial.getMaterialInfo().state}, level=${uiMaterial.getGlobalMaterialLevel()}`); } catch (_) {}
      }
    }
    return GlassStyle.supported;
  }

  applyNormalAttribute(instance: CommonAttribute): void {
    instance.borderRadius(this.radius);
    // A readable base surface also covers devices whose material is disabled by system policy.
    // Supported native materials replace these paint attributes with their system-defined values.
    instance.backgroundColor(this.dark ? '#C91A273C' : '#BFFFFFFF');
    instance.border({ width: 1, color: this.dark ? '#32FFFFFF' : '#E6FFFFFF' });
    instance.shadow({ radius: 18, color: this.dark ? '#28000000' : '#12264C78', offsetY: 6 });
    if (typeof deviceInfo.apiAvailable === 'function' && deviceInfo.apiAvailable('26.0.0') &&
      GlassStyle.nativeSupported() && typeof instance.systemMaterial === 'function') {
      try {
        if (!this.material) this.material = new uiMaterial.ImmersiveMaterial({
          style: uiMaterial.ImmersiveStyle.THIN,
          materialColor: this.dark ? '#B31B293F' : '#80FFFFFF',
          colorInvert: false, applyShadow: true, interactive: this.interactive,
          lightEffect: this.interactive ? { color: '#80C7E8FF' } : undefined
        });
        instance.systemMaterial(this.material);
        return;
      } catch (_) { /* Retain readable controls if the device cannot instantiate the material. */ }
    }
    instance.backgroundBlurStyle(BlurStyle.COMPONENT_REGULAR, {
      colorMode: this.dark ? ThemeColorMode.DARK : ThemeColorMode.LIGHT
    });
  }
}
