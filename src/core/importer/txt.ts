import { splitIntoBlocks } from './split';

/** TXT：直接分段 */
export function txtToBlocks(raw: string, maxLen = 500): string[] {
  return splitIntoBlocks(raw, { maxLen });
}
