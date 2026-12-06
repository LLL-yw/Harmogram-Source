import type { DemoMediaFixture } from './DemoMediaCatalog';
// A separate file identity backed by an original bundled sample, never a real view-once message.
export const DEMO_EPHEMERAL_PHOTO: DemoMediaFixture = { id: 9101, rawfile: 'media-demo/photo.jpg', kind: 'photo', width: 640, height: 400,
  duration: 0, fileName: 'once-photo-9101.jpg', size: 52098, chatId: 4 };
export const DEMO_EPHEMERAL_PLAYABLES: DemoMediaFixture[] = [
  { id: 9102, rawfile: 'media-demo/video.mp4', kind: 'video', mimeType: 'video/mp4', width: 480, height: 270, duration: 8, fileName: 'once-video-9102.mp4', size: 485650, chatId: 4 },
  { id: 9103, rawfile: 'media-demo/music-104.m4a', kind: 'voice', mimeType: 'audio/mp4', width: 0, height: 0, duration: 45, fileName: 'once-voice-9103.m4a', size: 246253, chatId: 4 },
  { id: 9104, rawfile: 'media-demo/once-video-note.mp4', kind: 'videoNote', mimeType: 'video/mp4', width: 270, height: 270, duration: 8, fileName: 'once-video-note-9104.mp4', size: 283209, chatId: 4 }
];
