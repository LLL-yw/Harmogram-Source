import { MessageWebPreview } from '../core/MessageWebPreview';

@Component
export struct WebPreviewCard {
  @Prop preview: MessageWebPreview;
  @Prop sourceKey: string = '';
  @Prop maxWidth: number = 260;
  onOpen: () => void = () => {};
  build() {
    Column({ space: 6 }) {
      Text('网页预览').fontSize(10).fontColor('#718298')
      if (this.preview.siteName) { Text(this.preview.siteName).id(`web-preview-site-${this.sourceKey}`).fontSize(11).fontColor('#3F72AA').maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }) }
      Text(this.preview.title || this.preview.host).id(`web-preview-title-${this.sourceKey}`).fontSize(15).fontWeight(FontWeight.Medium).fontColor('#233650').maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis })
      if (this.preview.description) { Text(this.preview.description).id(`web-preview-description-${this.sourceKey}`).fontSize(12).fontColor('#62758E').maxLines(3).textOverflow({ overflow: TextOverflow.Ellipsis }) }
      if (this.preview.author) { Text(this.preview.author).id(`web-preview-author-${this.sourceKey}`).fontSize(11).fontColor('#718298').maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }) }
      Text(this.preview.host).id(`web-preview-host-${this.sourceKey}`).fontSize(12).fontColor('#187CFF').maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis })
    }.id(`message-web-preview-${this.sourceKey}`).width(this.maxWidth).alignItems(HorizontalAlign.Start)
      .padding(12).border({ width: 1, color: '#B7CDE5' }).borderRadius(12).backgroundColor('#80FFFFFF')
      .accessibilityText(`网页预览，实际域名 ${this.preview.host}，点击确认打开`).onClick(() => this.onOpen())
  }
}
