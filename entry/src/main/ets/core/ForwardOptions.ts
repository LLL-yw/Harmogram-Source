export interface ForwardOptions { hideAuthor?: boolean; removeCaption?: boolean; }
export interface ForwardFlags { sendCopy: boolean; removeCaption: boolean; }
// Capture primitives before asynchronous permission reads. Media-caption removal
// is only meaningful for content copies in the pinned TDLib API.
export function forwardFlags(options?: ForwardOptions): ForwardFlags {
  if (options !== undefined && (options === null || typeof options !== 'object' || Array.isArray(options))) throw new Error('转发选项不可用');
  if (options?.hideAuthor !== undefined && typeof options.hideAuthor !== 'boolean' || options?.removeCaption !== undefined && typeof options.removeCaption !== 'boolean') throw new Error('转发选项不可用');
  const sendCopy = options?.hideAuthor === true, removeCaption = options?.removeCaption === true;
  if (removeCaption && !sendCopy) throw new Error('移除媒体说明需要先隐藏作者');
  return { sendCopy, removeCaption };
}
