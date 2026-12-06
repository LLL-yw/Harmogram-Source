@Component
export struct VoiceWaveform {
  @Prop samples: number[] = [];
  @Prop progress: number = 0;
  build() {
    if (this.samples.length) {
      Row({ space: 3 }) {
        ForEach(this.samples, (sample: number, index: number) => {
          Column().layoutWeight(1).height(5 + sample * 1.1).borderRadius(3).backgroundColor(index / this.samples.length < this.progress ? '#517FE5' : '#7F9FBCD9')
        }, (_sample: number, index: number) => `${index}`)
      }.id('voice-waveform').width('100%').height(48).alignItems(VerticalAlign.Center).accessibilityText('语音波形')
    } else {
      Text('暂无波形').id('voice-waveform-empty').fontSize(12).fontColor('#718298').height(48).width('100%').textAlign(TextAlign.Center)
    }
  }
}
