/** 轻量 id 生成：不引第三方库，够用且可读 */
let seq = 0;

export function uid(prefix = 'id'): string {
  seq += 1;
  return `${prefix}_${Date.now().toString(36)}_${seq.toString(36)}`;
}

/** 文档内文本块 id：`doc_xxx#12`，与 DOM 上的 data-block-id 一一对应 */
export function blockId(docId: string, index: number): string {
  return `${docId}#${index}`;
}
