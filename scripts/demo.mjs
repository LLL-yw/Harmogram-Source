import { TdClient } from '../entry/src/main/ets/core/TdClient.ts';
import { DemoTransport } from '../entry/src/main/ets/core/DemoTransport.ts';
import { TelegramService } from '../entry/src/main/ets/core/TelegramService.ts';

const service = new TelegramService(new TdClient(new DemoTransport()), {
  apiId: 1, apiHash: '0'.repeat(32), databaseDirectory: '', filesDirectory: '',
  databaseEncryptionKey: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='
});

try {
  await service.start();
  await service.loadChats();
  const chats = service.store.listChats();
  console.log('Harmogram 离线核心演示（不会连接 Telegram）');
  console.table(chats.map(({ id, title, unreadCount }) => ({ id, title, unreadCount })));
  await service.openChat(chats[0].id);
  await service.sendText('你好，Harmogram！这是一条离线演示消息。');
  console.table(service.store.listMessages(chats[0].id).map(({ id, text, state }) => ({ id, text, state })));
} finally {
  await service.stop();
}
