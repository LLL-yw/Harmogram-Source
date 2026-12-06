import { common } from '@kit.AbilityKit';
import { scanBarcode, scanCore, detectBarcode, generateBarcode } from '@kit.ScanKit';
import { BusinessError } from '@kit.BasicServicesKit';
import { photoAccessHelper } from '@kit.MediaLibraryKit';
import { fileIo as fs } from '@kit.CoreFileKit';
import { image } from '@kit.ImageKit';
import { QrImageSource } from '../core/AlbumQrReader';

export class TelegramAlbumSource implements QrImageSource {
  async pick(): Promise<string> {
    const options = new photoAccessHelper.PhotoSelectOptions();
    options.maxSelectNumber = 1; options.MIMEType = photoAccessHelper.PhotoViewMIMETypes.IMAGE_TYPE;
    const result = await new photoAccessHelper.PhotoViewPicker().select(options);
    return result.photoUris[0] || '';
  }
  async decode(uri: string): Promise<string[]> {
    const values = await detectBarcode.decode({ uri }, { scanTypes: [scanCore.ScanType.QR_CODE], enableMultiMode: true });
    return values.map(value => value.originalValue);
  }
}

export class TelegramScanner {
  // Prepare bytes before the SaveButton gesture, keeping its temporary authorization for gallery I/O.
  static async qrPng(value: string, renderedCode: () => Promise<image.PixelMap>): Promise<ArrayBuffer> {
    let pixel: image.PixelMap | undefined = undefined;
    let packer: image.ImagePacker | undefined = undefined;
    let stage: string = '生成';
    try {
      try { pixel = await generateBarcode.createBarcode(value, { scanType: scanCore.ScanType.QR_CODE, width: 640, height: 640 }); }
      catch (error) {
        // The current x86_64 image returns 804. Capture only our already rendered QR component.
        if ((error as BusinessError).code !== 804) throw error as Error;
        pixel = await renderedCode();
      }
      stage = '编码'; packer = image.createImagePacker();
      return await packer.packing(pixel, { format: 'image/png', quality: 100 });
    } catch (error) {
      const code = (error as BusinessError).code;
      throw new Error(`二维码${stage}失败（平台码 ${Number.isSafeInteger(code) ? code : 0}）`);
    } finally { await packer?.release().catch(() => {}); await pixel?.release().catch(() => {}); }
  }
  // Called only after a native SaveButton grants temporary write authorization.
  static async saveQr(context: common.Context, bytes: ArrayBuffer): Promise<void> {
    const helper = photoAccessHelper.getPhotoAccessHelper(context);
    let file: fs.File | undefined = undefined;
    try {
      const uri = await helper.createAsset(photoAccessHelper.PhotoType.IMAGE, 'png', { title: `Harmogram-QR-${Date.now()}` });
      file = await fs.open(uri, fs.OpenMode.READ_WRITE);
      if (await fs.write(file.fd, bytes) !== bytes.byteLength) throw new Error('二维码保存不完整');
    } finally { if (file) fs.closeSync(file); await helper.release(); }
  }
  static async saveDemoQr(context: common.UIAbilityContext, name: string): Promise<void> {
    if (!['alice', 'group', 'multiple', 'invalid', 'empty'].includes(name)) throw new Error('演示图片不存在');
    const bytes = await context.resourceManager.getRawFileContent(`qr-demo/${name}.png`);
    const helper = photoAccessHelper.getPhotoAccessHelper(context);
    let file: fs.File | undefined = undefined;
    try {
      const uri = await helper.createAsset(photoAccessHelper.PhotoType.IMAGE, 'png', { title: `Harmogram-demo-${name}-${Date.now()}` });
      file = await fs.open(uri, fs.OpenMode.READ_WRITE);
      const written = await fs.write(file.fd, bytes.buffer);
      if (written !== bytes.byteLength) throw new Error('图片保存不完整');
    } finally { if (file) fs.closeSync(file); await helper.release(); }
  }
  static async scan(context: common.Context): Promise<string> {
    // The system scanning UI owns its camera permission and includes an album picker.
    // Never request access to the user's address book for Telegram contacts.
    try {
      const result = await scanBarcode.startScanForResult(context, {
        scanTypes: [scanCore.ScanType.QR_CODE], enableMultiMode: false, enableAlbum: true
      });
      return result.originalValue;
    } catch (error) {
      if ((error as BusinessError).code === 1000500002) return '';
      throw new Error('无法打开系统扫码，请尝试粘贴 Telegram 链接，或在真机上重试。');
    }
  }
}
