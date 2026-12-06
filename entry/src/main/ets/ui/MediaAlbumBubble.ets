import { MessageRow, albumTileRows } from '../core/MessageAlbumRows';
import { MessageSummary, MediaSummary } from '../core/Models';
import { MediaCard } from './MediaCard';
import { MessageText } from './MessageText';

@Component
export struct MediaAlbumBubble {
  @Prop row: MessageRow;
  @Prop maxWidth: number = 290;
  @Prop demo: boolean = false;
  @Prop selecting: boolean = false;
  @Prop selectedIds: number[] = [];
  @Prop focusedId: number = 0;
  onOpen: (media: MediaSummary) => void = () => {};
  onActions: (message: MessageSummary) => void = () => {};
  onSelect: (message: MessageSummary) => void = () => {};
  onVisible: (message: MessageSummary) => void = () => {};
  private time(value: number): string { const date = new Date(value * 1000); return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`; }
  @Builder private caption(message: MessageSummary) {
    MessageText({ text: message.text, entities: message.textEntities || [], textId: `message-text-${message.chatId}-${message.id}`, maxWidth: Math.max(1, (this.maxWidth - 40) / 2) })
  }
  build() {
    Row() {
      if (this.row.outgoing) { Blank().layoutWeight(1) }
      Column({ space: 8 }) {
        Row() {
          Text(this.row.outgoing ? `相册 · ${this.row.albumMembers.length} 项` : `${this.row.senderName || '相册'} · ${this.row.albumMembers.length} 项`)
            .fontSize(12).fontColor('#3F72AA').maxLines(1).layoutWeight(1)
        }.width('100%')
        ForEach(albumTileRows(this.row), (tiles: MessageSummary[]) => {
          Row({ space: 8 }) {
            ForEach(tiles, (message: MessageSummary) => {
              Column({ space: 5 }) {
                Row() {
                  if (this.selecting) { Button(this.selectedIds.includes(message.id) ? '✓' : '○').width(28).height(28).fontSize(17).padding(0)
                    .id(`message-select-${message.chatId}-${message.id}`).backgroundColor(Color.Transparent).enabled(message.state === 'sent').onClick(() => this.onSelect(message)) }
                  Text(this.time(message.date)).fontSize(10).fontColor('#8594A6').layoutWeight(1)
                  Button('⋯').width(28).height(26).padding(0).fontSize(17).backgroundColor(Color.Transparent).fontColor('#718298')
                    .id(`message-actions-${message.id}`).accessibilityText('相册成员操作').onClick(() => this.onActions(message))
                }.width('100%')
                if (message.media?.caption && message.media.captionAbove) { this.caption(message) }
                if (message.media) { MediaCard({ media: message.media, demo: this.demo, outgoing: message.outgoing, compact: true, onOpen: this.onOpen }).enabled(!this.selecting) }
                if (message.media?.caption && !message.media.captionAbove) { this.caption(message) }
                if (message.outgoing) { Text(message.receipt || '✓ 已发送').id(`message-receipt-${message.chatId}-${message.id}`)
                  .fontSize(10).fontColor(message.state === 'failed' ? '#B44739' : '#187CFF') }
                if (message.sendError) { Text(message.sendError).fontSize(10).fontColor('#B44739').maxLines(2) }
              }.width(Math.max(1, (this.maxWidth - 40) / 2)).padding(3).borderRadius(14)
                .border({ width: this.focusedId === message.id || this.selectedIds.includes(message.id) ? 2 : 0,
                  color: this.focusedId === message.id || this.selectedIds.includes(message.id) ? '#4B7EE4' : Color.Transparent })
                .id(`message-bubble-${message.chatId}-${message.id}`)
                .gesture(LongPressGesture().onAction(() => this.onActions(message)))
                .onVisibleAreaChange([0, 0.5], (visible: boolean, ratio: number) => { if (visible && ratio >= 0.5) this.onVisible(message); })
            }, (message: MessageSummary) => `${message.chatId}:${message.id}`)
          }.width('100%').alignItems(VerticalAlign.Top)
        }, (tiles: MessageSummary[]) => `${tiles[0].chatId}:${tiles[0].id}`)
      }.padding(12).width(this.maxWidth).borderRadius(23).backgroundColor(this.row.outgoing ? '#D9DEEBFF' : '#EFFFFFFF')
        .border({ width: 1, color: this.row.outgoing ? '#A8EAF3FF' : '#DBFFFFFF' })
      if (!this.row.outgoing) { Blank().layoutWeight(1) }
    }.width('100%').padding({ left: 16, right: 16, top: 4, bottom: 4 })
  }
}
