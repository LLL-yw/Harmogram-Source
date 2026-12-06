/** Probe exactly one H.264 video track asynchronously; duplicates and owns its FD until completion. */
export const probeH264: (fd: number, size: number) => Promise<boolean>;
