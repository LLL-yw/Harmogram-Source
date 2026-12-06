/** Start one TDLib client. Throws if its shared library cannot be loaded. */
export const start: (onEvent: (event: string) => void) => void;
/** Send a JSON request after start. Throws when stopped or stopping. */
export const send: (request: string) => void;
/** Close TDLib asynchronously; resolves after native cleanup and event delivery. */
export const stop: () => Promise<void>;
/** Probe the required TDLib symbols without creating a client. */
export const isAvailable: () => boolean;
