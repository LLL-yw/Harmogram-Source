export interface DemoFileInfo { size: number; fileName: string; }
export interface DemoCachedFile { id: number; path: string; bytes: number; }
export interface DemoFileSource {
  describe?(path: string): Promise<DemoFileInfo>;
  cached?(): Promise<DemoCachedFile[]>;
  remove?(id: number): Promise<boolean>;
  download(fileId: number, progress: (downloaded: number, total: number) => void,
    canceled: () => boolean): Promise<string>;
}
