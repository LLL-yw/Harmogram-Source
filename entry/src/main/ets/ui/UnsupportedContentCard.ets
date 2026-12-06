import { UnsupportedContent } from '../core/UnsupportedContent';

@Component
export struct UnsupportedContentCard {
  @Prop info: UnsupportedContent;
  build() {
    Column({ space: 5 }) {
      Text(this.info.title).fontSize(14).fontWeight(FontWeight.Medium).fontColor('#41638C').width('100%')
      Text(this.info.description).fontSize(12).fontColor('#62758E').width('100%')
      Text(this.info.hint).fontSize(11).fontColor(this.info.restricted ? '#A16E31' : '#718298').width('100%')
    }.padding(10).width('100%').borderRadius(14).backgroundColor('#66EAF1FC')
  }
}
