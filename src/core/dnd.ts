/**
 * 拖放协议（M6 细节：把标注拖进提问框）
 * ------------------------------------------------------------
 * HTML5 拖放只允许在 dataTransfer 里放字符串，
 * 所以我们约定一个专属 MIME 类型，内容是标注 id 的 JSON 数组。
 *
 * 为什么用自定义 MIME 而不是 text/plain？
 * 因为浏览器自己也往 dataTransfer 里塞 text/plain（用户拖选中的文字也会有），
 * 用专属类型可以精确区分"这是我们的标注"还是"这是用户拖的一段普通文字"。
 */
export const ANNOTATION_MIME = 'application/x-ara-annotation';

/** 一次可以拖多条（比如拖一个重叠区，或列表里多选后拖） */
export function encodeAnnotationIds(ids: string[]): string {
  return JSON.stringify(ids);
}

/**
 * 解析拖过来的数据
 * ------------------------------------------------------------
 * 拖放的数据来源不可信（可能是别的网页拖来的），所以：
 * 解析失败、不是数组、元素不是字符串，一律退化成空数组 —— 绝不抛异常。
 */
export function decodeAnnotationIds(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((x): x is string => typeof x === 'string');
  } catch {
    return [];
  }
}
