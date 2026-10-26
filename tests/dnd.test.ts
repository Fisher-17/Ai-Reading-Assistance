/**
 * 拖放协议自测（把标注拖进提问框）
 * ------------------------------------------------------------
 * 拖放数据来自"别人的页面"也可能被调用，所以解析必须**任何输入都不崩**。
 */
import { decodeAnnotationIds, encodeAnnotationIds } from '../src/core/dnd';

let pass = 0;
let fail = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a === b) {
    pass += 1;
    console.log(`  PASS  ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${name}\n        实际 ${a}\n        期望 ${b}`);
  }
}

console.log('1) 编解码往返');
check('单条', decodeAnnotationIds(encodeAnnotationIds(['a1'])), ['a1']);
check('多条（一次拖多张标注）', decodeAnnotationIds(encodeAnnotationIds(['a1', 'a2', 'a3'])), [
  'a1',
  'a2',
  'a3',
]);
check('空数组（拖了但没选中）', decodeAnnotationIds(encodeAnnotationIds([])), []);

console.log('2) 脏输入必须退化成空数组，不能抛异常');
check('null', decodeAnnotationIds(null), []);
check('空字符串', decodeAnnotationIds(''), []);
check('不是 JSON', decodeAnnotationIds('我是一段普通文字'), []);
check('是 JSON 但不是数组', decodeAnnotationIds('{"id":"a1"}'), []);
check('数组里有非字符串（只保留字符串）', decodeAnnotationIds('["a1",1,null]'), ['a1']);

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
