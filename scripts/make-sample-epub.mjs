/**
 * 一次性脚本：生成一个可验收的中文示例 EPUB
 * 用法：node scripts/make-sample-epub.mjs
 */
import JSZip from 'jszip';
import { writeFileSync, mkdirSync } from 'node:fs';

const chapter = (title, paragraphs) => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml">
<head><title>${title}</title><style>body{line-height:1.8}</style></head>
<body>
  <h1>${title}</h1>
${paragraphs.map((p) => `  <p>${p}</p>`).join('\n')}
</body>
</html>`;

const ch1 = chapter('第一章 阅读为何要慢', [
  '真正的阅读不是把字看完，而是在句与句之间停下来，问一句<strong>“作者为什么这样说”</strong>。',
  '慢读的价值在于<em>建立联系</em>：把一个观点和自己已知的东西接上，它才会留下。&mdash;否则读完即忘。',
  '一个可操作的办法：每读完一段，用一句话概括它，再写下你的疑问。',
]);

const ch2 = chapter('第二章 标注不是划线', [
  '划线只标记“这里重要”，标注要回答“为什么重要”。',
  '所以好的标注应当带批注：它可以是一个反问、一个反驳，或一个例子。',
  '当批注积累到几十条，你会看见自己的思维轨迹&hellip;这比任何读书笔记模板都真实。',
]);

const ch3 = chapter('第三章 让 AI 站到你的旁边', [
  '把标注连同原文一起交给 AI，得到的回答才有针对性；只丢一句“这本书讲什么”，只能换回泛泛而谈。',
  '更好的用法是让它<b>质疑你</b>：请指出我这处理解可能错在哪里。',
  '阅读辅助工具的目标不是替你读，而是让<strong>你读得更深</strong>。',
]);

const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:ara-sample-0001</dc:identifier>
    <dc:title>深度阅读示例书</dc:title>
    <dc:language>zh-CN</dc:language>
    <dc:creator>AI Reading Assistant</dc:creator>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
    <item id="c3" href="ch3.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="c1"/>
    <itemref idref="c2"/>
    <itemref idref="c3"/>
  </spine>
</package>`;

const nav = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>目录</title></head>
<body><nav epub:type="toc"><ol>
  <li><a href="ch1.xhtml">第一章 阅读为何要慢</a></li>
  <li><a href="ch2.xhtml">第二章 标注不是划线</a></li>
  <li><a href="ch3.xhtml">第三章 让 AI 站到你的旁边</a></li>
</ol></nav></body>
</html>`;

const container = `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;

const zip = new JSZip();
// 规范要求：mimetype 必须是第一个条目且不压缩
zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
zip.file('META-INF/container.xml', container);
zip.file('OEBPS/content.opf', opf);
zip.file('OEBPS/nav.xhtml', nav);
zip.file('OEBPS/ch1.xhtml', ch1);
zip.file('OEBPS/ch2.xhtml', ch2);
zip.file('OEBPS/ch3.xhtml', ch3);

const buf = await zip.generateAsync({
  type: 'nodebuffer',
  compression: 'DEFLATE',
  mimeType: 'application/epub+zip',
});

mkdirSync('samples', { recursive: true });
writeFileSync('samples/示例电子书.epub', buf);
console.log(`已生成 samples/示例电子书.epub（${(buf.length / 1024).toFixed(1)} KB）`);
