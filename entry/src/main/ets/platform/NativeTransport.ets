import bridge from 'libharmogram.so';
import { JsonTransport } from '../core/TdClient';

export class NativeTransport implements JsonTransport {
  static isAvailable(): boolean { return bridge.isAvailable(); }
  start(onEvent: (event: string) => void): void { bridge.start(onEvent); }
  send(request: string): void { bridge.send(request); }
  stop(): Promise<void> { return bridge.stop(); }
}
