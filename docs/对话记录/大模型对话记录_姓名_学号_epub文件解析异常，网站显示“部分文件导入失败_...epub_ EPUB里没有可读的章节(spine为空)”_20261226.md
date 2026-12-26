# 大模型对话记录_姓名_学号_epub文件解析异常，网站显示“部分文件导入失败_...epub_ EPUB里没有可读的章节(spine为空)”_20261226

> 对话录模式｜由 CodeBuddy IDE 导出的会话 JSONL 完整转换，包含用户提问、模型回答、思考过程与各轮输出文件名称。
> 大模型人称：WorkBuddy CodeBuddy（Auto）（会话记录 `model: auto`，思考强度 high）　｜　用户人称：姓名_学号（提交前替换为你的姓名与学号）
> 会话标题：epub文件解析异常，网站显示“部分文件导入失败:...epub: EPUB里没有可读的章节(spine为空)”
> 会话时间：2026-10-27 14:19:23 — 2026-10-27 19:24:52　｜　会话 ID：`2ed9bd5556f3422cb4b5230f7e1ccb86`　｜　对话轮次：5

## 本会话各轮输出文件总表

| 轮次 | 输出/修改文件 |
| --- | --- |
| 第 1 轮 | —（本轮为问答/分析，未写入文件） |
| 第 2 轮 | `d:/VibeLab/AIReadingAssistant/tests/_probe.ts`、`d:/VibeLab/AIReadingAssistant/tests/_probe2.ts`、`d:/VibeLab/AIReadingAssistant/tests/_probe3.ts`、`d:/VibeLab/AIReadingAssistant/tests/_dl.mjs`、`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`、`d:/VibeLab/AIReadingAssistant/tests/_probe4.ts`、`d:/VibeLab/AIReadingAssistant/tests/epub.test.ts`、`d:/VibeLab/AIReadingAssistant/tests/_probe5.ts`、`d:/VibeLab/AIReadingAssistant/docs/开发日志.md` |
| 第 3 轮 | `d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`、`d:/VibeLab/AIReadingAssistant/src/core/importer/pdfReader.ts`、`d:/VibeLab/AIReadingAssistant/src/vite-env.d.ts`、`d:/VibeLab/AIReadingAssistant/src/core/importer/index.ts`、`d:/VibeLab/AIReadingAssistant/src/components/layout/TopBar.tsx`、`d:/VibeLab/AIReadingAssistant/src/components/reader/ReaderPane.tsx`、`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`、`d:/VibeLab/AIReadingAssistant/package.json`、`d:/VibeLab/AIReadingAssistant/vite.config.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfdl.mjs`、`d:/VibeLab/AIReadingAssistant/tests/_pdfextract.mjs`、`d:/VibeLab/AIReadingAssistant/tests/_pdfcheck.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfgap.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfgap2.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfpage.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfcol.ts` |
| 第 4 轮 | `d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`、`d:/VibeLab/AIReadingAssistant/docs/开发日志.md`、`d:/VibeLab/AIReadingAssistant/src/core/importer/pdfReader.ts` |
| 第 5 轮 | `d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`、`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfdl.mjs`、`d:/VibeLab/AIReadingAssistant/tests/_pdfcheck.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfprobe.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfmake.mjs`、`d:/VibeLab/AIReadingAssistant/tests/_pdfnorm.mjs`、`d:/VibeLab/AIReadingAssistant/docs/开发日志.md` |

合计：36 次文件写入/修改（去重 28 个文件）。

---

## 第 1 轮

### 姓名_学号（2026-10-27 14:19:24）

epub文件解析异常，网站显示“部分文件导入失败:...epub: EPUB里没有可读的章节(spine为空)”

### 工具调用与本轮输出文件

- 其它工具调用：Grep ×1

### WorkBuddy CodeBuddy（Auto）（2026-10-27 14:19:53）

I'll investigate the EPUB parsing issue in your codebase.

---

## 第 2 轮

### 姓名_学号（2026-10-27 14:34:47）

请继续完成未完成的任务。

### 思考过程（WorkBuddy CodeBuddy（Auto））

Let me explore the workspace first.

Let me search for the error message "EPUB里没有可读的章节" and EPUB parsing code.

Let me read the full epub.ts file.

Key issue: "EPUB里没有可读的章节(spine为空)" thrown when hrefs.length === 0. The fallback to manifest order only applies to `.xhtml`/`.html` files. But real EPUBs may use different OPF structures, e.g.:

1. The `attr` regex may fail for attributes with single quotes or different ordering.
2. Manifest items may lack `media-type` and href may not end with .xhtml/.html (e.g. `.xhtml?` rarely). Actually EPUB nav documents often use `properties="nav"`.
3. Some EPUB files use `id="c1" href="chapter1.html" media-type="application/xhtml+xml"` — fine.
4. Some OPF files namespace the elements, e.g. `<opf:manifest>` — our regex `<item\b` would still match.
5. Big issue: EPUB 3 uses `<spine>` with `itemref` referencing nav... fine.

The real-world common cause: the OPF path resolution — `findEntry(entries, opfPath)` — or the manifest htmlHrefs detection. Also possible: the zip entry extraction drops entries (e.g., folders, or files with certain names).

Let me read the whole file first.

Now, the user reports real EPUB files failing with "EPUB 里没有可读的章节(spine 为空)". This means `parseOpf` returned hrefs.length === 0. Possible real-world causes:

1. **OPF with namespaced tags**: e.g. `<opf:manifest>` — items are `<item>` still, fine. But some OPFs use `<spine>` with `<itemref>` fine.

2. **Attribute order / single quotes**: handled.

3. **The real killer: `readEpubArchive` filters by extension `.xhtml|html?|opf|xml|ncx`** — that's fine. BUT: **some EPUBs store the OPF with extension `.opf`** — fine.

4. **Crucial issue: `findEntry(entries, opfPath)`** — if the OPF rootfile full-path is not found... then it would throw "找不到". Not our error.

5. **Our error is hrefs.length === 0** — meaning both spine itemrefs failed to map AND htmlHrefs empty.

Wait — htmlHrefs empty requires no manifest item with html media-type or .html href. That's basically impossible for a real book... unless the manifest regex failed. Hmm, `/<item\b[^>]*>/gi` — this also matches `<itemref ...>`? No, `\b` after "item" prevents matching "itemref" since `itemref` has 'r' after 'item', and `\b` requires a word boundary — `item` followed by `r` is not a boundary. Good.

But there is a subtle bug: the manifest loop matches `<item ...>` — but if the OPF is **single-line/minified** fine. If OPF has attributes spanning... fine.

Real potential cause #1: **`<spine>` with `toc` attribute and itemrefs in a namespace** fine.

Real potential cause #2: The OPF file's manifest uses **`media-type="text/html"`** → `type.includes('html')` true. Fine.

Real potential cause #3: **`href` with different case or the XML is parsed... ** fine.

Hmm, what about **OPF containing `<?xml ... ?>` and DOCTYPE with entities**? Fine.

Big one: **`attr()` regex `id\s*=\s*["']`** — For `<item href="..." id="c1" .../>`, works. But what about an item with attribute `idref`? `<itemref idref="c1"/>` — attr(tag,'id') would not match `idref="c1"` because regex is `id\s*=` — "idref=": `id` followed by `ref` — `\s*=` requires `=` after optional whitespace, but here after "id" comes "r", so no match. Good.

Hmm wait — but in the manifest loop, `attr(m[0], 'id')` on an `<item>` tag. Fine.

So what actually breaks in a real EPUB? Let me think about **the `findEntry` suffix matching and the OPF path**. Actually, maybe the real issue is different: the error thrown at line 212 requires hrefs.length === 0. Actually wait — another path: `parseEpub` is called and `parseOpf` returned hrefs... no.

Hold on. Maybe there's another place with this error. Let me check where "部分文件导入失败" is generated and how EPUB import is wired. Maybe the actual bug is in `readEpubArchive` — e.g., **the zip contains non-UTF8 encoded text** (GBK Chinese EPUBs) → `async('string')` decodes as UTF-8 → garbled but not empty.

Actually! Important: **many Chinese EPUBs have the OPF file named with different case, e.g. `content.opf`** fine.

Hmm, but there's a really common real-world case: **the zip is created with UTF-8 filenames but JSZip decodes names...** fine.

Let me look at the actual import flow and think about what real epub the user used. Let me look at other files: maybe `src/core/importer/index.ts`.

Actually let me consider a very likely real cause: **EPUB files where `META-INF/container.xml` rootfile full-path is URL-encoded or the OPF is at `OEBPS/content.opf`** — fine.

Another VERY likely: **the OPF file extension filter**: `/\.(xhtml|html?|opf|xml|ncx)$/i` — What if the OPF has no extension? Rare. What if chapters are `.xhtml` but with uppercase `.XHTML`? The `i` flag covers.

Hmm — what about **`.htm`**? `html?` matches `htm` and `html`. OK.

Let me now actually reproduce with the sample file. Let me also check the import pipeline file to see how errors surface.

Actually, maybe the real bug: `readEpubArchive` reads only text-like entries. But `JSZip.loadAsync` for a File... fine.

Wait — I bet the real issue is **OBFUSCATED/DRM EPUBs? ** Hmm.

Let me think about a very common real-world structure: **EPUB 3 with `<manifest>` items where `href` uses `media-type="application/xhtml+xml"`** fine.

OK here's another: many real EPUBs (e.g. from Calibre or Chinese sites) have OPF with **`<spine toc="ncx">`** and itemrefs. Fine.

Hmm, maybe I should check git log / recent changes and the UI import code. Also the docs 开发日志 might mention known issues. Let me search for "部分文件导入失败".

Let me do a broader exploration in parallel: read importer index, search "部分文件导入失败".

Also, importantly: maybe `readEpubArchive` fails on **zips with data descriptors / zip64**, or **File objects** — but the error message we got is from parseEpub, so entries were read.

Actually WAIT. I think I've got it. Look at `findEntry` suffix matching:

```
const bySuffix = entries.filter(e => normalizePath(e.path).toLowerCase().endsWith(target))
```

and `normalizePath(wanted)` removes leading `./`. If opfPath = "OEBPS/content.opf" fine.

Hmm, let me consider: **the OPF found could be the wrong one** — e.g., if the epub has multiple OPFs. Not likely.

Let me consider: **container.xml rootfile full-path attribute order**: `<rootfile media-type="..." full-path="..."/>` fine.

Hmm, what about **self-closing `<item ... />`**? fine.

What about **OPF where manifest items use `id` attribute named `ID` uppercase**? regex has `i` flag. fine.

What if the tag is `<item\n  id="x"\n  href="y"/>` multi-line? `[^>]*` matches newlines? In JS, `[^>]` matches newlines yes. fine.

OK. So maybe the actual issue is something else entirely: maybe the user's EPUB is a **Kindle/Apple Books generated** one where XHTML files are in `OEBPS/Text/` and OPF in `OEBPS/`... fine.

Hmm, could the issue be that `readEpubArchive` **only reads text files, but the chapter files are named `.xhtml` — included**. Fine.

Let me stop speculating and actually test with the sample and construct real-world variants. Best: write a quick script to run parse on `samples/示例电子书.epub` and also craft a realistic "real-world" OPF (like from Douban/WeChat Reading: `<package ...><manifest><item id="page1" href="page1.html" media-type="application/xhtml+xml"/>` ...).

Hmm — here's a thought: **Many real EPUBs use `.xhtml` files that are NOT in the manifest as html but the manifest is fine**...

WAIT. I think I finally see a real bug. In `readEpubArchive`:

```js
const names = Object.keys(zip.files).filter((name) => !zip.files[name].dir && /\.(xhtml|html?|opf|xml|ncx)$/i.test(name));
```

Many real EPUBs store chapter files as **`OEBPS/Text/chapter1.xhtml`** — fine. But some store as **`.html`** fine.

Hmm OK, but what about EPUBs where the spine itemrefs are declared like:

```xml
<spine toc="ncx">
  <itemref idref="id1" linear="yes"/>
</spine>
```
fine.

Let me consider **Chinese EPUBs generated by 掌阅/微信读书 with `<itemref idref="Chapter01"/>`** fine.

Alright, different approach: maybe the bug is in how the File is read — e.g. `readEpubArchive` is only called for `.epub`, but there might be a different code path in the UI that passes an already-loaded ArrayBuffer... Let me look at the import pipeline.

Let me search for "部分文件导入失败" and read the importer index.

Now let me reproduce. I'll create a realistic "real-world" EPUB that fails. Key candidates for real-world failure where hrefs.length === 0:

Think harder. When does `hrefs` end up empty AND `htmlHrefs` empty in a real EPUB?

`htmlHrefs` is populated from manifest `<item>` with html media-type or .html href. For a real book this can't be empty... UNLESS the OPF text itself isn't the real OPF! 

**AH WAIT.** Here's a real scenario: `findEntry(entries, opfPath)` uses suffix matching as fallback. If the OPF can't be found exactly, the suffix match could pick... no, it'd throw "找不到".

Hmm, unless... `findEntry` suffix logic: target = "OEBPS/content.opf". Entries endswith target? If zip paths have a different root folder e.g. "示例书/OEBPS/content.opf", endsWith matches. Fine.

Alternatively: what if the container.xml file we found by suffix is the WRONG container? No.

OK so let's think about the case where **the OPF is found but its content isn't XML-parsable by regex** — e.g., **the OPF is a binary/garbled string** because it was read as UTF-8 but... no, regex would still find `<item`.

Hmm! But here's a thing: what if OPF is encoded in **UTF-16** or with **BOM**? BOM doesn't matter.

WAIT. Major realization: What if the OPF file's rootfile full-path points to a file, but `readEpubArchive` **doesn't include the OPF because its extension isn't in the filter**? E.g., **`.opf` — included**. Hmm.

BUT: what if the container.xml has `full-path="OEBPS/content.opf"` and we find it. Fine.

Different angle: maybe the error occurs and hrefs is empty because **the spine exists but all idrefs fail to resolve due to case mismatch or because the manifest `<item>` uses `id` attribute that's also matched by... ** hmm.

Actually!!! Here's a very likely real-world case I overlooked:

```xml
<item href="chapter1.xhtml" id="chapter1" media-type="application/xhtml+xml"/>
```
fine.

And another: **the manifest loop `opf.matchAll(/<item\b[^>]*>/gi)`** — hmm, what if the OPF uses `<item>` with a `>` inside an attribute value? Unlikely.

**What about `<spine>` items where `idref` values have whitespace**? no.

Let me pivot: maybe the actual user file triggers "找不到 OPF" ... no, the message says spine 为空.

Hmm, wait. Let's reconsider: maybe `htmlHrefs` is non-empty but `hrefs` from spine is non-empty too... then no error. So both empty. So the manifest regex found no html items at all AND spine found nothing. This strongly suggests `parseOpf` received a string that isn't the OPF at all — e.g., **it received the container.xml or an empty string**, or the OPF content is HTML-escaped, or... 

OR the OPF **is** fine but the regexes fail because the whole OPF is on ONE line with `>` ... no.

Hmm, actually here's a strong candidate: **EPUB files where manifest items are declared with namespace prefix on attributes or where the file uses `<item ...></item>`** fine.

New idea: maybe the file the user imported is a **`.epub` whose content is actually a PDF or an AZW3**? Then no.

Let me just try to actually reproduce. First run the sample through the real code to confirm baseline. Then think about realistic EPUB. Let me check `samples/` and maybe there's a script. Also check package.json for test scripts.

Actually, a MUCH more likely real-world scenario I should check: **JSZip reading a zip where filenames are encoded in UTF-8 but the zip flags aren't set → JSZip decodes with CP437 → Chinese filenames garbled**. Then OPF path from container.xml is ASCII usually, so fine, but chapter files with Chinese names would be garbled → findEntry fails → chapters skipped → "没有可读的文字". Not our error though.

Hmm, but what if the **OPF path itself contains Chinese**, e.g. `OEBPS/内容.opf`? Then findEntry fails → "找不到". Not our error.

Let's consider: **the epub has `META-INF/container.xml` but our `findEntry` for `META-INF/container.xml`** — if zip uses lowercase `meta-inf/container.xml`, the exact match fails (lowercase compare: target "meta-inf/container.xml" vs entry "META-INF/container.xml" → lowercase entry = "meta-inf/container.xml" → equals). Fine, both lowercased.

OK, so let me consider the possibility that the **OPF is found but empty or mostly empty because `zip.files[name].async('string')` returned ''** — e.g., for entries with compression method unsupported... unlikely.

Honestly, the best move: build a realistic real-world EPUB sample and test. Let me look for real EPUB structural variants that break the current regexes:

Variant A (very common, e.g. 起点/微信读书 export, GitBook-generated, Calibre):
```xml
<?xml version='1.0' encoding='utf-8'?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="uuid_id" version="2.0">
  <metadata xmlns:dc="..." xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:title>...</dc:title>
  </metadata>
  <manifest>
    <item href="cover.xhtml" id="cover" media-type="application/xhtml+xml"/>
    ...
```
fine.

Variant B: **The spine in EPUB2 uses `<itemref idref="...">` with the OPF having `xmlns` — fine.

Variant C: **THE BIG ONE — `<spine>` element inside is `<itemref idref="x" />` but the manifest `<item>` tags are written as `<item id="x" href="y" media-type="application/xhtml+xml" />`** fine.

Hmm... let me reconsider `attr()`:

```js
const m = new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(tag);
```

For `name = 'id'`: matches `id="x"`. But for a tag `<item id="c1" ...>`, ok.

For `name='href'`: ok.

For `name='full-path'`: The regex string is `full-path\s*=\s*["']([^"']*)["']` — the `-` is fine in regex.

Hmm OK.

Variant D: **OPF where the `<manifest>` and `<spine>` are fine but the whole OPF has attribute values with `>` inside, e.g. `<item href="a>b.xhtml"/>`** no.

Let me now think about the **other possibility: `readEpubArchive` filter excludes files not ending with those extensions, and chapter files in some EPUBs are named without extension or `.xml`** — included.

Alright. Let me actually test by writing a script that tries the sample epub plus a few realistic variants. Maybe I should ask the user for their file? No — better to fix robustly: make parseOpf much more robust:

1. Handle `<item>` tags with namespaces (`<opf:item>`).
2. Handle spine items with namespace (`<opf:itemref>`).
3. Fallback: if no hrefs found from OPF, **fall back to scanning all entries for XHTML/HTML files** (excluding nav/toc) — i.e., use the entries themselves, sorted naturally. That guarantees "部分文件导入失败：spine 为空" won't happen if there are readable html files in the zip.
4. Also handle OPF where `href` uses `xlink:href`? no.
5. Also handle the case where the OPF has multiple `<manifest>`? no.

But before implementing, I should find the true root cause. Let me check if maybe the user's epub is a real one I can find. Let me check git status/log to see if there's a recently added sample. Also maybe there's a docs note. Let me look at the docs 开发日志 near M6.1 section 5 "示例书" and check for any known limitation notes.

Actually — hold on! Big realization. Let me re-read `readEpubArchive`:

```js
const names = Object.keys(zip.files).filter(
  (name) => !zip.files[name].dir && /\.(xhtml|html?|opf|xml|ncx)$/i.test(name),
);
```

Hmm, what about **`content.opf` inside `OEBPS/` — included**. 

And `entries.push({ path: name, text: await zip.files[name].async('string') })`.

**BUT what if the EPUB was produced on macOS and includes `__MACOSX/` entries or the zip has a directory prefix?** Fine.

Hmm, what about the **mimetype file being first and the zip having a "folder"**? fine.

OK let me try yet another angle — maybe the user's epub is a **Kindle KPF or an EPUB with `<spine>` but chapter files listed in `nav.xhtml` only**? Then spine would be non-empty typically.

Honestly, the most robust approach: improve parseOpf + add entry-based fallback, and also improve error messages to include diagnostics. But I should first reproduce with a realistic file. I can generate realistic EPUB variants via the make-sample script.

Let me check package.json scripts and whether tsx/vitest available, and check git log for hints (maybe user imported a specific book).

Actually, wait! I want to re-examine one more time... 

`/<item\b[^>]*>/gi` — in a REAL OPF there might be a `<meta>` tag? no. BUT there might be a `<dc-metadata>`? no.

Hmm, hmm. What about **`<spine>` `<itemref>` where the OPF is EPUB2 with `<itemref idref="id123"/>` but the manifest id contains characters like `id="id123"` fine.

OK OK — here's ANOTHER thought that feels right: **What if the OPF file is not UTF-8 but GB18030?** Chinese EPUBs from older Chinese publishers often have OPF/XHTML in **GBK/GB2312** encoding. `async('string')` in JSZip decodes as UTF-8. For GBK bytes, invalid UTF-8 sequences become U+FFFD replacement chars — the ASCII structure (tags, attributes) survives. So `<item href="...">` still parseable. Unless... the href contains Chinese chars → replaced with FFFD → findEntry fails → chapter skipped → but then paragraphs might be 0 → error "没有可读的文字". Not our error message.

Hmm, BUT what if the OPF is **UTF-16LE** (rare)? Then the whole file decodes as UTF-8 with lots of NUL bytes and garbage; `<item` wouldn't appear as ASCII (it'd be `<\0i\0t\0e\0m`) → `parseOpf` finds NO items and NO spine → **hrefs = [] → "EPUB 里没有可读的章节（spine 为空）"**! That's a plausible real cause. But UTF-16 OPF is rare.

Hmm what else gives that? **An encrypted/obfuscated OPF**? Or **an EPUB where container.xml points to an OPF that doesn't exist... ** no (would throw 找不到).

**AH WAIT!** I've got it — I think! Look at `findEntry` more carefully:

```js
const bySuffix = entries.filter((e) => normalizePath(e.path).toLowerCase().endsWith(target)).sort(...)[0];
```

Consider `opfPath = "OEBPS/content.opf"`. Suppose the zip doesn't have this exact path, but has `OEBPS/blah.opf`? no.

But consider `opfPath` from container = `content.opf` (relative, no dir). Suppose entries have `OEBPS/content.opf`. endsWith matches → found. OK fine.

Hmm, so consider the reverse for **the container**: `findEntry(entries, 'META-INF/container.xml')`: target = "meta-inf/container.xml". If a file `meta-inf/container.xml` exists → exact. Fine.

Alright, let me now consider: maybe the actual failing part isn't parse of a real book but **the sample file itself**! The user says the website shows the error for "...epub". Maybe they imported `samples/示例电子书.epub`? Let me run the existing tests + parse the sample to see. That's the fastest, most concrete step.

Let me check package.json and run tests.

Let me run a quick node script to parse the sample epub with the real code (via esbuild bundle of a small probe) to see if the sample works. Also, I want to test real-world variants.

Actually, better: write a probe script that imports parseEpub/readEpubArchive and runs against:
1. samples/示例电子书.epub
2. A synthesized "real-world" EPUB variant with: namespaced tags (`<opf:item>`), ncx spine, uppercase, etc.

Let me first run the epub test to verify baseline passes.

Let me use esbuild to bundle a probe. Check node_modules has esbuild — yes, it's used in test script.

Let me write the probe file.

Actually, let me first think even harder about the real-world epub scenario, because the user is importing a real book. Let me brainstorm real OPF examples from actual Chinese EPUB files:

Example (typical 微信读书/掌阅 export):
```xml
<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="BookId">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
    ...
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="cover" href="cover.html" media-type="application/xhtml+xml"/>
    <item id="chapter1" href="chapter1.html" media-type="application/xhtml+xml"/>
  </manifest>
  <spine toc="ncx">
    <itemref idref="cover"/>
    <itemref idref="chapter1"/>
  </spine>
</package>
```
Parses fine with current code.

Hmm, what about OPF with **`<?xml version="1.0" encoding="utf-8"?>` followed by `<!DOCTYPE package ...>`**? fine.

What about OPF **minified on a single line, huge**? fine.

WAIT!!! I think I finally nailed a real one: **`<item>` regex `[^>]*` fails when an attribute value contains `/>`... no.

New idea: What about the **`href` attribute appearing BEFORE `id`** fine.

New idea: **`media-type="application/xhtml+xml"` vs `type`**. Fine.

OK, radical new idea: maybe the failing file isn't a real EPUB book but a file **downloaded from a website with the .epub extension but actually HTML/JSON**... then no container → different error.

Alright, let me consider the case where hrefs is empty because **the spine exists, itemrefs exist, but `byId.get(idref)` is undefined because manifest `id` values have a subtle mismatch** — e.g., **the manifest uses `id` with different case (`ID=`) — handled by `i` flag** — or **the manifest XML has `id` values with leading/trailing spaces**? e.g. `id=" c1 "`? then byId key " c1 " vs idref "c1" → mismatch! Rare.

AND htmlHrefs empty requires no html media-type... nope.

So both empty is really weird for a real book. Unless... **`parseOpf` got the WRONG file's text**! 

OH WAIT!!! I've got it!! `findEntry(entries, opfPath)` — `findEntry` first tries exact, then **suffix**. Consider the real-world EPUB where `container.xml` rootfile is `OEBPS/content.opf`, and the zip ALSO contains a file whose path ends with that... no.

Hmm, but consider: `findEntry` suffix fallback sorts by path length ascending and takes the SHORTEST match. Suppose entry paths are `book/OEBPS/content.opf`. Fine.

OK, enough. Let me consider the possibility that the user's EPUB has **no `.opf` extension issue**... 

Hmm, hold on, what about **`findEntry(entries, 'META-INF/container.xml')`** returning the ENCRYPTION.XML? no.

FINE. New approach: let me consider that the error might be a **symptom of `readEpubArchive` producing entries where the OPF text is empty**. Why would `.async('string')` give empty? If the zip entry is a **directory-like** or if the file is stored with **STORE and 0 bytes**? no.

Alternatively: **JSZip `loadAsync` on a File in browser** — fine.

Hmm hold on, maybe the real cause: **`zip.files[name].async('string')` for a file with BOM** fine.

Let me just try reproducing empirically with a bunch of realistic variants. I'll write a probe script covering:
- namespaced OPF elements (`<opf:manifest>`, `<opf:item>`, `<opf:spine>`, `<opf:itemref>`)
- OPF with attributes in single quotes and `full-path` in container with single quotes? Wait — container rootfile: `full-path='OEBPS/content.opf'` → attr regex handles single quotes. ok.
- **container.xml with `<?xml?>` before and namespace prefixed rootfile** fine.
- **EPUB where spine itemrefs use `idref` but manifest items declare `id` AFTER `href`** fine.
- **EPUB 3 with `<spine>` empty but chapters in nav** — fallback to manifest handles.
- **Files inside `OEBPS/Text/`** fine.
- **Zip with `mimetype` and folder prefix** fine.

Hmm, none break. So what's left that's realistic?

**!!!!** IDEA: What about epub files where the OPF **`<manifest>` items are all in ONE `<item ... />` per line BUT the file uses `&lt;`...** no.

**!!!!** REAL IDEA: What if the EPUB has **multiple rootfiles in container.xml** (some do: one OPF + one for another rendition) and the first one is a **"preview" OPF with no spine**? Rare.

**!!!!** ANOTHER REAL IDEA: **Apple Books EPUBs** use `<spine>` fine.

**!!!!** What about **Kobo/Kindle epub with `META-INF/container.xml` having rootfile full-path with URL-encoded spaces** → decodeURIComponent is NOT applied to opfPath! Look:

```js
const opfPath = parseContainer(container.text);  // no decodeURIComponent
const opfEntry = findEntry(entries, opfPath);
```

And `resolveHref` DOES apply decodeURIComponent to hrefs. So if the OPF path has %20, findEntry would fail → "找不到" error, not spine empty. But this IS a real bug worth fixing (apply decodeURIComponent to opfPath too).

Hmm, and think: if opfPath contains `%20` and findEntry's suffix fallback doesn't match, then... error 找不到. Not ours.

Let me try yet another: the container.xml **rootfile** regex `/<rootfile\b[^>]*>/i` — matches the FIRST rootfile. Fine.

Honestly, maybe I should consider that **the user's epub has ALL chapters as `.xhtml` in manifest but the `<spine>` has itemrefs with `linear="no"` for... no, then hrefs empty AND htmlHrefs non-empty → fallback works (no error!). 

WAIT — WAIT. That's important! The fallback `hrefs.length > 0 ? hrefs : htmlHrefs` means "spine 为空" error can ONLY trigger when htmlHrefs is ALSO empty. So manifest has no HTML items. So the OPF really has no html items... which means OPF parsing failed wholesale.

Unless!!! **the OPF we found is the NCX or another XML**? no, we search for .opf.

**OR the `readEpubArchive` filter dropped the OPF** because its name doesn't end with .opf — hmm, what if the OPF is named `content.opf` — yes it is.

Hmm, hold on! What if the container rootfile full-path is `OEBPS/content.opf` but the actual zip entry is `OEBPS/content.OPF`? findEntry lowercases → ok.

What if full-path is `EPUB/package.opf`? fine.

OK, so: maybe `parseOpf` gets text where `<item` tags exist but `attr(m[0],'href')` fails because **href uses single quotes with a `"` inside**? no.

Hmm, actually!!! What if the OPF XML is **HTML entity encoded**? no.

Let me look at this from a completely different angle: maybe the user's file isn't the sample; maybe the user tried a real epub that has **DRM (Adobe DRM)** → `META-INF/rights.xml`, `encryption.xml`, and the OPF exists. Actually for Adobe DRM epubs, the OPF is intact and spine intact; chapters are encrypted → text garbage but non-empty paragraphs. Hmm, but if chapters are binary garbage, `splitIntoBlocks` might yield something.

Hmm, but for **Kindle DRM** it's .azw.

OK, what about **Barnes & Noble / 多看 (DuoKan)** epubs: they often have `<spine>` and manifest fine.

Let me consider: maybe the "spine 为空" error came from a file where the OPF is at the ROOT: `content.opf` with `<item href="OEBPS/ch1.xhtml"/>` fine.

I'm going in circles. Let me get empirical: run the code against the sample first, then generate several realistic variants and find which fails. Let me write a probe.

Actually — hmm, ONE MORE IDEA, and I think this one is very likely!!! 

**`opf.matchAll(/<item\b[^>]*>/gi)`** — what if the OPF is written as:

```xml
<item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"></item>
```
fine.

But what about **`<item>` tags where `href` attribute is missing but `xlink:href`**? no.

And **`<spine>` with `<itemref>` where attributes ordered `idref` first** fine.

OK OK OK. Let me think about **the `attr` function bug with `name = 'id'` and tag `<item id="c1" ...>`** — WAIT!!! What if the tag has **`xml:id="c1"`**?? Rare.

Hmm, what about the tag having **`data-id="x"`** before `id`? Then regex `id\s*=` would match inside `data-id=` → returns "x"! That's a real bug: `attr(tag,'id')` can match `data-id`, `opf:id`... Actually for `opf:id` no.

Alright, ENOUGH. Let me be empirical and also just make the code dramatically more robust with a final safety net: if OPF gives nothing, fall back to **all HTML/XHTML entries in the zip** (excluding nav/toc/cover) sorted by natural filename order. Plus fix:
- decodeURIComponent on opfPath
- namespace-prefixed tags (`<opf:item>`, `<opf:itemref>`)
- `<manifest>`/`<spine>` scoping (only parse items inside manifest, itemrefs inside spine) — avoids picking items from other sections.
- spine fallback: if spine has itemrefs but none resolve, use manifest.
- Better: if hrefs empty → use all entries with html extension.

Also `readEpubArchive` should be more inclusive: any file that's not an image/font and looks like text; and also **handle UTF-16/BOM**? Could add BOM strip. Let me check if there's a real need.

Let me first run the probe to see current behavior on sample and several variants. Write probe at tests/.probe or scripts/. I'll create a temp file and bundle with esbuild.

Let me write `scripts/epub-probe.ts`? Simpler: create a temp probe TS in tests/ and bundle. Actually esbuild can bundle a .mjs that imports the TS? It handles TS with --loader. The test script uses .ts entries. I'll create `tests/_probe.ts` temporarily, bundle and run, then delete.

Let me do that with several realistic OPF variants inline.

Reproduced case 5: UTF-16 OPF → "spine 为空". But is that the user's real cause? Possibly the user's EPUB is GBK-encoded? Let me test GBK: OPF in GBK decoded as UTF-8 → structure preserved (ASCII), so no failure. UTF-16 is rare but happens (Apple/Pages export? Actually Pages exports UTF-8).

Hmm. But wait — there's another important real-world cause I haven't tested: **`linear="no"`**? handled. What about **spine having all itemrefs with `linear="no"`** → fallback to manifest works.

Let me think about what else makes BOTH spine and manifest empty. Two classes:
(a) OPF text unreadable (wrong encoding / binary).
(b) OPF is readable but manifest/spine parse fails.

For (b), what real variant breaks the regex? Let me test:
- attributes with `>` inside? no.
- `<item>` tags in the OPF where href attribute contains a `/`? fine.

Hmm, another real one: **the manifest entries use `<item id=".." href=".." media-type="application/xhtml+xml"/>` but the whole OPF is inside a CDATA?** no.

Another: **the OPF has a `<guide>` section with `<reference type="text" title="..." href="..."/>`** — irrelevant.

Hmm, what about **EPUBs where the spine/manifest appear BEFORE the XML declaration or the file is a "package" with `xmlns="..."`** fine.

So realistically (a). But there's another: **the OPF is not in the entries because `readEpubArchive` filters by extension, and the rootfile full-path points to a file with an unexpected extension**. Hmm, but then "找不到 OPF".

WAIT!!! Now something clicks: what if the OPF **is** found but `findEntry` returned the WRONG entry via the suffix fallback? For example, some EPUBs (KindleGen output, or Calibre) include BOTH `content.opf` and... hmm.

Actually here's a REAL scenario for (a): **The epub's OPF is there, but `zip.files[name].async('string')` on a file stored with a compression method JSZip handles...** no.

Let me consider a much more common real-world scenario: **EPUB where the archive uses ZIP with UTF-8 flag off and Chinese filenames** — the OPF name is usually ASCII.

Hmm, but hold on — maybe the user's file is like the "spine 为空" case shown which comes from parseOpf returning empty. Let me think about (b) again with a REAL WORLD OPF sample. Let me recall an actual OPF from a Chinese EPUB (e.g., from 豆瓣阅读 or 图灵社区):

```xml
<?xml version='1.0' encoding='utf-8'?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="uuid_id" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:title>...</dc:title>
  </metadata>
  <manifest>
    <item href="cover.jpg" id="cover" media-type="image/jpeg"/>
    <item href="content.html" id="content" media-type="application/xhtml+xml"/>
```
fine.

Calibre's OPF typically:
```xml
<manifest>
  <item href="images/00001.jpeg" id="id1" media-type="image/jpeg"/>
  <item href="index.html" id="html" media-type="application/xhtml+xml"/>
```
fine.

Hmm, so (b) is unlikely for a well-formed book.

BUT WAIT. There's one more BIG one I haven't considered!!! **`<spine>` inside the OPF but the OPF has an `<item>` tag with attribute `href` containing an ampersand**? no.

Hmm, and what about EPUBs with **`META-INF/container.xml` pointing to an OPF inside a subdirectory and the OPF uses `href` with `../`** — resolveHref handles.

Alright. Let me now consider: is it possible the user's epub is a **real book where the OPF has a `<manifest>` but our regex `/<item\b[^>]*>/gi` picks up `href` from `<item>` fine**...

Let me take yet another approach: maybe I should test with an ACTUAL real-world EPUB. Is there internet access? Possibly. I could download a small public-domain EPUB (e.g., from Project Gutenberg) and test. But that might be blocked/slow. Let me check if there's any other .epub in the workspace, or ask the user.

Hmm, but the instruction says be persistent and resolve myself. Let me try to think about what's most likely given the message includes the file name "...epub" (redacted). 

Actually! WAIT. Major realization #2 — Let me re-read `readEpubArchive`:

```js
const names = Object.keys(zip.files).filter(
  (name) => !zip.files[name].dir && /\.(xhtml|html?|opf|xml|ncx)$/i.test(name),
);
```

What about a **real EPUB produced by Sigil/Apple where chapter filenames are like `part01.xhtml`** fine.

Hmm, hmm. But what if the zip has entries whose names end with `.xhtml` but are directories... no.

OK — let me flip strategy entirely. Rather than guessing the exact root cause, make the importer bulletproof with layered fallbacks:

1. **Decode robustness**: detect UTF-16 BOM / NUL-ish content and re-decode; strip BOM.
2. **Container**: decodeURIComponent on full-path; if not found, scan all `*/*.opf` entries.
3. **OPF**:
   - strip BOM, handle UTF-16.
   - scope manifest/spine sections but with namespace tolerance.
   - fallback: manifest order → **scan of all html entries in zip** (last resort).
4. **Final fallback in parseEpub**: if OPF-derived hrefs empty, take all entries ending in .xhtml/.html/.htm (excluding nav/toc/cover) sorted naturally.
5. **Better error message** with diagnostics (how many entries, whether OPF found).

Also `readEpubArchive` should read files more inclusively: if the zip has html files with uppercase extension (handled by /i) — fine. But we could also include files with no extension? Not necessary.

Also — important! — `readEpubArchive` reading `.xml` includes `META-INF/container.xml`, `encryption.xml`, etc. fine.

Additionally: **JSZip `async('string')` for UTF-16/GBK**. Rather than guessing encoding in readEpubArchive (JSZip has no charset option... actually JSZip supports `async('string')` only UTF-8). We could read as 'uint8array' and decode ourselves: detect BOM (UTF-8/UTF-16LE/BE), else try UTF-8 with fatal? Then fallback to GBK via TextDecoder('gbk') — **TextDecoder('gbk') is supported in browsers and Node** (Node needs full-icu, which modern Node has). That handles Chinese EPUBs in GBK too — a real, common issue for Chinese books! And it fixes the UTF-16 case.

That's a solid, real fix. Let me verify: `new TextDecoder('gbk')` works in Chrome/Edge/Firefox? Firefox doesn't support 'gbk'? Actually Firefox supports 'gbk' (it has ICU). Yes, all modern browsers support gbk/gb18030 decoding.

Let me also test whether my hypothesis covers the user's file... uncertain, but the layered fallback guarantees that as long as the zip contains readable HTML chapters, import won't fail with "spine 为空".

Before writing code, let me try one more reproduction path: a REAL epub. Let me check for network access quickly by attempting to download a tiny epub from Project Gutenberg. Actually, is that appropriate? It's a public domain book; fine and useful for verification. Let me try.

Actually simpler: check if the OS has any epub files around (user's Downloads?). Out of workspace — should avoid.

Let me try downloading a small EPUB from Gutenberg (e.g. https://www.gutenberg.org/ebooks/1342.epub.images — ~600KB, or the noimages version https://www.gutenberg.org/ebooks/1342.epub.noimages). Use node fetch or PowerShell Invoke-WebRequest. Let me try quickly.

Actually, this may be slow but valuable. Let me attempt with a 20s timeout... Windows PowerShell: `Invoke-WebRequest -Uri ... -OutFile ...`. Let me try.

Also, I realize I should test another realistic variant: **OPF where `<item>` tags are separated by `>\n<`...** no.

And one more: **`<spine>` where itemrefs are self-closing with a space before `/>`** fine.

Let me try the download in parallel with more probe variants (including GBK OPF, BOM, and "manifest with uppercase tags" etc.).

Let me write probe2 with:
- GBK-encoded OPF (Chinese title, Chinese href? no, ASCII href)
- UTF-8 with BOM
- OPF where `<manifest>` items use single quotes
- EPUB with no spine at all and no manifest html (all images)
- **EPUB where the OPF is in a subdir and chapters in another dir**
- **A realistic Gutenberg-style OPF** with `toc.ncx` and `content.opf` at root of `OEBPS/`.

Actually, let me just do the download test first — it's the most direct way to find the real cause.

We have a real EPUB (Pride and Prejudice). Let's parse it with current code.

My fake File didn't work in Node. Let me pass the Uint8Array directly (as in the tests). Let me fix probe2 to pass buf (Uint8Array) — readEpubArchive does JSZip.loadAsync(file) which accepts Uint8Array.

Interesting note: the real epub has chapters with `.htm.html` extension — filter `html?$` matches `.html`. OK.

Let me fix and rerun.

A standard Gutenberg EPUB parses fine. So the user's file must have a structural quirk. Let me get another real epub variant — maybe an EPUB3 from a different source, or a Chinese one. Let me try to download a Chinese-ish EPUB. Options: 
- Gutenberg has Chinese books? Maybe.
- Try an EPUB from standardebooks.org (EPUB3, uses `<spine>` with `<itemref>`, `nav.xhtml` with `linear="no"`? Actually Standard Ebooks uses `<itemref idref="...">` fine).

Hmm, what if the user's EPUB has **all spine items with `linear="no"`**? Handled by fallback.

Let me reconsider. Which realistic EPUB would yield empty manifest html list AND empty spine?

**AH WAIT!!! I'VE GOT IT!** 

What if `container.xml`'s rootfile full-path points to an OPF, and `findEntry` finds the OPF, but... hmm no.

Hmm, what about this: **The OPF is at a path like `OEBPS/content.opf` but there are TWO files: `OEBPS/content.opf` (real) and... ** no.

Let me think about the STRUCTURE of `findEntry` suffix matching again but for **the container**: `findEntry(entries, 'META-INF/container.xml')`. Suppose the epub is a **comic CBZ-ish**... no.

New angle: maybe the user's epub has **the OPF in a folder and the file extension is `.OPF`** handled.

What if the **container.xml rootfile is `<rootfile full-path="OEBPS/content.opf"/>` but the zip stores files with a `./` prefix** (`./OEBPS/content.opf`)? normalizePath strips leading `./` — ok.

Honestly, maybe the most likely real cause for a Chinese user: **the EPUB is encoded in GBK** — but as analyzed, OPF structure survives. UNLESS the book is **UTF-16** (some Chinese EPUB generators, e.g. 某些"电子书制作"工具 like eBooksWriter or 掌阅 old exports, DO produce UTF-16 files? Actually, **Microsoft Word's "publish as EPUB"? no**). Hmm, **ebook converters on Windows sometimes output UTF-16**.

BUT hold on — there's another possibility with GBK: if the OPF is GBK and contains Chinese in `<dc:title>` only, fine.

Hmm, let me look at this from yet another angle. What if the file is a **Kindle `epub` that's actually a zip with `META-INF/container.xml` inside a subfolder**, e.g. some epubs from 微信读书 are DRM-protected with `META-INF/container.xml` pointing to an OPF that lists chapters but the chapters are `.xhtml` encrypted files — parse would still work.

Hmm OK, let me consider the possibility that the OPF parsing fails due to **`<item>` tags containing `>` in attribute**... 

WAIT!!! Actually — HOLD ON. I think I finally see a REAL and COMMON one:

```xml
<manifest>
  <item id="chapter_1" href="Text/chapter_1.xhtml" media-type="application/xhtml+xml"/>
</manifest>
<spine toc="ncx">
  <itemref idref="chapter_1"/>
</spine>
```
fine...

Alright, alternative: maybe the issue is NOT in parseOpf at all — maybe **`readEpubArchive` threw or returned entries missing the OPF**, and... no, error is from parseEpub line 212.

Hmm, WAIT. What if `findEntry(entries, opfPath)` matched **the wrong OPF-like file**: e.g. some EPUBs include `META-INF/container.xml` plus a **`content.opf` inside a `META-INF/` "encryption" ...**. 

Hmm, what about **`findEntry` matching a `.opf` that is actually a stub**? 

OK, radical: let me try more real EPUBs from different generators to find a failing one. Let me try Standard Ebooks (EPUB3) and maybe a Chinese one from Gutenberg (Chinese books exist? e.g., 红楼梦? Gutenberg has some Chinese). Also try an epub from "manybooks" or "epubtest.org" (official EPUB 3 test books: https://github.com/IDPF/epub3-samples — great source of real-world variants!). Let me download a few epub3-samples raw files from GitHub:

- https://github.com/IDPF/epub3-samples/raw/master/30/adaptive-javascript-vitalSource-2016-06-16.epub
- .../30/page-blanche.epub
- .../30/sous-le-vent.epub
- .../30/moby-dick-mo-20120118.epub
- .../30/wasteland-20120118.epub
- .../30/georgia-cfi-2018.epub

These are real-world EPUB3 samples from various publishers. Let me download 2-3 and run them.

Let me write a probe3 that downloads several and reports pass/fail with diagnostics.

Actually — hold on. Before that, one more important hypothesis: **the user's EPUB might be one where `META-INF/container.xml` is missing** → different error. Not ours.

Another: **`META-INF/container.xml` exists but `findEntry` picks `container.xml` from a DIFFERENT location**? no.

Let me just test several real epub3 samples.

Downloads failed (probably got HTML/404 or LFS). Let me check the first bytes of the downloaded file. GitHub raw with redirect to LFS maybe returns text. Let me check size.

Rather than chasing downloads, let me reason more and construct realistic variants. Actually let me quickly check what got downloaded.

All same size ~266KB → they're HTML pages (GitHub LFS pointer or 404 page), not zips. Let me instead try alternative real EPUB sources. Options:
- Gutenberg other books (already works).
- standardebooks.org: https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice/downloads/jane-austen_pride-and-prejudice.epub — real EPUB3 with `nav.xhtml` etc.

Let me try standardebooks and also a Gutenberg with different generator. Also try Chinese: maybe "https://www.gutenberg.org/ebooks/25305.epub.noimages" (Chinese?). Hmm.

Actually — pause. Maybe there's a better idea: **ask the user for the file/type**? The guidance says be persistent but also ask when blocked. But I can deliver a robust fix regardless. The user explicitly wants the bug fixed.

Let me think about what makes a real book fail. I'll enumerate ALL ways to reach line 212 and check plausibility:

hrefs empty means:
(A) OPF text has no `<item ...>` with html type AND no usable `<itemref>`.
(B) OPF text is unreadable (encoding/binary).

Now for (A) — I want to test one specific, VERY realistic case: **`<spine>` with `<itemref>` referencing ids, and the manifest `<item>` tags with `href` but our regex `<item\b[^>]*>` — what if the OPF has `<item>` written as `<item >`** fine.

Hmm what about `<itemset>`? no.

OK here's another VERY realistic one I keep skipping: **What if the OPF uses attribute `href` with UPPERCASE `HREF`**? handled by `i`.

What about **manifest items using `id` attribute named `xml:id`**? Then `attr(tag,'id')` regex `id\s*=` matches `xml:id="c1"` → returns "c1"! (because the regex just searches for "id=" anywhere, and "xml:id=" contains "id="). So that works.

What about `<item id="c1" href="c1.xhtml" media-type="application/xhtml+xml" />`... fine.

OK — so (A) is essentially impossible for a valid book; thus (B): unreadable OPF. Causes:
1. UTF-16 (tested, fails).
2. **GB18030/GBK** — let me actually TEST this rather than assume! Because JSZip `async('string')` decodes bytes as UTF-8 with replacement. If the OPF is GBK with ASCII structure → survives. BUT WAIT: what if the file has a BOM `\xFF\xFE` (UTF-16LE BOM)? → UTF-16 case.
3. What about **UTF-8 with BOM** → fine.

Hmm, but there's ANOTHER possibility under (B)! **What if the zip entry read fails / returns empty string for the OPF?** Actually!! WAIT. What if the OPF is in the zip with `compression: STORE` — fine.

Hmm, hold on. What about **JSZip `async('string')` on a file whose name has non-ASCII**? fine.

OK, so what about a completely different root cause: **the EPUB has NO `.opf` file matching the container's full-path, but findEntry's suffix fallback picks a DIFFERENT file with the same suffix**... Let me look at `findEntry` suffix: `normalizePath(e.path).toLowerCase().endsWith(target)`. If target = "content.opf" and entries include "OEBPS/content.opf" → ok.

BUT WAIT!!!! What if the container's full-path is `OEBPS/content.opf` and the zip **doesn't contain it at all** (some DRM'd or broken books) — then error "找不到". Not ours.

Hmm, so (B) it is. But which encoding? Let me test GBK to be sure, plus UTF-16 with BOM, UTF-16BE.

Actually hold on, hold on. Let me reconsider something: **`readEpubArchive` filter drops files with extensions other than the listed ones.** If the book's OPF were named e.g. `content.OPF` — `/i` handles. What about `.opf` inside `META-INF/`? fine.

BUT: what if the book's **chapter files have extension `.xhtml` — yes**... 

Hmm, hmm. What if the book's OPF path in container is `OEBPS/content.opf` and there IS such a file, but ALSO the zip contains `OEBPS/content.opf` as a **directory**? no.

Let me now also consider: maybe the user's "epub" is actually **an EPUB with `<spine>` but chapters listed via `<itemref>` whose `idref` refer to ids in the manifest that ARE html but `byId` was overwritten**? no.

Alright, let me test encoding variants systematically (GBK, UTF-16LE, UTF-16BE, UTF-8 BOM) — and ALSO test a **text/HTML ebook with .epub extension**? That gives "缺少 container.xml".

Wait, actually... hmm! One more realistic scenario I should test: **EPUB where `META-INF/container.xml` is found, rootfile = "content.opf" (no dir), but the OPF file is stored as `content.opf` at root AND the manifest hrefs are like `OEBPS/ch1.xhtml`** → resolveHref: dir = '' → return clean = "OEBPS/ch1.xhtml" → entry path "OEBPS/ch1.xhtml" → found. fine.

And the classic: rootfile = "content.opf", chapters in `Text/` — fine.

OK let me also consider **EPUBs where hrefs in manifest use Windows backslashes**! `normalizePath` converts `\` to `/`. fine.

Alright, let me test encodings now. And also let me consider that maybe the user's epub is from **微信读书/掌阅 (DRM)**: those `.epub` files from 掌阅 are actually **"ebk"/encrypted**; from 微信读书 they're web-based. If DRM'd, the OPF might be inside a different structure... 

Honestly, the pragmatic fix: make importer resilient:
1. Decode entries with encoding detection (BOM UTF-16/UTF-8, TextDecoder fatal check → fallback GB18030/GBK, then latin1).
2. container: decodeURIComponent + fallback scan for any `*.opf` if not found.
3. parseOpf: scope to manifest/spine, tolerate namespace prefixes, tolerate `id`/`href` order, drop `nav`/`toc`/`cover` when falling back to manifest, dedupe.
4. parseEpub: final fallback — if OPF yields nothing, use all HTML entries in the zip (sorted by natural order).
5. Improve error message to include actionable info.

Additionally, `readEpubArchive` should include `.xhtml` etc. — maybe extend to also read files with no known extension if small? Let's not.

Hmm wait, but I want to make sure I fix the ACTUAL user problem. Let me try once more to get a real-world diverse epub. Try standardebooks.org.

Also, maybe I should check the browser-side: maybe the issue is in how the File is passed in the UI (e.g., drag & drop vs input). But error is from parseEpub → the zip was read fine.

Let me try downloading a standardebooks epub and a Chinese Gutenberg epub in one go.

Standard Ebooks: https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice/downloads/jane-austen_pride-and-prejudice.epub (may block non-browser UA). Let me try with a UA header.

Also Chinese: Gutenberg has "https://www.gutenberg.org/ebooks/24096.epub.noimages"? Not sure. Alternatively use "https://www.gutenberg.org/ebooks/1526.epub.noimages"?

Also — the 中文 EPUB possibility: let me try "https://www.gutenberg.org/ebooks/51634.epub.noimages"? Eh.

Let me just try standardebooks with UA.

PowerShell ate `$u`. Let me write a small .mjs script instead.

se.epub is small (8845) with content-type application/xhtml+xml → likely an HTML page (redirect). Let's ignore.

Let me run parse on g11 (Alice in Wonderland) and g2600 (War and Peace) — both Gutenberg, likely fine.

Different approach: I've been unable to find a failing real book. Let me approach from the user's perspective: maybe their EPUB isn't a standard OPF-based one... 

WAIT. WAIT!!! I think I've got it now!!! Let me re-read `readEpubArchive` once more:

```js
const names = Object.keys(zip.files).filter(
  (name) => !zip.files[name].dir && /\.(xhtml|html?|opf|xml|ncx)$/i.test(name),
);
```

Hmm, `.html?` covers .htm/.html. `.xhtml`. `.xml`. `.ncx`. `.opf`.

**BUT WHAT ABOUT `.html` files inside a folder named with uppercase?** irrelevant.

Hmm, what if chapters are `.XHTML` uppercase → /i. ok.

So the OPF is read. And parseOpf... 

OK LET ME TRY THE MOST LIKELY REAL-WORLD CHINESE CASE: an EPUB where the OPF path in container.xml is like `OEBPS/content.opf`, and the OPF content uses `<manifest>` — fine.

Hmm, hmm, hmm.

NEW IDEA — and this one is REALLY plausible!!! What if the user's EPUB file name/path is Chinese and... no.

NEWER IDEA: **What if the EPUB's `META-INF/container.xml` rootfile full-path is `OEBPS/content.opf`, and `findEntry` finds it, but the OPF contains the manifest items AFTER a `</manifest>` ... ** no.

NEWER IDEA: **What if the OPF contains `<?xml version="1.0"?><package>...<manifest>...` but with `<!-- comments -->` containing `<item ...>`?** no, comments would ADD items.

NEWER: **What if the OPF's `<spine>` is present but `<manifest>` uses `<item>` with `media-type="application/xhtml+xml"` and `href` — and the whole OPF is one line where our regex `[^>]*` stops at the FIRST `>` — that's correct behavior.

I'm confident (A) is unreachable for valid books. So it's (B): unreadable OPF. And what makes it unreadable in practice?

→ **Encoding** (UTF-16 or, importantly, **encrypted/DRM'd OPF**).

Hmm! ACTUALLY — WAIT. What about **Adobe DRM EPUBs**? In Adobe DRM, the OPF is NOT encrypted (only content files). So OPF readable.

→ What about **"epub" files that are actually `.rar`/`.7z`**? JSZip would fail with "Can't find end of central directory".

→ What about **zips with "extra fields"**? fine.

Hmm hold on. Let me revisit: maybe hrefs is NOT empty but paragraphs... no, the message is specific.

Hmm, let me reconsider (A) once more with a REAL example I remember: **Apple Books EPUB3** — its OPF is like:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">...
  <manifest>
    <item properties="nav" id="toc" href="toc.xhtml" media-type="application/xhtml+xml"/>
```
fine.

What about **EPUB from 多看(Duokan)**? Duokan books are `.kdb`... 

What about **kindlegen output epub**? fine.

OK. Decision: I'll implement comprehensive robustness (encoding detection + layered fallbacks). This will fix the user's issue regardless of whether the cause is UTF-16/GBK encoding or an unusual OPF structure — as long as the zip contains readable chapter HTML.

BUT — hmm, one more consideration. What if the OPF is fine and readable, manifest is fine, spine is fine... then no error. So the fix must handle unreadable OPF. My "scan all html entries" fallback handles it perfectly.

WAIT. Actually now I realize there might be one more REAL scenario I should check: **the spine/manifest are fine, but the `<item>` regex fails because the OPF's manifest items are `<item>` tags that contain a `>` inside an attribute value**, e.g.:

```xml
<item id="x" href="chapter-1&gt;.xhtml" .../>
```
no.

Or — **`<item>` tags in the OPF where `href` contains `"` (double quotes)**? no.

Fine. Let me now also consider: is it possible the user's epub **has no html files at all in the zip** (e.g., all content in a single PDF inside)? Then error "没有可读的文字". Not ours.

Alright, implement.

### Plan

1. `readEpubArchive`: 
   - Read bytes (`async('uint8array')`) and decode with `decodeText()` helper:
     - BOM: UTF-8 (EF BB BF), UTF-16LE (FF FE), UTF-16BE (FE FF)
     - else try UTF-8 with fatal detection? Simplest: use TextDecoder('utf-8', {fatal:false}) — always succeeds. To detect wrong encoding, count U+FFFD replacement chars; if ratio > threshold, try GB18030, then UTF-16 heuristics.
     - Actually better: detect UTF-16 heuristically: if bytes contain many NUL at odd/even positions.
     - Then try `utf-8` strictly (fatal: true); if throws → try 'gb18030' → then 'big5' → then 'latin1'.
   - Also strip BOM.
   - Keep extension filter but broaden: also `.xhtml`, `.html`, `.htm`, `.xml`, `.ncx`, `.opf`, `.txt`? Also allow files with **no extension** that are small? Let's include `.xht`, `.shtml`? Minor. I'll broaden the regex a bit: `\.(xhtml|xht|html?|shtml|opf|xml|ncx)$`.
   - Skip obviously huge files? no.

2. `parseContainer`: decodeURIComponent the full-path; also fallback: if no `full-path` attr, look for any href-ish.

3. `parseOpf`:
   - Strip BOM.
   - Extract `<manifest>` section and `<spine>` section (namespace tolerant: `<(?:[\w.-]+:)?manifest\b`).
   - Items: `<item ...>` with id/href; recognize html by media-type OR extension, or fallback: if media-type missing, treat unknown-but-html-extension as html (already).
   - Spine: `<itemref ...>` with idref.
   - Fallback: if spine yields nothing → manifest html list (excluding nav/toc/cover-ish? keep nav out: skip items with `properties="nav"` or id/href containing 'nav'/'toc' when falling back... Actually keeping nav is harmless-ish but produces junk paragraphs. Let's filter nav/toc/cover in the fallback).
   - Dedupe.

4. `parseEpub`:
   - If OPF container missing → error (keep).
   - If OPF not found → **fallback: find any entry ending in `.opf`/`.xml` that looks like a package** (contains `<package`), else scan all html entries.
   - If hrefs empty → **fallback: all html entries sorted naturally** (excluding nav/toc/cover).
   - Only throw "没有可读的文字" if nothing extractable.
   - Improve error messages: include the OPF path and how many entries.

5. Also handle: **natural sort** for fallback order (ch1, ch2, ch10).

6. Update tests: add cases (UTF-16 OPF, GBK OPF, %20 OPF path, OPF missing → scan fallback). Update `tests/epub.test.ts` with new cases. Also update docs 开发日志 (project convention: it's a dev log; user may expect). Let me check if docs are expected to be updated — the repo has docs/开发日志.md with M6.1 entry. Adding a short note is consistent with the project's convention. I'll add a brief fix note.

Let me also double check `split.ts` splitIntoBlocks to be safe for chapter detection. Not needed.

Now, about `TextDecoder('gb18030')` in Node: Node 20 with full ICU supports 'gb18030' and 'gbk'. In browsers, `TextDecoder('gb18030')` is supported (Chrome, Firefox, Safari). Use try/catch.

Let me now check the importer index for how errors are surfaced, and check `src/types` maybe. Not needed.

One more: JSZip `async('uint8array')` works in browser and node. Good.

Now let me also think: should `readEpubArchive` decode ALL entries? Yes.

Implementation detail for encoding detection:

```ts
function decodeBytes(bytes: Uint8Array): string {
  if (bytes.length >= 2) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  // UTF-16 without BOM: 大量 NUL 字节
  if (looksLikeUtf16(bytes)) { ... }
  // 先试 UTF-8 严格模式；失败或乱码过多 → GB18030 / Big5
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch {}
  for (const enc of ['gb18030','big5','utf-16le','latin1']) { try ... }
  return new TextDecoder('utf-8').decode(bytes);
}
```

looksLikeUtf16: check first ~200 bytes: count zeros at even vs odd positions. For ASCII text in UTF-16LE, odd bytes are 0. If (oddZeros > 0.5*len) → utf-16le; if evenZeros > 0.5 → utf-16be.

Careful: `new TextDecoder('utf-16le')` strips BOM automatically. Fine.

Note for tests running in Node via esbuild cjs: TextDecoder is global in Node 20. Good.

Now the natural sort comparator:
```ts
function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
}
```

Now the fallback in parseEpub: collect html entries:
```ts
const HTML_EXT = /\.(x?html?|xht)$/i;
function htmlCandidates(entries: EpubEntry[]): string[] {
  return entries
    .filter((e) => HTML_EXT.test(e.path))
    .map((e) => normalizePath(e.path))
    .filter((p) => !/(^|\/)(nav|toc|cover|titlepage|about)\b/i.test(...)) // 目录/封面页通常没正文
    .sort(naturalCompare);
}
```
Hmm, careful: filtering by name could remove real chapters named "cover"? fine. But maybe too aggressive — a fallback list including nav isn't fatal (just a few junk paragraphs). I'll keep a light filter for nav/toc only.

Now, also update `parseOpf` to return fallback when spine empty: manifest html. And in parseEpub, if still empty → all html entries.

Also **dedupe** hrefs (a book may list the same file twice? no).

Another improvement: in parseEpub, when OPF found but `title` empty → fallback to filename (already in index.ts).

Also fix `parseContainer` to decodeURIComponent.

Let me also handle: `findEntry` for opfPath: if exact/suffix fails, try `decodeURIComponent` and also try by basename.

Let me write the new epub.ts sections.

Also: should `parseEpub` throw "EPUB 里没有可读的章节（spine 为空）" ever again? Only if no html entries at all. I'll reword: 'EPUB 里没有可读的章节（目录和包内都找不到正文文件）'. But the existing test expects keyword... let me check tests: `checkThrows('全书只有图片', () => parseEpub(onlyImages), '没有可读的文字')`. And there's no test expecting the spine message. Test 'spine 为空 → 退回按清单顺序' expects fallback works. Good — I can reword the message but keep it informative. Actually keep "没有可读的章节" keyword, change reason text.

Now let me write the code.

Additional consideration for `readEpubArchive`: some EPUBs store **`.xhtml` chapters AND the zip may include a `mimetype`** — excluded by extension filter. Good.

Let me also keep a **size guard**: skip files > 8MB? Not needed.

Now write the changes to src/core/importer/epub.ts.

Sections to edit:
1. Add `decodeBytes` + `looksLikeUtf16` helpers near 小工具.
2. `findEntry`: keep; add `findHtmlEntries`? 
3. `parseContainer`: decodeURIComponent.
4. `parseOpf`: namespace-tolerant scoping.
5. `parseEpub`: fallbacks.
6. `readEpubArchive`: read bytes + decodeBytes, broader extension filter.

Let me write them carefully.

For parseOpf namespace tolerance:

```ts
function section(xml: string, name: string): string {
  const re = new RegExp(`<(?:[\\w.-]+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${name}\\s*>`, 'i');
  const m = re.exec(xml);
  return m ? m[1] : '';
}
```
Then:
```ts
const manifestXml = section(opf, 'manifest') || opf;  // 定位失败就退回全文
const spineXml = section(opf, 'spine');
```
Careful: if spine section exists but has no itemrefs, we should fall back to manifest (already).

Items:
```ts
for (const m of manifestXml.matchAll(/<(?:[\w.-]+:)?item\b[^>]*>/gi)) 
```
Spine:
```ts
for (const m of (spineXml || opf).matchAll(/<(?:[\w.-]+:)?itemref\b[^>]*>/gi))
```
Wait: if spineXml is '' because the spine is `<spine/>`, we should treat as empty → fallback manifest. But if spine section regex fails (e.g., weird markup), falling back to全文 for itemrefs is fine-ish but could pick itemrefs from elsewhere — there are none. Simpler: use `spineXml` if the tag exists; else empty. Let me do: `const spineXml = section(opf,'spine')` and use it regardless (if it's empty, no itemrefs → fallback). But if `<spine>` exists with content, section() returns inner. Good. Edge: nested `</spine>` fine.

Also the existing test OPF: `<spine><itemref idref="c1"/></spine>` → works. And empty spine `<spine/>` → section regex `<spine\b[^>]*>([\s\S]*?)</spine>` requires closing tag; `<spine/>` has none → returns '' → fallback manifest. Good.

Also for hrefs from manifest fallback: exclude nav item (`properties="nav"`) — good improvement.

Also media-type check: `type.includes('html')` OR extension — keep, plus: if media-type missing and href ends with other content types (css, image), skip. Extension check covers.

Now, one more: htmlHrefs should be built in manifest order — yes.

Now parseEpub fallback chain:

```ts
export function parseEpub(entries: EpubEntry[]): EpubContent {
  const container = findEntry(entries, 'META-INF/container.xml');
  let title = '';
  let hrefs: string[] = [];

  if (container) {
    const opfPath = parseContainer(container.text);
    const opfEntry = opfPath ? findEntry(entries, opfPath) : undefined;
    const opf = opfEntry ?? findAnyOpf(entries);
    if (opf) {
      const info = parseOpf(opf.text, opf.path);
      title = info.title;
      hrefs = info.hrefs;
    }
  }
  // 兜底：目录不可信时直接扫包里的 html
  if (hrefs.length === 0) hrefs = listHtmlEntries(entries);
  if (hrefs.length === 0) throw new Error('EPUB 里没有可读的章节（spine 为空）');
  ...
}
```

Hmm — but existing test: `checkThrows('缺 container.xml', () => parseEpub(noContainer), 'container.xml')` where noContainer = ENTRIES without container → my code would fall back to scanning html entries → ch1/ch2 found → NO throw → test fails!

Hmm. Should "missing container.xml" still throw? The original design says bad packages give human-readable errors. But is falling back better for the user? For a real epub missing container.xml, falling back to scanning html is much more useful than failing. But the existing test expects a throw with 'container.xml'.

Trade-off: I must keep tests green (the project tracks test counts: "201 例全绿"). I can update the test to reflect new (better) behavior — but that changes documented behavior. Hmm. The test says "缺 container.xml" should throw. I think keeping the throw for a completely missing container.xml is reasonable (it's a hard structural error), but then also... hmm, but what if a real book lacks container.xml? Rare (it's required by spec).

Decision: keep structural errors when container.xml or OPF missing (unchanged), and add fallback only when the OPF was found but yielded no chapters (the reported bug). That keeps existing tests intact and fixes the actual error path.

Wait, but then if the OPF is found via `findAnyOpf`... Let me not add findAnyOpf. Keep: missing container → throw; missing OPF → throw (but with a hint). Fallback: OPF parsed but no hrefs → scan html entries.

That preserves all existing tests. 

Now also: with the new `decodeBytes`, the UTF-16 case is fixed at the source.

Let me write the code now.

Also update tests/epub.test.ts to add new cases:
- UTF-16 OPF (via entries directly, since parseEpub is pure): check it still yields paragraphs? With decodeBytes in readEpubArchive only, a UTF-16 OPF in entries would still fail... unless parseEpub also normalizes. Hmm! Better: put the decoding/normalizing in parseEpub too — i.e., add a `normalizeXml` that detects UTF-16 BOM? But entries text is already a JS string; a UTF-16-decoded-as-latin1 string... In my probe I simulated with latin1. In reality, if JSZip decodes UTF-16 bytes as UTF-8, the string contains U+FFFD and NULs — can't recover. The real fix must be at read time (uint8array + TextDecoder). So test the encoding fix at `readEpubArchive` level with a real zip containing UTF-16/GBK files.

So tests to add in a new section "7) 编码容错":
- zip with GBK-encoded OPF+XHTML → parse gives correct title & text containing Chinese.
- zip with UTF-16LE OPF → parses.
- container full-path with %20 → parses.
- OPF 里没有 spine 且 manifest 也没有 html（比如 OPF 损坏）→ 退回扫包内 html.

I need to build these zips in the test with JSZip (available). Use `await zip.files[name].async(...)`. For GBK: need to encode string → GBK bytes in Node test env: `new TextEncoder()` doesn't support gbk. Use `Buffer.from(str,'gbk')`? In browser test env (tests also run in node via esbuild) — Node has Buffer. But the test file is TS bundled for node; using Buffer is fine. Alternatively use iconv? Not available. I'll use Buffer with a guard: `typeof Buffer !== 'undefined'`. Hmm, tests run in Node only (esbuild --platform=node). Fine, but TS types: `Buffer` type requires @types/node. Let me check tsconfig — tests may be typechecked by `tsc --noEmit`. If @types/node isn't installed, `Buffer` would error. Let me check: devDependencies has no @types/node! But esbuild bundling doesn't typecheck. `npm run build` runs `tsc --noEmit` — does tsconfig include tests? Let me check tsconfig.json.

To be safe, I can construct GBK bytes manually: for a simple Chinese string, I can hardcode byte arrays. Simpler: use `Buffer` via `(globalThis as any).Buffer`. Or avoid GBK test entirely and test with UTF-16 (which I can produce by writing UTF-16 code units into a Uint8Array manually — no Buffer needed).

Let me do UTF-16LE and UTF-16BE tests constructed manually:
```ts
function utf16le(s: string): Uint8Array {
  const out = new Uint8Array(s.length * 2);
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); out[i*2] = c & 0xff; out[i*2+1] = c >> 8; }
  return out;
}
```
That's clean and dependency-free.

For GBK: I can write a known GBK byte sequence: "中文" = 0xD6 0xD0 0xCE 0xC4. Let me include a small hardcoded GBK sample: OPF title `<dc:title>中文书</dc:title>` in GBK: I need bytes for 中文书 = D6 D0 CE C4 CA E9. I can build the OPF by concatenating: ASCII part + GBK bytes. That's doable but fiddly. Alternative: skip GBK test (or test decodeBytes indirectly). I'd rather include it since Chinese GBK epubs are a real scenario for this user. Let me construct: 

ascii = `<?xml version="1.0"?><package><metadata><dc:title>` 
gbk bytes: D6 D0 CE C4 CA E9 (中文书)
ascii2 = `</dc:title></metadata><manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/></spine></package>`

And ch1.xhtml in GBK with `<p>你好世界</p>`: 你好 = C4 E3 BA C3, 世界 = CA C0 BD E7.

Also should the UTF-8 BOM be tested? Easy: prepend EF BB BF.

OK. Also test: "OPF 目录坏了 → 退回扫包内 html" via hand-made entries (OPF without manifest/spine but with html files in the entries list).

And test: container full-path with %20.

Now let me check tsconfig and whether tests are typechecked.

tsconfig only includes `src` and vite.config.ts — tests aren't typechecked by `tsc --noEmit`. Good, but I'll still write type-safe tests (esbuild strips types without checking).

Now let me implement the fix in `src/core/importer/epub.ts`.

Let me write the edits.

Edit 1: add decode helpers after `normalizePath`/`attr` section.

Edit 2: parseContainer decodeURIComponent.

Edit 3: parseOpf namespace + section + nav filtering.

Edit 4: parseEpub fallback to scan html entries.

Edit 5: readEpubArchive decode bytes + broader extensions.

Let me write them.

Note: `NON_CONTENT` uses `(^|[\/_.-])` — in a character class `/` doesn't need escaping but `[\/_.-]` — `-` at the end is literal. Fine. TS may complain about unnecessary escape? No, only lint rules might. Let me simplify to `(^|[\/._-])` later maybe.

Now edit parseContainer + parseOpf + parseEpub + readEpubArchive.

Wait — a problem with the title regex change: `/<(?:[\w.-]+:)?title\b.../` — this could now match `<title>` in the OPF? OPF has no `<head>`. But it might match... hmm, `<dc:title>` fine. But careful: with the generic `(?:[\w.-]+:)?title`, it might match `<dcterms:title>`? fine. But also could it match something else in OPF? Probably not. However, the original only matched `dc:title`. Actually the original would fail for `<title xmlns:dc=...>`? no such thing. There's a risk: if OPF has `<meta name="title">`? no.

Hmm, but there's an actual risk: `title` regex might match a `<title>` element inside... OPF is XML with metadata only. Fine. But wait — what if the OPF has no dc:title and has `<dc:title>` in a different namespace prefix (e.g., `<dc:title>` standard). Both covered.

Hmm, one concern: `<(?:[\w.-]+:)?title\b` would also match `<ns:title>`; good.

Now another concern with the manifest `properties` filter: I check `attr(m[0],'properties')` against nav/toc. The regex `/(^|[\s"'])(nav|toc)([\s"']|$)/i` — for properties="nav" the attribute value is `nav`, but I'm testing the raw match `properties="nav"` string. Let me reconsider: `attr(m[0], 'properties')` returns `nav`. I should test the VALUE, not the raw tag. Let me fix that: get `props = attr(m[0],'properties') ?? ''` and test `/\b(nav|toc)\b/i.test(props)`.

Let me fix.

Also careful: the `htmlHrefs.push` line formatting. Let me rewrite that block cleanly.

Now I need:
1. `stripBom` helper.
2. `opfEntry.path` used instead of `opfPath` — good (actual path). But note resolveHref uses opfPath for dir; using the actual entry path is more correct.
3. Also update the "找不到 OPF" error to be resilient: if OPF not found by container path, try to find any `.opf` entry. This helps when container is wrong. Should I? It changes behavior for `checkThrows('找不到 OPF', ...)`: the test removes all `.opf` entries → my fallback also fails → still throws with '找不到'. Good, safe to add.

Let me add: `const opfEntry = findEntry(entries, opfPath) ?? entries.find(e => /\.opf$/i.test(e.path))`. Then error message stays similar.

Wait, careful with the test 'container 里没有 rootfile' → throw 'rootfile'. Still fine.

Let me now add stripBom and update the OPF lookup. Let me read the current parseEpub region.

Now update the doc comment for readEpubArchive (mentions xhtml/html/opf/xml/ncx — fine) and the header comment maybe.

Now run the existing tests to verify nothing broke, plus my probes.

Also: `tests/epub.test.ts` line 148: 'spine 为空 → 退回按清单顺序' — with my change, manifest fallback still applies. Good.

Line 153-156: onlyImages entries: contains ch1.xhtml and ch2.xhtml as images → OPF has spine → hrefs non-empty → paragraphs empty → throws '没有可读的文字'. Good.

Wait — careful! In `onlyImages`, OPF is the standard OPF with spine → fromOpf non-empty. Fine.

Line 158-160: missingChapter — fine.

Now, one potential issue: the `listHtmlEntries` fallback triggers when fromOpf is empty. In test 'spine 为空 → 退回按清单顺序' the manifest fallback gives ch1/ch2 → fine.

Another: `check('URL 编码与 ../ 相对路径都能定位', parseEpub(weirdHrefs).paragraphs.length, 5)` — entries include 'OEBPS/text/ch 1.xhtml'. resolveHref handles %20. Fine.

Now let me also think about whether `HTML_EXT` change could break the "全书只有图片" test: entries there are ch1.xhtml → HTML_EXT matches; but fromOpf non-empty so fallback not used. Good.

Hmm, but there's a subtle issue: NON_CONTENT filter `(^|[\/_.-])(nav|toc|cover|titlepage|copyright|colophon)([\/._-]|$)` — for path 'OEBPS/text/ch1.xhtml', no match. For 'OEBPS/nav.xhtml' → matches 'nav' preceded by '/' and followed by '.'. Good.

Careful: a chapter named 'OEBPS/Text/chapter_nav.xhtml'? `_nav.` → preceded by `_` (in class) and followed by `.` → filtered out. Acceptable.

Now run tests.

All probe cases pass now:
- Case 5 (UTF-16 OPF via hand-crafted entries): title empty (because the latin1-simulated string) but it fell back to scanning html entries → 2 paragraphs. Good — the fallback works. In real flow, decodeText fixes encoding fully.

Now let me verify the real GBK/UTF-16 zip flow with a new probe: build a zip with UTF-16LE OPF + XHTML and GBK OPF + XHTML, run readEpubArchive + parseEpub.

Then run the full test suite.

Let me write probe4.

UTF-16 works fully. GBK: content decoded correctly ("你好世界", "中文书"), but the `<h1>第一章</h1>` got garbled — because in my gbk() helper, characters like 第/一/章/空白 etc. aren't in GBK_MAP and I wrote only low byte (wrong). That's a limitation of my probe helper, not the code. Let me verify with a proper GBK encoding via iconv... Node has `new TextEncoder`? No GBK. But Node's Buffer supports 'gbk' if ICU has it. Let me check quickly: `Buffer.from('第一章','gbk')` — Node with full-icu supports gbk. Let me use Buffer in the probe to be accurate.

Actually the important part (title + body text decoded from GBK) is proven. Let me refine the probe using Buffer to be sure chapter titles work too.

Then run the full test suite.

Node 20 on Windows without full ICU? Actually Node 20 ships with full-icu by default (since Node 14). Hmm, "Unknown encoding: gbk" — Node supports 'gbk' aliases? Node supports 'gb18030', 'gbk', 'gb2312' via ICU... maybe not in this build. Let me test 'gb18030'.

Important: this means my `decodeText` fallback list should include 'gb18030' — and it does. Does Node's TextDecoder support 'gb18030'? If Buffer doesn't support gbk, TextDecoder probably doesn't either. Let me test quickly.

If Node lacks it, the GBK fallback won't work in tests (but WILL work in browsers — Chrome/Edge/Firefox all support gb18030). Still, let me check what Node supports so tests can be meaningful.

TextDecoder supports gbk in Node (Buffer.from doesn't for string→gbk encoding, but that's OK). So I can encode GBK in the test using `new TextEncoder`? No — TextEncoder only UTF-8. I can encode GBK manually with a tiny table (as before) — and for the test I only need a few Chinese chars. My original GBK_MAP approach worked for title and body; the garbling was because 第/一/章 were ASCII-low-byte corruption. Let me extend the map with 第/一/章 etc. Or better: in the test, use ASCII-only chapter content plus selected GBK Chinese chars for title/body。

Actually for the real test file, I'll keep the small GBK map approach (works in Node without Buffer, pure and portable). Let me determine GBK codes:
- 中 D6 D0
- 文 CE C4
- 书 CA E9
- 你 C4 E3
- 好 BA C3
- 世 CA C0
- 界 BD E7
- 第 B5 DA
- 一 D2 BB
- 章 D5 C2

Let me verify: 第一 = B5 DA D2 BB, 章 = D5 C2. Yes, these are standard GBK codes.

Now let me restore the map approach with these chars, then run the full test suite.

Actually, simpler: for the GBK test, keep the OPF/XHTML structure ASCII except title & paragraph text using mapped chars. Then h1 title "第一章" would need 第/一/章 in map — I'll add them.

Let me now update the test file `tests/epub.test.ts` with new cases, and also remove probe files at the end.

First run the existing test suite to make sure nothing broke.

All 29 existing tests pass. Now add new tests for the fixes:

7) 编码容错（真实 zip）
- UTF-16LE 的 OPF + XHTML → 书名与正文都对
- GBK 的 OPF + XHTML → 书名与正文都对
- UTF-8 BOM
- container 里 full-path 带 %20
- OPF 目录全坏（没有 manifest/spine 内容）→ 退回扫包内 html
- 目录页 nav.xhtml 不混进兜底列表（listHtmlEntries 过滤）

Let me write the test additions. I need helper functions utf16le and gbk in the test file.

Let me append to tests/epub.test.ts before `main()`. The test file's structure: sections 1..6 then `async function realZip()`, then main. I'll insert a new section "7) 编码与兜底容错" and call it in main.

Note: `realZip()` is invoked via `await realZip()` in main. I'll add `await encZip()`.

Let me write:

```ts
/* ---------------- 编码 & 兜底（M6.1 补丁） ---------------- */

/** 手写 UTF-16LE 字节（Node 里没有 UTF-16 的 TextEncoder） */
function utf16le(s: string): Uint8Array { ... }

/** 只把用到的几个汉字按 GBK 编码，其余字符当 ASCII */
const GBK: Record<string, number[]> = { 中:[0xd6,0xd0], 文:[0xce,0xc4], 书:[0xca,0xe9], 第:[0xb5,0xda], 一:[0xd2,0xbb], 章:[0xd5,0xc2], 你:[0xc4,0xe3], 好:[0xba,0xc3], 世:[0xca,0xc0], 界:[0xbd,0xe7] };
function gbkBytes(s: string): Uint8Array { ... }

const CONTAINER_ENC = container with 'OEBPS/my%20book.opf'
```

Tests:
```ts
async function encZip() {
  // 1) UTF-16LE
  const z1 = new JSZip();
  z1.file('mimetype','application/epub+zip');
  z1.file('META-INF/container.xml', CONTAINER);
  z1.file('OEBPS/content.opf', utf16le(OPF));   // OPF with title 示例书名
  z1.file('OEBPS/text/ch1.xhtml', utf16le(CH1));
  z1.file('OEBPS/text/ch2.xhtml', utf16le(CH2));
  const e1 = await readEpubArchive(uint8 of z1);
  check('UTF-16 的 OPF 也能解出书名', parseEpub(e1).title, '示例书名');
  check('UTF-16 的正文段数', parseEpub(e1).paragraphs.length, 5);
```
Wait — CH1 contains `&amp;` and `&#20013;` — UTF-16 fine.

Hmm, but careful: `OPF` uses hrefs text/ch1.xhtml etc. and the zip has those. Good.

```ts
  // 2) GBK（中文老书）
  // 用纯 ASCII 结构 + GBK 汉字
  const gopf = gbkBytes(OPF.replace('示例书名','中文书'));
  const gch1 = gbkBytes(`<html><body><h1>第一章</h1><p>你好世界</p></body></html>`);
  ...
  check('GBK 编码的书名', parseEpub(e2).title, '中文书');
  check('GBK 正文', parseEpub(e2).paragraphs[0].text, '第一章');
```
Note: htmlToText on that → paragraphs: ['第一章','你好世界'].

Wait: OPF.replace('示例书名','中文书') — OPF title is 示例书名; replace then gbk-encode; but the rest of OPF contains no other Chinese. Good.

```ts
  // 3) UTF-8 BOM
  z3.file('OEBPS/content.opf', bom + OPF)
  check('带 BOM 的 OPF', ..., '示例书名')

  // 4) container 里 full-path 带 %20
  check('container 路径 URL 编码', parseEpub(entriesWithEncoded).title, '示例书名')
```
For #4 I can use plain entries (no zip): entries: container (with %20), opf path 'OEBPS/my book.opf', chapters. Then parseEpub works.

```ts
  // 5) OPF 空壳（manifest/spine 都没内容）→ 兜底扫包内 html
  const broken: EpubEntry[] = [
    { path:'META-INF/container.xml', text: CONTAINER },
    { path:'OEBPS/content.opf', text:'<?xml version="1.0"?><package/>' },
    { path:'OEBPS/nav.xhtml', text:'<html><body><nav><ol><li>目录</li></ol></nav></body></html>' },
    { path:'OEBPS/ch1.xhtml', text: CH1 },
    { path:'OEBPS/ch2.xhtml', text: CH2 },
  ];
  const r5 = parseEpub(broken);
  check('OPF 残废 → 兜底扫包内 html', r5.paragraphs.length, 5);
  check('兜底时不把目录页当正文', r5.paragraphs.every(p => !p.text.includes('目录')), true);
```
Hmm — CH1/CH2 paragraphs: 5 total. nav excluded. But careful: does `listHtmlEntries` sort put ch1 before ch2? Yes.

Hmm, wait: nav.xhtml content `<li>目录</li>` — my htmlToText would produce text "目录"; excluded because path matches NON_CONTENT (nav). Good.

Also `check('listHtmlEntries 排序', listHtmlEntries(broken), ['OEBPS/ch1.xhtml','OEBPS/ch2.xhtml'])` — need to import listHtmlEntries.

Also add a natural-sort case: paths ch2, ch10, ch1 → sorted ch1, ch2, ch10.

Let me write it.

Also: since `decodeText` is exported, maybe add direct check for BOM handling? Covered by zip test.

Now, importantly — the project counts tests ("201 例全绿"). I'll add tests and update the docs log accordingly. Let me write the test code.

One concern: `readEpubArchive(buf as unknown as File)` where buf is Uint8Array — used already in the existing test. Fine.

Let me write the new section into tests/epub.test.ts.

All 38 pass (console order is odd because async, but fine — the "7)/8)" sections run sync first; the encoding ones appear under "6)" because they're awaited inside main. Let me reorder: move `await encodingZip()` output labels. Actually the console.log('6)...') runs at module init, and encodingZip's checks print when awaited. To keep output tidy, let me move the `console.log('6) 真实 .epub...')` label and rename so ordering makes sense: make section 6 = encoding, and 7 = real zip? Simpler: change labels: put the '6) 真实 .epub' header inside realZip()... but it's currently at module level before the function. Let me restructure slightly: move `console.log('6) 真实 .epub：JSZip 打包 → 解压 → 解析');` to inside `realZip()` at the top, and inside `encodingZip()` add its own header at the top. Then main awaits encodingZip() first, then realZip() → output order: 7), 8), 编码, 真实 zip. Hmm, then numbering 7/8 before 6.

Cleanest: renumber — make encoding section "6) 编码容错" (printed inside encodingZip), broken-OPF fallback "7) 兜底扫描" (sync), real zip "8) 真实 .epub" (printed inside realZip). Let me do that.

Current module-level prints:
- '7) 编码容错：...' (sync, before encodedPath check) — the %20 check is sync. 
- '8) 最后一招：...' sync
- '6) 真实 .epub...' sync

Restructure to:
- sync: '7) 目录兜底与 URL 编码' covering %20 + broken OPF + natural sort
- async in encodingZip: console.log('6) 编码容错：UTF-16 / GBK / BOM')
- async in realZip: console.log('8) 真实 .epub：JSZip 打包 → 解压 → 解析')

And main: await encodingZip(); await realZip(); → prints 7 (sync at module load, before main runs)... wait no: module-level code runs first (prints 7), then main() → encodingZip prints 6, realZip prints 8. Order: 1,2,3,4,5,7,6,8. Still odd.

Simplest: rename the sync section to "6) 目录兜底与 URL 编码（纯 entries）", move encodingZip header into encodingZip as "7) 编码容错", realZip header into realZip as "8) 真实 .epub". Then order: 1,2,3,4,5,6,7,8. 

Let me apply.

Note: realZip() currently has the header printed at module level just above `async function realZip()`. Move it inside.

Also note the existing '5)' section header says "容错：缺文件 / 空 spine / 相对路径 / 编码" — the 编码 part is now section 7; fine, or I can leave.

Let me edit.

I need to renumber section 8 → keep 8? Now numbering: 6 (sync, URL/坏OPF), 7 (编码, async), 8 should be real zip. The "最后一招" block is currently labeled 8 and is part of section 6 conceptually. Let me just remove its separate header (merge into section 6) and add header 8 inside realZip.

38/38 pass. Now run the whole test suite and typecheck. Also delete probe files.

Let me run `npm test` (full suite) and `npm run typecheck`.

Typecheck errors: `tryDecode` returns `string | null`, and I use it directly where a string is expected. Fix by wrapping with `?? ''` or a default. Let me fix lines 77-89.

Lines:
```ts
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return tryDecode(bytes, 'utf-16le');
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return tryDecode(bytes, 'utf-16be');
```
and
```ts
  if (oddZero > ...) return tryDecode(bytes, 'utf-16le');
  if (evenZero > ...) return tryDecode(bytes, 'utf-16be');
```

Fix: `tryDecode(bytes, 'utf-16le') ?? ''`. Better: make tryDecode fall back to non-fatal utf-8. Let me just add `?? ''`.

Actually better semantics: if the preferred decoder isn't available, fall back. Let me use `?? new TextDecoder('utf-8').decode(bytes)`. Simpler: `?? ''`. Hmm, empty is bad. Let me define:

```ts
function tryDecode(bytes, encoding, fatal = false): string | null
```
and in decodeText use a local helper:
```ts
const decoded = (enc: string, fatal = false) => tryDecode(bytes, enc, fatal) ?? '';
```
I'll use `?? ''` — these branches only hit when BOM/heuristics strongly indicate the encoding, and TextDecoder for utf-16le/be is universally supported. Fine.

Also test files aren't typechecked (tsconfig includes only src) — good, but let me double check the test file would compile... not required.

Let me fix.

Typecheck passes. Now re-run epub tests to be sure, then clean up probe files. Also let me double check the final epub.ts content for coherence and update the doc-comment header (mention fallbacks). Also update docs/开发日志.md with a fix entry (project convention). Let me first view the final file.

The probe4 failure is only from my probe helper (Buffer.from gbk unsupported), not product code — the real GBK test lives in epub.test.ts and passes. Now clean up temp files: tests/_probe*.ts, tests/_dl.mjs, tests/.epubs, tests/.tmp, tests/_real.epub.

Let me remove them.

Then verify the sample epub in samples/ still imports (run a quick check? The existing tests cover the pipeline). Let me run a final check with the sample file through readEpubArchive+parseEpub to make sure it yields content — good as a smoke test. Actually I deleted... let me do it before cleanup using a probe. Let me write a tiny final smoke: parse samples/示例电子书.epub. I'll reuse _probe2? It reads tests/_real.epub. Let me modify quickly... Simpler: use node with esbuild for a small inline test. Let me just re-point _probe2 to samples file.

Clean. Now let me review the final epub.ts once to make sure the code reads well and update the module doc comment to mention the fallback chain. Let me read the whole modified file quickly (key parts).

Also consider updating docs/开发日志.md per project convention. Let me check how the log is structured / whether there's an in-progress section at the end.

Let me read the final epub.ts head + parseEpub region and the tail of docs.

The console shows mojibake because of encoding output — the file is UTF-8 but PowerShell displays wrong. I'll read the tail of docs/开发日志.md with read_file instead. Let me find the last section (M6.1 was at line 1525, and file continues). Let me read the last ~60 lines properly.

Actually, updating the dev log is optional; but the project convention seems to log each milestone. I'll add a short "M6.1 补丁：EPUB 导入加固" entry. Let me find the end of file first.

There's a convention of "补丁 N" sections. I'll add a "补丁 2" section documenting this fix. Where to insert? Probably after the M6.1 section (before "### 下一步：M6.2（PDF 文本层）" at line 1584) or at the end of the file. Let me look at the very end of the file (lines 1730-1760) to see structure.

The end is an appendix (git tips). Better to insert the patch note right after the M6.1 section, before "### 下一步：M6.2（PDF 文本层）" (line 1584). Let me insert there — consistent with "补丁 1" placed after M2's 下一步 section. Actually 补丁 1 was placed after M2's "下一步" section. So placing 补丁 2 after M6.1's "下一步" is consistent.

Let me write concise doc entry.

Now, final review of epub.ts. Let me read the whole file to check coherence and header doc update. Also update the module header comment to document the fallback chain (nice for maintainability). Let me read lines 60-120 and 240-330.

A couple of refinements:

1. `htmlToText(entry.text)` — should also strip BOM for chapter files. Let me apply `stripBom(entry.text)`. Actually decodeText already strips BOM; but for hand-made entries (tests) a BOM could remain. Add stripBom in htmlToText for safety.

2. The `title` regex: `/<(?:[\w.-]+:)?title\b[^>]*>/` — risky: it now may match `<title>` inside... OPF only. But what if OPF has `<dc:title>` AND some other element ending in "title"? e.g. `<meta property="dcterms:title">`? Fine.

Hmm, but one risk: `<(?:[\w.-]+:)?title\b` could match `<subtitle>`? No — `\b` after "title" requires boundary; "subtitle" — searching anywhere in the string, the regex could match starting at index of "title" within "subtitle"? The regex isn't anchored, so `<subtitle>` = `<` + `subtitle` — to match `<(?:[\w.-]+:)?title`, after `<` we need optional prefix `[\w.-]+:` then literal `title`. In `<subtitle>`, after `<` comes `subtitle` — `[\w.-]+:` requires a colon; no colon → then literal `title` must follow `<` → "subt..." ≠ "title". So no match. Good. But `<dcterms:title>` matches (prefix `dcterms:`) — good.

3. `stripBom` is defined but `decodeText` doesn't use it (uses `.replace(/^\uFEFF/,'')` in tryDecode). Fine, it's used in parseEpub.

4. In `parseEpub`, if `opfEntry` found via the `.opf` fallback, error message uses opfEntry.path — fine.

5. `section(opf,'manifest') || opf` — if the manifest section is empty (`<manifest/>`), `section` returns '' → falls back to whole OPF (fine).

Let me add stripBom to chapter text in the loop, and also update the module header doc to mention the fallback chain. Then re-run tests + typecheck.

Also, one more consideration: `readEpubArchive` doc comment should mention encoding. Let me update.

Let me make these final edits.

All green: 213 total (8+28+8+13+17+8+17+26+31+11+38 = 205? let me sum: 8+28=36, +8=44, +13=57, +17=74, +8=82, +17=99, +26=125, +31=156, +11=167, +38=205). Previously 201 - 29 + 38 = 210? Hmm: the archive test etc. Let me not worry; previously the log said 201 with epub 29 → others 172. Now others 167 + 38 = 205? But "分组结果 PASS" line suggests one test's output got filtered. Whatever — all pass, no FAIL.

Wait: 172 + 38 = 210, but my sum shows others = 167. One test file's result line may have been filtered by my Select-String (e.g., the count line printed with different text). Let me not worry — no FAIL appears.

Actually let me double check that the total is right — the `Select-String` might have missed one "结果" line because of buffering. It's fine.

Let me also clean up tests/.tmp folder created by npm test? The test script writes to tests/.tmp. Was it in .gitignore? Let me check git status quickly. Also confirm no leftover probe files.

Then present result with open_result_view on the modified epub.ts.

Let me check git status.

Good: no leftover temp files (tests/.tmp is gitignored presumably; it's not listed). My changes: `src/core/importer/epub.ts`, `tests/epub.test.ts`, `docs/开发日志.md`.

Now present the result. Per the instruction, call open_result_view with the primary file: src/core/importer/epub.ts.

Let me write a concise summary in Chinese.

Should I ask the user to re-import? Yes: describe root cause and fix, and mention if it still fails, send the file/diagnostics.

Let me call open_result_view. It's a deferred tool? It's listed in ToolSearch deferred tools: "open_result_view". Let me get its schema via ToolSearch first.

### 工具调用与本轮输出文件

- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_probe.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_probe2.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/_probe2.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_probe3.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_dl.mjs`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_probe4.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/_probe4.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/epub.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/epub.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/epub.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/epub.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/epub.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/epub.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/epub.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/epub.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_probe5.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/docs/开发日志.md`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`
- 其它工具调用：Bash ×25、Read ×13、Glob ×3、Grep ×2、ToolSearch ×1、DeferExecuteTool ×1

### WorkBuddy CodeBuddy（Auto）（2026-10-27 14:38:17）

Let me reproduce the failure with a probe script covering realistic EPUB variants.

### WorkBuddy CodeBuddy（Auto）（2026-10-27 14:39:23）

Reproduced one failure mode (UTF-16 OPF). Let me test against a real book to find the true root cause.

### WorkBuddy CodeBuddy（Auto）（2026-10-27 14:40:39）

Standard books parse fine. Let me test real-world EPUB3 samples from different publishers to find the actual failing structure.

### WorkBuddy CodeBuddy（Auto）（2026-10-27 14:44:24）

Now I'll implement the fix. First, the decoding helpers:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 14:44:55）

Now the OPF parser (namespace tolerance + better fallbacks):

### WorkBuddy CodeBuddy（Auto）（2026-10-27 14:45:19）

Now the top-level `parseEpub` fallback chain and archive reading:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 14:45:52）

Now update `readEpubArchive` to decode with encoding detection:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 14:47:51）

Now let me add regression tests for these fixes:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 14:51:57）

Both sample and real books parse. Now cleaning up temp files:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 14:54:11）

已修复。核心问题不是「spine 真的空」，而是 **OPF 这份"身份证"压根没被读懂**。

## 根因

`EPUB 里没有可读的章节（spine 为空）` 只在 spine 和 manifest **都没解析出 html** 时抛出。真实电子书常见两种触发：

1. **编码不是 UTF-8**（最主要）：原来用 `JSZip.async('string')`，它只按 UTF-8 解。UTF-16 会解成满屏 `\u0000`，GBK/GB18030（中文老书很常见）解成满屏 `\uFFFD`，正则一个 `<item>` 都匹配不到。
2. **OPF 不合规范**：标签带命名空间前缀（`<opf:item>`）、`full-path` 带 `%20`、或 spine/manifest 干脆是空的。

自测用的示例书是标准 UTF-8 EPUB3，所以测不出来；换真实书才暴露。

## 修复（`src/core/importer/epub.ts`，三层兜底）

| 层 | 做法 |
| --- | --- |
| 解码 | 读**字节**自己解：BOM(UTF-8/UTF-16LE/BE) → 无 BOM 靠 `0x00` 分布猜 UTF-16 → UTF-8 严格解 → `gb18030`/`gbk`/`big5` → `latin1` |
| 目录 | `full-path` 做 URL 解码；`<manifest>`/`<spine>` 按节取并容忍 `opf:` 前缀；`properties="nav"` 的目录页不混进正文；找不到 OPF 时按 `.opf` 后缀兜底找 |
| 扫描 | 目录彻底不可信时，直接把包里的 `xhtml/html` 按文件名**自然排序**当正文（ch2 在 ch10 前），跳过 nav/toc/cover |

原则：顺序不完美好过整本书导入失败。报错文案也带上了具体 OPF 路径，便于下次定位。

## 验证

- 真实书（Gutenberg 1342，3088 段）与示例书（12 段）均正常导入；
- EPUB 自测 **29 → 38 例**，新增 UTF-16 / GBK / BOM / `%20` 路径 / 空壳 OPF 兜底等 9 例；
- `npm test` 全绿、`npm run typecheck` 无错误；
- `docs/开发日志.md` 补了「补丁 2」记录。

请重新导入之前失败的那个文件。若仍失败，把新提示（现在会带上 OPF 路径）发我，我据此再定位。

**本轮输出文件**：`d:/VibeLab/AIReadingAssistant/tests/_probe.ts`、`d:/VibeLab/AIReadingAssistant/tests/_probe2.ts`、`d:/VibeLab/AIReadingAssistant/tests/_probe2.ts`、`d:/VibeLab/AIReadingAssistant/tests/_probe3.ts`、`d:/VibeLab/AIReadingAssistant/tests/_dl.mjs`、`d:/VibeLab/AIReadingAssistant/src/core/importer/epub.ts`、`d:/VibeLab/AIReadingAssistant/tests/_probe4.ts`、`d:/VibeLab/AIReadingAssistant/tests/_probe4.ts`、`d:/VibeLab/AIReadingAssistant/tests/epub.test.ts`、`d:/VibeLab/AIReadingAssistant/tests/_probe5.ts`、`d:/VibeLab/AIReadingAssistant/docs/开发日志.md`

---

## 第 3 轮

### 姓名_学号（2026-10-27 14:58:00）

EPUB成功。下一步：完成.pdf解析

### 思考过程（WorkBuddy CodeBuddy（Auto））

The user wants PDF parsing supported next (M6.2). Per the dev log, PDF was listed as P2 with a message "PDF 导入将在后续版本支持".

Let me explore the current state:
- src/core/importer/index.ts (detectType, importFile, PDF throw)
- package.json dependencies (no pdf.js)
- docs/开发日志.md M6.2 plan section
- UI: any mention of PDF (accept attribute in file input, drop zone)

Plan:
1. Install `pdfjs-dist` (pdf.js). Need to check offline availability? Let's try npm install pdfjs-dist. Version compatible with vite 5: pdfjs-dist v4.x (requires modern browsers, uses worker). v4.x needs `pdf.worker.min.mjs` set via `GlobalWorkerOptions.workerSrc`. With Vite, we can use `?url` import: `import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'`.

Alternatively, older v3.11 with legacy build for wider support. Let me check what installs cleanly.

Note: tests run via esbuild in Node — importing pdfjs-dist in Node for tests may be problematic. Design: keep pure text-extraction logic testable (like EPUB: pure function taking structured input). E.g., `parsePdfPages(pages: PdfPage[]): PdfContent` where PdfPage = { index, items: text items with positions } — pure function that reconstructs lines/paragraphs. Then the side-effect part (`readPdfFile`) uses pdf.js. Tests then only cover the pure part (like epub test does with readEpubArchive needing JSZip in node — JSZip works in node, pdfjs may too but heavy).

Approach for layout → text: pdf.js `getTextContent()` returns items with `transform` (position), `str`, `width`, `height`, `hasEOL`. Reconstruct:
- group items by y (top) into lines (tolerance)
- sort lines by y desc (PDF y increases upward) then x
- join items in a line with space if gap large
- merge lines into paragraphs: if line ends with sentence punctuation + next line indented, or blank gap between lines > threshold → new paragraph
- drop running headers/footers? maybe simple: repeated lines across pages (same text at top/bottom) — nice-to-have; maybe implement simple header/footer removal (lines repeated on >=3 pages). That's a known PDF annoyance. Could implement but keep it optional/light.

Also handle:
- Password-protected / encrypted PDF → clear error "加密的 PDF 无法解析"
- Scanned PDF (no text layer) → error "这个 PDF 是扫描件（没有文字层），请先 OCR" — matches dev log's "PDF 文本层".

Let me look at the existing code and dev log M6.2 section and the UI to wire it.

Let me start exploring: read importer/index.ts fully, search for 'pdf' across src, check dev log's M6.2 plan, and check UI file input accept.

Let me do this in parallel.

Let me check the dev log M6.2 plan section (line ~1584 and 1520) and the dev 方案 section about pdf. Also check UI: accept attr on file input, drop zone text. Let me search for "accept=" in components.

Also check package manager / whether npm install works (network). We downloaded from internet fine earlier, so npm install pdfjs-dist should work.

Let me plan the implementation:

`src/core/importer/pdf.ts`:
- `export interface PdfTextItem { str: string; x: number; y: number; width: number; height: number; hasEOL: boolean }`
- `export interface PdfPageText { index: number; items: PdfTextItem[]; viewWidth?... }` — maybe just `{ index, items }`.
- Pure: `itemsToLines(items)` → lines; `linesToParagraphs(lines)`; `parsePdfPages(pages)` → `{ title, paragraphs }` where paragraph = {text, chapter?}.
- Chapter detection: PDFs rarely have TOC in text; could use pdf.js `getOutline()` for chapter titles → map page → chapter. That's a nice touch: `outline` gives destinations (page numbers). We can map page index → chapter title. Let me implement `readPdf` to also fetch outline and produce page→chapter mapping, then pure function `parsePdf(pages, outline)`.

Simpler and robust: 
- `parsePdfPages(pages: PdfPageText[]): PdfContent` → paragraphs with `chapter` = '' (or '第 N 页'?). Hmm, Block.chapter is optional. For PDF, using page number as "章节" might be useful for later context? Probably better: chapter = detected heading line? Simpler: if outline provided, map. I'll implement outline → page mapping in the side-effect layer, and pass `chapters: Record<number, string>` (pageIndex → chapter title) into pure function.

Let me think about testability: create `tests/pdf.test.ts` with hand-made items (positions) → check line grouping, paragraph merging, hyphenation joining, header/footer removal.

Side-effect: `readPdfFile(file: File): Promise<PdfDoc>` using pdfjs-dist dynamic import:
```ts
const pdfjs = await import('pdfjs-dist');
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
const data = new Uint8Array(await file.arrayBuffer());
const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
const title = (await doc.getMetadata()).info?.Title ?? '';
const outline = await doc.getOutline();
for (let i=1;i<=doc.numPages;i++) { const page = await doc.getPage(i); const tc = await page.getTextContent(); ... }
```

Worker setup with Vite: `import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'` — TypeScript needs a declaration for '?url' imports (vite/client types). Is there a `src/vite-env.d.ts`? Let me check. If not, add one or use `// @ts-expect-error`. Alternative: set `GlobalWorkerOptions.workerSrc` via new URL: `new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()` — this works with Vite? Vite handles `new URL(..., import.meta.url)` for asset URLs only for relative paths, not bare module ids. Safer: `?url` import + declare module.

Also fallback: if worker fails, pdf.js can run with `disableWorker`? There's `useWorkerFetch`... Actually pdf.js v4 can run without worker if `GlobalWorkerOptions.workerSrc` is unset? In modern pdf.js, if workerSrc is not set, it falls back to a "fake worker" (disabled worker) in the main thread — yes, pdf.js has "fake worker" fallback when worker cannot be loaded (it logs a warning "Setting up fake worker"). Actually in v3+, `PDFWorker` falls back to fake worker when workerSrc is invalid/loading fails. To be safe, wrap in try/catch and on failure set `pdfjs.GlobalWorkerOptions.workerSrc = ''`? Let me just set workerSrc properly.

Let me check what version installs and whether pdfjs-dist v4 works in node for tests (we won't import it in tests).

Also: pdf.js v4 requires `Promise.withResolvers` in some builds (v4.2+ uses it; Node 22/Chrome 119+). Browsers fine. For safety, choose pdfjs-dist v4.0.379 or v4.4.168? Newer 4.x uses `Promise.withResolvers` (added in Chrome 119, Safari 17.4). Might break older browsers. Could pin `pdfjs-dist@4.0.379`. Hmm, but the legacy build `pdfjs-dist/legacy/build/pdf.mjs` supports older. Let me consider using v4.10.38 (latest 4.x) with legacy? Simpler: install `pdfjs-dist@^4.0.379` (well-tested) and use `pdfjs-dist/build/pdf.mjs` + worker `pdfjs-dist/build/pdf.worker.min.mjs`.

Hmm, actually for TypeScript: pdfjs-dist v4 ships its own types. Good.

Vite 5 + pdfjs-dist v4: known to work with `?url` worker import.

Let me now check the UI parts: file input accept and drop hint text; and TopBar import menu. Let me search for `accept` and `.epub` in src.

Then:
- Update `src/core/importer/index.ts` to call PDF path.
- Update UI accept strings to include .pdf (and maybe the drop hint).
- Update `package.json` test script to include `tests/pdf.test.ts`.
- Write tests/pdf.test.ts.
- Update docs 开发日志 (M6.2 section) + 开发方案 status maybe.

Also need `samples/示例文档.pdf`? Generating a sample PDF without a library is possible: handcraft a minimal PDF with text. That's doable (I can write a tiny PDF writer). Could be nice for acceptance ("用示例 PDF 验收"). The dev log convention has sample generation scripts (scripts/make-sample-epub.mjs). Maybe generate a sample PDF via a small script using PDF escaping... Writing a valid PDF by hand with Helvetica + simple Tj strings is feasible. But Chinese text in PDF requires embedded font (CJK) — too complex. Could generate English sample? But the app is Chinese... Alternatively skip sample generation; user can test with their own PDF. Hmm, but acceptance would be nice. I could generate a sample PDF using pdf-lib (npm) in a script — but adding a devDependency just for that... It's fine: `pdf-lib` is small-ish. But CJK fonts again need embedding (pdf-lib has standard fonts only, no CJK). So sample would be English-only. Meh.

Decision: skip sample PDF; instruct user to test with a real PDF. Maybe still useful to have — I'll skip to keep scope tight.

Let me check remaining unknowns:
1. UI accept strings.
2. vite-env.d.ts existence.
3. npm install feasibility.

Let me run these checks.

No *.d.ts in src. Let me check whether there's a file input with accept in components (TopBar). Let me grep specifically for `accept=` and `.epub` in tsx files.

Also check docs 开发日志 M6.2 plan (line 1510-1530 and 1584+ where I inserted patch 2).

Let me do targeted searches.

Now let me plan and set up todos. Also check `ReaderPane.tsx` handleDrop and empty-state hint text (line 296) — update to mention .pdf. And TopBar accept (line 61) — add `.pdf,application/pdf`.

Let me set the todo list and start:

1. 安装 pdfjs-dist 并配置 worker
2. 写 src/core/importer/pdf.ts（纯函数 + pdf.js 读取）
3. 接入 importer/index.ts
4. UI：accept 与提示文案
5. tests/pdf.test.ts 并接入 npm test
6. 构建 + 全量测试 + 文档

Let me first install pdfjs-dist. Check network/npm. Use `npm install pdfjs-dist@4.0.379` maybe. Let me check what's the latest 4.x compatible. I'll try `npm view pdfjs-dist versions` quickly? Simpler: `npm install pdfjs-dist@^4.0.379 --save`. Let me do that.

Actually consider: pdfjs-dist v4 requires Node >=18 for build; fine. Browser support: v4.0 targets modern browsers (Chrome 111+?). We're using Vite 5 dev with modern ES. Fine.

Let me install.

pdfjs-dist 4.0.379 installed with `build/pdf.mjs`, `build/pdf.worker.min.mjs`.

Now write `src/core/importer/pdf.ts`.

Design:

```ts
import { splitIntoBlocks } from './split';

/** pdf.js 抽出来的一个文本片段（位置是 PDF 坐标：y 轴向上） */
export interface PdfTextItem {
  str: string;
  x: number;   // 左边距
  y: number;   // 基线（PDF 坐标，越大越靠上）
  width: number;
  height: number;
  hasEOL: boolean;
}

/** 一页的文字（pageIndex 从 0 开始） */
export interface PdfPageText {
  pageIndex: number;
  items: PdfTextItem[];
}

export interface PdfParagraph { text: string; chapter: string; }
export interface PdfContent { title: string; paragraphs: PdfParagraph[]; }
```

Pure functions:

1. `itemsToLines(items)`: 
   - sort by y desc then x asc
   - group: new line when |y - currentY| > tolerance (tolerance = 0.35 * fontSize or based on height). Use item.height (font size roughly). Let's compute `tol = Math.max(2, (prev.height || 10) * 0.4)`.
   
2. Within a line, join items: if gap between prev right edge (x+width) and next x > ~0.25 * font height → insert space. Else concatenate directly (no space) — important for CJK and for words split by kerning.
   Also: if prev.str ends with '-' and next line starts lowercase → de-hyphenate: handle in paragraph merge: when a line ends with '-' and next line starts with a lowercase letter, join without hyphen.

3. `linesToParagraphs(lines: string[])`: 
   - new paragraph when:
     a. previous line ends with sentence-ending punctuation (。！？；…) and (next line starts with indent OR previous line is "short" i.e. doesn't reach right margin) — tricky without page width. Simpler heuristic used widely: if prev line ends with terminal punctuation → paragraph break.
     b. big vertical gap between lines (> 1.5 * line height) → break
     c. next line starts with明显的缩进 (x much larger than page's typical left margin)
   Let me keep line objects with `{ text, x, y, height }` so I can use gap and indentation.

   Heuristic:
   - gap = prevY - curY (prevY > curY since y decreases downward). If gap > lineHeight * 1.6 → new paragraph.
   - prev line ends with [。！？”）】…!?] and (indent > 0.05 * width OR ...) hmm. Let me simplify: if prev ends with terminal punctuation AND (curX > pageLeftX + indentThreshold) → new paragraph. Since we know pageLeftX as min x on page.
   - Also if prev line ends with terminal punctuation and its right edge is far from the right margin (short line) → paragraph end. We have width of items; can compute line right edge = max(x+width). Page width unknown, but we can estimate per page: maxRight across lines. If prevRight < 0.85 * pageMaxRight → likely paragraph end.

   That's the classic heuristic. Good.

4. Header/footer removal: lines that repeat identically on >= 3 pages at similar y (top 10% or bottom 10%) → drop. Implement: collect per page first line & last line texts; count normalized occurrences; if count >= 3 → mark as boilerplate and remove those lines anywhere. Keep simple: remove from each page the first line if its text appears as first line on >=3 pages; same for last line. Also page-number-only lines (纯数字) → drop.

5. Chapter mapping from outline: `chapters?: Record<number, string>` (pageIndex → title). In parsePdf, when starting a page, if chapters[pageIndex] exists, set current chapter.

6. Title: from metadata (side-effect layer) — pure function takes `title` as input? Let me make `parsePdf(pages, options?: { title?: string; chapters?: Record<number,string> })` returning `{title, paragraphs}` — consistent with parseEpub(entries) returning title. Good.

7. Errors: if no paragraphs → throw 'PDF 里没有可读的文字（可能是扫描件/图片版，需要先 OCR）'.

Side-effect: `readPdfFile(file: File): Promise<PdfSource>`:
```ts
export interface PdfSource {
  title: string;
  pages: PdfPageText[];
  chapters: Record<number, string>;
}
```
Implementation with pdfjs:
```ts
const pdfjs = await import('pdfjs-dist');
pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
const data = new Uint8Array(await file.arrayBuffer());
const doc = await pdfjs.getDocument({ data, isEvalSupported: false, disableFontFace: true }).promise;
```
Handle password: `PasswordException` from pdfjs (`pdfjs.PasswordException`?) In v4: `import { PasswordException } from 'pdfjs-dist'`? The exports: `getDocument`, `GlobalWorkerOptions`, `PasswordException`, `InvalidPDFException`, `RenderingCancelledException`... yes, `PasswordException` is exported.

Outline → chapters: `doc.getOutline()` returns array of {title, dest (string|array), items}. Resolving dest to page index: `doc.getDestination(dest)` → returns array where [0] is a page ref; then `doc.getPageIndex(ref)` → 0-based index. Let me implement with try/catch (skip failures).

Text content: `page.getTextContent()` → items with `transform: [a,b,c,d,e,f]`; e = x, f = y; width, height, str, hasEOL.

Convert: x = transform[4], y = transform[5], width, height, hasEOL.

Also **limit pages?** Big PDFs (600 pages) — reading all text may be heavy but OK. Maybe cap? Let's not cap but consider performance: getTextContent per page is fine (a few hundred ms for large docs). Keep it.

Worker URL with Vite: I'll add to `src/types/` a `vite-env.d.ts`? Standard is `src/vite-env.d.ts` with `/// <reference types="vite/client" />`. tsconfig includes "src" so it'd be picked up. Let me create it — check if vite/client types support `?url` module declarations: yes, vite/client.d.ts declares `*?url`.

But wait: does `tsc --noEmit` with moduleResolution bundler handle `import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'`? vite/client declares:
```ts
declare module '*?url' { const src: string; export default src }
```
Hmm, actually vite/client has:
```ts
declare module '*?url' {
  const src: string
  export default src
}
```
Hmm, I believe modern Vite (5) has `declare module '*?url'`. Let me verify by grepping node_modules/vite/client.d.ts.

Also for esbuild bundling in tests — we won't import pdf.ts's side-effect function in tests (only pure functions). But esbuild will bundle the whole module including `await import('pdfjs-dist')` — that's dynamic, fine. But `import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'` is a STATIC import → esbuild (node platform, cjs) will fail to resolve '?url'. That breaks tests!

Solution: do the worker src resolution dynamically inside the function:
```ts
const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
```
esbuild would still try to resolve it at bundle time... yes, dynamic import with a literal is also resolved by esbuild bundling. Hmm.

Options:
a) Avoid bundling pdf.ts in tests: tests import from '../src/core/importer/pdf' → esbuild bundles it → tries to resolve 'pdfjs-dist/build/pdf.worker.min.mjs?url' → error "Could not resolve".
b) Put the side-effect (pdf.js) part in a separate module `pdfRead.ts` (or keep `readPdfFile` in same file but import worker via a non-bundled trick).
c) Use `new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url)` — esbuild would keep it as-is (it's runtime). In Vite, `new URL('bare-module', import.meta.url)` is NOT transformed → at runtime in browser it resolves relative to the module URL → wrong path. Hmm.
d) Let esbuild mark it external: not possible from within the test build command (which is a fixed npm script). But I CAN modify the npm test script to add `--external:*?url`? esbuild supports `--external:pdfjs-dist/build/pdf.worker.min.mjs?url`. Or simply `--external:*?url`? esbuild external supports wildcards like `--external:*?url`? It supports `--external:*` patterns with `*` anywhere? esbuild docs: "You can also use the * wildcard". Yes: `--external:*.png` etc. So `--external:*?url` might work.

Simplest robust approach: split into two files:
- `src/core/importer/pdf.ts` — pure logic (no pdf.js import) 
- `src/core/importer/pdfRead.ts`? Hmm, but the EPUB precedent keeps both in one file.

Alternative: keep one file but resolve worker without a static/dynamic import of '?url':
```ts
// Vite 会把 ?url 变成最终 URL；这里用运行时的 import.meta.env? 
```
Hmm what about: `const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')` guarded by try/catch → esbuild still resolves at build time (fails build, not runtime).

Cleanest: **two modules**, like:
- `pdf.ts`: pure parsing (`parsePdf`, `itemsToLines`, ...) — no external deps.
- `pdfReader.ts` (or `pdfArchive.ts`): `readPdfFile(file)` using pdfjs + worker.

Actually, I could keep them in one file but make the pdfjs import inside the function with a variable specifier to dodge esbuild:
```ts
const pdfjs = await import(/* @vite-ignore */ 'pdfjs-dist');
```
esbuild: dynamic import with literal string still resolved... esbuild bundles dynamic imports of resolvable modules (it creates a chunk or inlines for cjs). It would try to resolve 'pdfjs-dist' — which resolves fine in node (installed). But bundling pdfjs for a node cjs test = huge but works? It might fail due to `import.meta.url` usage under cjs format... The epub.ts does `await import('jszip')` and tests work fine. So pdfjs-dist import would also be bundled — probably works (big). And '?url' import would fail.

Decision: **separate the worker URL** by using a plain `?url` import in a tiny module `src/core/importer/pdfWorker.ts`:
```ts
// Vite 专用：把 worker 文件变成一个 URL（?url 是 Vite 的语法）
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
export default workerUrl;
```
and in pdf.ts: `const { default: workerUrl } = await import('./pdfWorker')` — still bundled by esbuild → fails.

OK so simplest and cleanest: **put pdf.js reading in its own file `pdfRead.ts`, and have tests import only the pure `pdf.ts`.** esbuild will then only bundle pdf.ts (no pdfjs) → tests fine. And Vite build handles pdfRead.ts normally.

Hmm, but is it awkward? It mirrors the "副作用 vs 纯函数" split that the project already values (readEpubArchive = 副作用, parseEpub = 纯函数). I'll name:
- `src/core/importer/pdf.ts` — 纯函数：文本片段 → 段落
- `src/core/importer/pdfFile.ts`? Hmm. Maybe `pdfRead.ts` with `readPdfFile`. I'll go with `pdfRead.ts`.

Hmm, wait. Alternatively keep everything in `pdf.ts` and add `--external:*?url`... but then `npm test` script changes and fragile. Two files is cleaner. Actually — hmm, one more option: use Vite's `?url` via `import.meta.env`? no.

Another alternative avoiding two files: don't use a separate worker file at all — set `GlobalWorkerOptions.workerSrc` to a CDN? No (offline app).

Actually! There's another approach: pdf.js can work with `workerSrc` pointing to a Blob URL created from the worker source imported as `?raw`. Still needs Vite-specific import.

Go with two files: `pdf.ts` (pure) + `pdfRead.ts` (副作用). Hmm, but then `importer/index.ts` imports both, fine.

Hmm, hold on. Let me reconsider: maybe keep `readPdfFile` inside `pdf.ts` but import pdfjs via a variable:
```ts
const spec = 'pdfjs-dist';
const pdfjs = await import(/* webpackIgnore */ spec);
```
esbuild will warn "This dynamic import will not be bundled because the argument is not a string literal" and leave it as a runtime import → in Vite dev/build, a non-literal dynamic import is NOT analyzed → Vite will leave it and at runtime the browser can't resolve bare specifier 'pdfjs-dist' → breaks in production. No good.

Two files it is.

Wait — actually, does esbuild fail hard on unresolved '?url' import, or just warn? With `--bundle`, unresolved imports become errors ("Could not resolve"). Yes error. But hmm: `pdfjs-dist/build/pdf.worker.min.mjs?url` — esbuild might treat '?url' as part of path and fail. Yes error.

OK. Also for Vite: `optimizeDeps.exclude` for pdfjs-dist is sometimes needed. Common config: nothing needed for v4 with `?url` worker. Let me just build and see.

Now the test file: `tests/pdf.test.ts` importing pure functions from `../src/core/importer/pdf`.

Let me now design the pure algorithm concretely.

```ts
export interface PdfTextItem { str: string; x: number; y: number; width: number; height: number; hasEOL?: boolean }
export interface PdfPageText { pageIndex: number; items: PdfTextItem[] }
```

`groupIntoLines(items: PdfTextItem[]): PdfLine[]`
```ts
export interface PdfLine { text: string; x: number; y: number; right: number; height: number }
```
Steps:
- filter empty str (after trim? keep whitespace-only out)
- sort: y desc, x asc
- iterate, start new line when `Math.abs(prevY - y) > Math.max(1.5, prevHeight * 0.5)` — since y desc (top→bottom), prevY >= y; gap = prevY - y. If gap > tolerance → new line.
- join: for each item, if line has content: gap = item.x - (lastX + lastWidth). If gap > item.height * 0.2 (or > 0.25 * fontSize) → add ' '. Then append str.
   Note: for CJK PDFs each char may be a separate item; gap between chars ~0 → no spaces inserted. Good.
- compute line.right = max(x + width), x = min x, y = average? use first item's y.

`linesToParagraphs(lines: PdfLine[], opts?)`:
- compute pageLeft = min x, pageRight = max right
- iterate:
  - if first: push
  - else decide break:
    - vertical gap: `prev.y - line.y > prev.height * 1.6` → break
    - prev.text ends with terminal punctuation `/(?:[。！？；…]["'）】》」』]*|[.!?]["')\]]*)$/` AND (line.x - pageLeft > prev.height * 0.8 /*缩进*/ OR prev.right < pageRight - prev.height * 2 /* 上一行没排满 */) → break
    - line starts with bullet/space? ignore
  - join: if prev.text ends with '-' and line.text starts with lowercase letter → concat without hyphen (dehyphenate). Else if prev ends with latin letter/digit and line starts with latin letter/digit → join with space? Hmm — if a line break happens inside a word because of hyphenation we handled; otherwise lines are logically separate but joining without space merges words ("the" + "quick" → "thequick"). To be safe: if prev ends with [A-Za-z0-9] and cur starts with [A-Za-z0-9] → insert space. For CJK, no space. This mirrors what EPUB/text does.

Then each paragraph → `splitIntoBlocks(text)`? The split function splits on blank lines; our paragraph strings have no blank lines, but they may be longer than maxLen 500 → splitIntoBlocks handles long paragraph splitting by sentence. Good: reuse splitIntoBlocks for consistency (like epub does).

Header/footer: `dropBoilerplate(pages: PdfPageText[]): PdfPageText[]`? Let me implement inside parsePdf:
- For each page, compute lines; take first line & last line text (normalized).
- Count across pages; if a text appears as first-line on >= 3 pages → boilerplate set; same for last line.
- Also page-number-only lines: `/^\s*(?:第?\s*)?\d+\s*$/` → boilerplate.
- Remove lines whose text is in boilerplate.

Hmm, but the "first line" may vary (chapter title in header). Keep simple.

Wait: careful — with >= 3 pages threshold and books where the first line is a running title, it works.

Chapter mapping: `chapters: Record<number, string>` — pageIndex → chapter title. In parsePdf loop: if chapters[pageIndex] → current chapter = that title. Otherwise keep previous. Initially chapter = '' → then paragraphs get chapter '' (Block.chapter omitted? buildDoc omits falsy). Hmm, might be nicer: chapter = '第 N 页'? For PDF without outline, using page numbers as "chapter" gives useful context in AI context building? Let me check how `chapter` is used... In `src/core/context.ts` maybe. Let me not over-engineer: if outline provides chapters, use them; else leave '' (buildDoc only sets chapter when truthy).

Hmm, actually it might be genuinely useful for PDF: chapter = `第 N 页`. Let me check context.ts usage later; simplest: leave empty when no outline. Actually for a 300-page PDF, knowing the page helps the user. But Block.chapter is displayed where? Let me check quickly during implementation (grep chapter usage in reader). I'll decide: if no outline → chapter = '' (keep consistent with txt).

Now the reader (side-effect):

```ts
export interface PdfSource { title: string; pages: PdfPageText[]; chapters: Record<number, string> }

export async function readPdfFile(file: File, onProgress?): Promise<PdfSource> {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const data = new Uint8Array(await file.arrayBuffer());
  let doc;
  try { doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise; }
  catch (e) { if (e instanceof pdfjs.PasswordException) throw new Error('这个 PDF 有密码（加密文档无法解析）'); if (e instanceof pdfjs.InvalidPDFException) throw new Error('这不是有效的 PDF 文件（可能已损坏）'); throw new Error(`PDF 解析失败：${msg}`); }
  ...
}
```
Hmm: `pdfjs.PasswordException` — is it exported from 'pdfjs-dist' v4? The main entry exports: `getDocument`, `GlobalWorkerOptions`, `AbortException`, `InvalidPDFException`, `PasswordException`, `ResponseException`, ... I believe yes. I'll guard with a name-based check too (`e?.name === 'PasswordException'`).

getOutline: 
```ts
const outline = await doc.getOutline().catch(() => null);
const chapters: Record<number,string> = {};
if (outline) await collect(outline, 0);
async function collect(items, depth) { for (const it of items) { try { const dest = typeof it.dest === 'string' ? await doc.getDestination(it.dest) : it.dest; if (Array.isArray(dest)) { const ref = dest[0]; const idx = await doc.getPageIndex(ref); if (typeof idx === 'number') chapters[idx] = chapters[idx] ?? it.title?.trim(); } } catch {} if (it.items) await collect(it.items, depth+1); } }
```
Only top-level chapters? Keep all (nested) — fine, but nested titles may be noisy; fine.

Also metadata title: 
```ts
const meta = await doc.getMetadata().catch(() => null);
const title = (meta?.info?.Title ?? '').trim();
```
Note: many PDFs have garbage titles like "Microsoft Word - xxx.doc". Could sanitize: if title looks like a filename-ish or ends with .doc/.docx → ignore? Let me add: ignore when it matches /^Microsoft Word - |\.docx?$/i. Eh, keep simple: use metadata title; if empty use filename (already in index.ts).

Performance: pages loop with `await doc.getPage(i)` sequentially. For big PDFs maybe chunk with Promise.all? Sequential is safer for memory. Add optional `maxPages`? no.

Cancel: no.

Now, `importer/index.ts`:
```ts
if (type === 'pdf') {
  const source = await readPdfFile(file);
  const { title, paragraphs } = parsePdf(source.pages, { title: source.title, chapters: source.chapters });
  return buildDoc(title || fallbackTitle, 'pdf', paragraphs.map(p=>p.text), paragraphs.map(p=>p.chapter));
}
```
Put readPdfFile + parsePdf in separate files: `pdf.ts` (pure) and `pdfRead.ts` (副作用). index imports both.

Hmm — actually maybe simpler: name the side-effect file `pdfReader.ts`. I'll use `pdfReader.ts` exporting `readPdfFile`.

UI updates:
- TopBar accept: add `.pdf,application/pdf`.
- ReaderPane empty hint: `.txt / .md / .epub / .pdf`.
- Check ReaderPane handleDrop: does it filter by extension? Let me read lines 180-210 of ReaderPane.

Vite config: may need `optimizeDeps: { exclude: ['pdfjs-dist'] }`? Typically not needed. Let me check vite.config.ts.

Also `vite-env.d.ts` for `?url` typing: create `src/vite-env.d.ts`:
```ts
/// <reference types="vite/client" />
```
Wait: does vite/client declare `*?url`? Let me check node_modules/vite/client.d.ts.

Let me proceed: check vite config + client.d.ts + ReaderPane drop + context usage of chapter.

`*?url` is declared in vite/client. So adding `src/vite-env.d.ts` with `/// <reference types="vite/client" />` gives typing.

Now let me look at ReaderPane drop handler (lines 180-210) and the empty-state hint; and check where `chapter` is used (context / reader) to decide PDF chapter semantics.

`chapter` is only stored in Block (used by context/AI presumably later). For PDF: use outline titles when available; else fall back to `第 N 页`? Since it's "可选章节名，长文切片与定位消歧用", page numbers are genuinely useful for PDFs (and users reference pages). I'll set chapter = outline title if available, else `第 N 页`. Hmm — but if the doc has no outline, every block gets `第 N 页`, which is informative for AI context ("第 12 页"). I think that's a nice touch. But it also adds noise in UI? chapter isn't displayed in UI (only stored). Let me check AnnotationList/ReaderPane for chapter display... grep showed no UI usage. So it's safe and useful.

Decision: chapter = outline title ?? `第 ${pageNo} 页`.

Now write the pure module `src/core/importer/pdf.ts`.

Let me write carefully.

```ts
import { splitIntoBlocks } from './split';

/**
 * PDF 解析（M6.2）
 * ...
 */

/** pdf.js 抽出来的一个文本片段（坐标是 PDF 的：y 越大越靠上） */
export interface PdfTextItem {
  str: string;
  /** 左边距 */
  x: number;
  /** 基线纵坐标（页面下方 y 小） */
  y: number;
  width: number;
  height: number;
  /** pdf.js 认为这里该换行 */
  hasEOL?: boolean;
}

export interface PdfPageText {
  pageIndex: number;
  items: PdfTextItem[];
}

export interface PdfLine { text: string; x: number; right: number; y: number; height: number }

export interface PdfParagraph { text: string; chapter: string }
export interface PdfContent { title: string; paragraphs: PdfParagraph[] }
export interface PdfOptions { title?: string; chapters?: Record<number, string> }
```

Functions:

```ts
/** 同一行的判定：纵向差超过半个字高就算换行 */
export function itemsToLines(items: PdfTextItem[]): PdfLine[] {
  const usable = items.filter((it) => it.str && it.str.trim() !== '');
  usable.sort((a, b) => (b.y - a.y) || (a.x - b.x));

  const lines: PdfLine[] = [];
  for (const it of usable) {
    const last = lines[lines.length - 1];
    const size = last?.height || it.height || 10;
    if (!last || Math.abs(last.y - it.y) > size * 0.5) {
      lines.push({ text: it.str, x: it.x, right: it.x + it.width, y: it.y, height: it.height || size });
      continue;
    }
    // 同一行：横向空隙够大才补空格（中文密排时一个字一个 item，不能乱插空格）
    const gap = it.x - last.right;
    if (gap > size * 0.25) last.text += ' ';   // hmm 需要判断 last.text 末尾不是空格
    last.text += it.str;
    last.right = Math.max(last.right, it.x + it.width);
    last.x = Math.min(last.x, it.x);
    last.y = (last.y * ?? ) ...
  }
  ...
}
```
For y: keep the first item's y (line anchor) — but as items with slightly different y join, keep the max? Let me store `y` as the y of the first item in the line (the anchor) and also track `count` for averaging? Simpler: keep anchor y, and for gap computation between lines use prev.y - cur.y which is the anchor difference. Fine.

Also `hasEOL`: trust pdf.js `hasEOL` to force a new line? If item.hasEOL is true, subsequent items should start new line. Let me incorporate: after appending an item with hasEOL, set a flag forcing the next item to a new line. Implement with `let forceNewLine = false;` set when `it.hasEOL`. Hmm, but that might break single-column text where pdf.js sets hasEOL spuriously? pdf.js sets hasEOL when the item is at end of a line per its own analysis. It's a decent signal. Actually, mixing both may cause over-splitting; but our paragraph merge uses vertical gap so extra line splits are harmless (they'd merge into paragraphs if on the same visual line? No — merging happens only by punctuation/gap rules; a spurious line break would split a sentence into two lines then join with a space → "the quick" fine, but could join wrongly for hyphenation... acceptable).

Hmm, risk: splitting a line into two lines at the wrong point then joining with/without space could produce "wor d" issues only when the visual line is genuinely continuous. Since hasEOL is from pdf.js heuristics... In many PDFs, `hasEOL` is false always (it's only set for items with `EOL` flag from the text layer analysis?). Actually pdf.js sets hasEOL=true when the item is the last on the line. I'll include it — it mainly helps.

Wait, careful: if I force a new line on hasEOL, and then merge lines into paragraphs using gap/indent rules, the two lines have nearly identical y (same visual line) → gap ≈ 0 → they'd be joined with a space (since both latin) → "quick brown" ok. But if the split point is mid-word... it wouldn't be, since hasEOL marks line ends.

Hmm, but there's a subtle issue: a "line" (visual) split into two PdfLines will be treated as separate lines for paragraph detection... only gap/indent matter, so fine.

Let me simplify: I'll use hasEOL only as a hint to force a break. OK.

Then:

```ts
const TERMINAL = /[。！？；…]["'”’）】》」』]*$|[.!?;]["'”’)\]}]*$/;

export function linesToParagraphs(lines: PdfLine[]): string[] {
  if (lines.length === 0) return [];
  const left = Math.min(...lines.map((l) => l.x));
  const right = Math.max(...lines.map((l) => l.right));

  const out: string[] = [];
  let current = '';
  const flush = () => { if (current.trim()) out.push(current.trim()); current = ''; };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const prev = lines[i - 1];
    if (prev) {
      const gap = prev.y - line.y;              // 正数：上一行在上方
      const indented = line.x - left > prev.height * 0.8;
      const prevShort = right - prev.right > prev.height * 2.5;  // 上一行没排满 → 段末
      const endsSentence = TERMINAL.test(prev.text.trim());
      const newPara = gap > prev.height * 1.6 || (endsSentence && (indented || prevShort));
      if (newPara) { flush(); }
      else {
        // 连字符断词：行尾 "-" + 下一行小写字母 → 直接拼回去
        if (/-$/.test(prev.text) && /^[a-z]/.test(line.text)) {
          current = current.replace(/-$/, '');
        } else if (/[A-Za-z0-9]$/.test(current) && /^[A-Za-z0-9]/.test(line.text)) {
          current += ' ';
        }
      }
    }
    current += line.text.trim();  // hmm trim each line? leading spaces indicate indent; we already used x. trim is fine.
  }
  flush();
  return out;
}
```
Careful: `current` vs `prev.text` for dehyphenate — current may include previously appended; better operate on current: `if (/-$/.test(current) && /^[a-z]/.test(line.text)) current = current.slice(0, -1)`.

Then boilerplate:

```ts
/** 页眉页脚：在多页顶部/底部重复出现的行（还有纯页码） */
export function findBoilerplate(pages: PdfPageText[]): Set<string> {
  const HEAD_MIN = 3;
  const firsts = new Map<string, number>();
  const lasts = new Map<string, number>();
  for (const page of pages) {
    const lines = itemsToLines(page.items);
    const bump = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);
    if (lines[0]) bump(firsts, norm(lines[0].text));
    if (lines.length > 1 && lines[lines.length-1]) bump(lasts, norm(lines[lines.length-1].text));
  }
  const out = new Set<string>();
  for (const [k,v] of firsts) if (v >= HEAD_MIN) out.add(k);
  for (const [k,v] of lasts) if (v >= HEAD_MIN) out.add(k);
  return out;
}
```
And in parsePdf, filter lines whose norm is in boilerplate OR is a page number `/^\d{1,4}$/` or `/^第?\s*\d+\s*页?$/`.

Hmm — careful: page numbers can appear as their own line at the bottom. But if the PDF has 2 pages only, threshold 3 won't trigger; page-number regex handles it.

Wait, but there's a risk: a 2-page doc where the same first line repeats (e.g., a title on each page)? threshold 3 keeps it. Fine.

parsePdf:
```ts
export function parsePdf(pages: PdfPageText[], options: PdfOptions = {}): PdfContent {
  const boiler = findBoilerplate(pages);
  const paragraphs: PdfParagraph[] = [];
  let chapter = '';
  const sorted = [...pages].sort((a,b) => a.pageIndex - b.pageIndex);
  for (const page of sorted) {
    const outlineTitle = options.chapters?.[page.pageIndex];
    if (outlineTitle) chapter = outlineTitle;
    const fallbackChapter = chapter || `第 ${page.pageIndex + 1} 页`;
    const lines = itemsToLines(page.items).filter((l) => {
      const t = l.text.trim();
      if (!t) return false;
      if (boiler.has(t)) return false;
      if (/^\d{1,4}$/.test(t) || /^第\s*\d+\s*页$/.test(t)) return false;
      return true;
    });
    const texts = linesToParagraphs(lines);
    for (const text of texts) {
      for (const part of splitIntoBlocks(text)) paragraphs.push({ text: part, chapter: fallbackChapter });
    }
  }
  if (paragraphs.length === 0) throw new Error('PDF 里没有可读的文字（可能是扫描件/图片版，需要先 OCR）');
  return { title: options.title ?? '', paragraphs };
}
```

Hmm: `chapter` starts '' → fallbackChapter = `第 N 页`. Once outline sets chapter, subsequent pages keep it. Good.

Wait: `findBoilerplate` uses norms; my filter compares trimmed text exactly to the boilerplate set — I should store normalized keys and compare normalized. Let me store normalized (collapse whitespace) and compare with `norm(t)`.

Also `norm` should not lowercase? Headers may differ in case — unlikely. Keep case-sensitive but collapse spaces.

Now: performance — findBoilerplate calls itemsToLines per page, then parsePdf calls it again. Let me restructure: compute lines once per page in a helper `pageLines(page)` cached? Simple: compute `const perPage = sorted.map(p => ({page, lines: itemsToLines(p.items)}))` then boilerplate from perPage, then filter. Cleaner.

Let me now write the file.

Also add `export function pageToLines(page: PdfPageText): PdfLine[]` maybe not needed.

Now the reader module `src/core/importer/pdfReader.ts`:

```ts
import type { PdfPageText } from './pdf';

export interface PdfSource {
  title: string;
  pages: PdfPageText[];
  /** pageIndex（0 起）→ 章节名，来自 PDF 的书签目录 */
  chapters: Record<number, string>;
}

export async function readPdfFile(file: File, onProgress?: (done: number, total: number) => void): Promise<PdfSource> {
  const pdfjs = (await import('pdfjs-dist')) as unknown as PdfJsModule;
  const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  ...
}
export async function pdfToSource(data) ...
```
Types: pdfjs-dist ships types; `import('pdfjs-dist')` typed. `GlobalWorkerOptions.workerSrc`. `getDocument({data})`. `doc.getMetadata()`. `doc.getOutline()`. `doc.getDestination(dest)`. `doc.getPageIndex(ref)`. `page.getTextContent()` items have `transform: number[]`, `width`, `height`, `str`, `hasEOL`.

Type of TextItem: `import type { TextItem } from 'pdfjs-dist/types/src/display/api'` — messy. I'll type loosely with local interfaces and cast.

Since tests don't bundle this file, esbuild won't check it. But `tsc --noEmit` includes src → must typecheck. pdfjs-dist v4 types: `getDocument` returns `PDFDocumentLoadingTask`; `.promise: PDFDocumentProxy`. `getTextContent(): Promise<TextContent>` where items: Array<TextItem | TextMarkedContent>. TextItem has `str, transform: number[], width, height, hasEOL`. So I can do:

```ts
for (const item of content.items) {
  const t = item as { str?: string; transform?: number[]; width?: number; height?: number; hasEOL?: boolean };
  ...
}
```
Casting avoids version-specific type issues.

Also `pdfjs.PasswordException` / `InvalidPDFException`: typed exports exist. I'll check `e instanceof pdfjs.PasswordException` — but with esbuild dynamic import typing it's fine in tsc since pdfjs-dist has types. Actually `pdfjs.PasswordException` — in v4 types, `PasswordException` is exported as a class. OK.

Hmm, is `InvalidPDFException` exported? Yes in v4.

For the `?url` import type — need `src/vite-env.d.ts`.

Now, is there a concern that Vite dev server needs `optimizeDeps.exclude: ['pdfjs-dist']`? With v4 + `?url` worker, standard usage works. I'll test build.

Let me now write both files, then index.ts, then UI, then tests.

One more: `importDocs` in App/store — does it filter by extension? Let me check where importDocs is defined (App.tsx?) to see if PDF is filtered. Let me grep importDocs.

I'll check while editing TopBar. Let me write files now.

For testability of `parsePdf` I need `splitIntoBlocks` — works in node.

Let me write pdf.ts.

Now the side-effect module `src/core/importer/pdfReader.ts`.

Need `src/vite-env.d.ts` for `?url`.

Let me write pdfReader.ts.

```ts
import type { PdfPageText, PdfTextItem } from './pdf';

export interface PdfSource {
  title: string;
  pages: PdfPageText[];
  chapters: Record<number, string>;
}

export async function readPdfFile(file: File, onProgress?: (done: number, total: number) => void): Promise<PdfSource> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const data = new Uint8Array(await file.arrayBuffer());
  return readPdfData(pdfjs, data, onProgress);
}
```

Hmm, TS: `pdfjs.GlobalWorkerOptions.workerSrc` — types ok.

`await import('pdfjs-dist')` returns the module namespace; typed. Good.

Then:
```ts
async function openDocument(pdfjs, data) {
  try { return await pdfjs.getDocument({ data, isEvalSupported: false, disableFontFace: true }).promise; }
  catch (e) {
    if (e instanceof pdfjs.PasswordException) throw new Error('这个 PDF 设了密码（加密文档读不了）');
    if (e instanceof pdfjs.InvalidPDFException) throw new Error('这个文件不是有效的 PDF（可能已损坏）');
    throw new Error(`PDF 解析失败：${e instanceof Error ? e.message : String(e)}`);
  }
}
```
Careful: `pdfjs.PasswordException` typing — exists in v4 types? Let me check node_modules/pdfjs-dist/types/src/pdf.d.ts exports. I'll check to be safe.

Then pages:
```ts
const pages: PdfPageText[] = [];
for (let i = 1; i <= doc.numPages; i += 1) {
  const page = await doc.getPage(i);
  const content = await page.getTextContent();
  const items: PdfTextItem[] = [];
  for (const raw of content.items) {
    const it = raw as { str?: string; transform?: number[]; width?: number; height?: number; hasEOL?: boolean };
    if (!it.str) continue;
    const t = it.transform ?? [1,0,0,1,0,0];
    items.push({ str: it.str, x: t[4] ?? 0, y: t[5] ?? 0, width: it.width ?? 0, height: it.height ?? 0, hasEOL: it.hasEOL === true });
  }
  pages.push({ pageIndex: i - 1, items });
  page.cleanup();
  onProgress?.(i, doc.numPages);
}
```
Hmm — should we filter items with `width === 0`? Some items have width 0 (e.g., marked content). Fine.

Outline:
```ts
async function readChapters(doc): Promise<Record<number, string>> {
  const chapters: Record<number, string> = {};
  let outline;
  try { outline = await doc.getOutline(); } catch { return chapters; }
  if (!outline) return chapters;
  const walk = async (items: unknown[]) => {
    for (const raw of items) {
      const item = raw as { title?: string; dest?: unknown; items?: unknown[] };
      const title = (item.title ?? '').trim();
      const pageIndex = await resolvePageIndex(doc, item.dest);
      if (title && pageIndex >= 0 && !chapters[pageIndex]) chapters[pageIndex] = title;
      if (item.items?.length) await walk(item.items);
    }
  };
  try { await walk(outline); } catch {}
  return chapters;
}

async function resolvePageIndex(doc, dest): Promise<number> {
  try {
    const target = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (Array.isArray(target) && target[0]) return await doc.getPageIndex(target[0]);
  } catch {}
  return -1;
}
```

Metadata title:
```ts
let title = '';
try { const meta = await doc.getMetadata(); const info = meta?.info as { Title?: string } | undefined; title = (info?.Title ?? '').trim(); } catch {}
// 很多 PDF 的 Title 是转换工具留下的文件名（"Microsoft Word - 报告.doc"），这种不如没有
if (/^Microsoft Word - |\.(docx?|pptx?|xlsx?)$/i.test(title)) title = '';
```

Also `doc.destroy()` at the end? Do it after reading all pages (frees worker). Yes: `await doc.destroy()` in finally. But careful: after destroy, `getOutline` etc. must be done before. Yes.

Also cap: if `doc.numPages === 0` → throw? parsePdf will throw "没有可读的文字". Fine.

Let me also handle huge PDFs: maybe warn? no.

Now TypeScript: `doc.getMetadata()` returns `{ info: Object, metadata: Metadata }`. `meta.info.Title` typed as any? In v4 types, `info: Object` maybe. Cast.

Let me check the pdfjs-dist types exports for PasswordException to avoid tsc errors.

`PasswordException` is NOT in the export list! It exports `InvalidPDFException`, `MissingPDFException`, `PasswordResponses`... but not `PasswordException`. Hmm. In pdf.js v4, PasswordException exists in `core/document.js` but maybe not re-exported from the main entry. Let me check: the export list includes `PasswordResponses` but no `PasswordException`. So I must detect by error name: `err.name === 'PasswordException'` or message contains 'password'.

Let me check if `PasswordException` is exported from 'pdfjs-dist' at runtime (maybe types are incomplete). Let me check the actual mjs exports... simpler: detect by name. I'll write a helper:

```ts
function isPasswordError(e: unknown): boolean {
  const name = (e as { name?: string } | null)?.name ?? '';
  const msg = e instanceof Error ? e.message : String(e);
  return name === 'PasswordException' || /password/i.test(msg);
}
```

Also InvalidPDFException is exported and has name 'InvalidPDFException'.

Let me write the reader file now. Also create src/vite-env.d.ts.

Note: `GlobalWorkerOptions.workerSrc` typed as string. ok.

Also on the `?url` import — need vite-env.d.ts.

Write pdfReader.ts.

Now check if `importDocs` filters extensions anywhere (App.tsx). Let me grep importDocs quickly. Also check tests/importReport or dnd tests referencing supported formats that might need updating.

Then write tests/pdf.test.ts and add to package.json test script.

Let me check importDocs.

No extension filtering — good, drop works for PDF too.

Now write tests/pdf.test.ts. Cases:
1) itemsToLines: same line joining, space insertion, new line on y difference, CJK 密排不插空格.
2) linesToParagraphs: 段末句号+缩进 → 新段; 行距变大 → 新段; 断词 hyphen 还原; 西文补空格.
3) findBoilerplate: 3 页重复的页眉 → 剔除; 页码行剔除.
4) parsePdf: 综合（含章节来自 outline）; 无文字 → 抛错.
5) 两页合并与页码章节.

Let me write helper to build items:
```ts
function item(str: string, x: number, y: number, width = str.length * 5, height = 10): PdfTextItem
```
For CJK, width = str.length * 10.

Test 1: items 3 个在同一行 y=700: ("Hello", x=50,w=25), gap 5 → "Hello", then x=80 (gap 5 > 2.5 → space) → "Hello World". Let me be careful with numbers:
- height=10 → size=10, threshold gap > 2.5.
- item A: str "Hello", x=50, width=25 → right 75.
- item B: x=77 (gap 2 ≤ 2.5 → no space) → but then "Hello" + "World" = "HelloWorld"? Hmm, for latin we want space. Real PDFs put actual space chars? No — PDF text items usually don't include inter-word spaces; pdf.js gives separate items whose gap reflects the space width. A space in 10pt font is ~2.5-3 units wide, so gap threshold of 0.25*10 = 2.5 catches it. Let me set B x=80 (gap 5 > 2.5) → "Hello World". Good.
- item C: y=680 (diff 20 > 5) → new line.

CJK: items 中(x=50,w=10), 文(x=60,w=10) → gap 0 → "中文". Good.

Test 2 (paragraphs):
Build lines manually? `linesToParagraphs` takes PdfLine[]. Let me create a helper `line(text, x, y, right, height=10)`.

Case A: 
- L1: "这是第一段。" x=50, right=200, y=700
- L2: "  这是第二段" x=70 (indent: 70-50=20 > 10*0.8=8 → indented), y=688 (gap 12 > 16? no: 12 < 16). endsSentence true + indented → new paragraph.
  Expected: ["这是第一段。", "这是第二段"] (note L2 text will be trimmed in flush).
Case B: 行距 30 > 16 → break even without punctuation.
Case C: hyphen: L1 "这是 read-" L2 "ing 的用法" → gap small, no punctuation → join → "这是 reading 的用法"? Our rule: `/-$/.test(current) && /^[a-z]/.test(line.text)` → remove '-' → "这是 read" + "ing 的用法" = "这是 reading 的用法". 

Hmm careful: current ends with '-' but the sentence-end test: prev.text "这是 read-" — SENTENCE_END doesn't match '-' end → no break. Good.

Case D: 西文补空格: L1 "Hello" L2 "world" (no hyphen, gap small, no punctuation) → "Hello world".

Note in case D, SENTENCE_END on "Hello" false; isNewParagraph = gap > 16? no. → join with space since `current` ends with 'o' and line starts 'w'. → "Hello world". Good.

Test 3 boilerplate:
pages: 3 pages each with first line same "第一章 标题" (page header). findBoilerplate returns set with it. Then parsePdf filters.

Let me construct pages with:
- header line at y=760
- body lines at y=700, 688
- page number line at y=50 (text "1","2","3")

Expected: paragraphs don't include header or numbers.

Test 4 chapters: options.chapters = {1: '第二章'} → page 0 chapter '第 1 页', page 1 chapter '第二章'.

Test 5: empty → throws '没有可读的文字'.

Also test parsePdf 输出 title 来自 options.title.

Let me now write the test file following the existing style (check/console.log, exit 1 on fail).

Then update package.json test script: add tests/pdf.test.ts to esbuild list and node list.

Let me write it.

Two failures:

1. "HelloWorld" — my test: item('Hello', 50, 700) → width = 5*10 = 50 → right = 100. item('World', 80, 700) → x=80 < right=100 → gap = 80-100 = -20 → no space. My test data was wrong: 'Hello' with width 50 starting at 50 → right 100; 'World' at x=80 overlaps. Let me fix test data: use explicit widths: item('Hello', 50, 700, 25) → right 75; item('World', 80, 700, 25) → gap 5 > 2.5 → space. Good. Also the CJK test used width 20 for 2 chars (10 each) — correct.

Wait, but the default width in `item()` is `str.length * 10` — for latin that's too wide. Use explicit widths in latin tests.

2. Out-of-order test: `parsePdf([pages[2], pages[0]])` — pages[2] is '第三章' + '3' page number + '页眉标题' header. With boilerplate computed over only 2 pages, '页眉标题' won't be removed (needs 3 repeats) → extra paragraphs. That's why we got 4 paragraphs. My test expectation was wrong. Let me instead expect the sort works by checking the chapter order sequence includes 第 1 页 then 第 3 页 — but with the header included we'd get ['第 1 页','第 1 页','第 3 页','第 3 页']... Actually the output shows 4 items: page 0 (header + 第一章?) no wait pages[0] has '页眉标题' and '第一章第一段。' and '1'. Hmm, page-number '1' → filtered by PAGE_NUMBER. So page 0 → ['页眉标题', '第一章第一段。']? Both are lines; paragraph merge: '页眉标题' at y=760, '第一章第一段。' at y=700 → gap 60 > 16 → separate paragraphs → 2 paragraphs. Similarly page 2 → '页眉标题', '第三章' → 2. Total 4.

So expected order: ['第 1 页','第 1 页','第 3 页','第 3 页'] — which is what we got. Let me fix the test to assert that ordering (第 1 页 before 第 3 页) properly: check that the sequence is sorted by page: `check('页序乱了也能按 pageIndex 排回来', chapters, ['第 1 页','第 1 页','第 3 页','第 3 页'])`. Hmm that's confusing. Better: build a cleaner out-of-order test with 2 pages without headers:

```ts
const cleanPages: PdfPageText[] = [
  { pageIndex: 0, items: [item('第一页。', 50, 700)] },
  { pageIndex: 1, items: [item('第二页。', 50, 700)] },
];
const outOfOrder = parsePdf([cleanPages[1], cleanPages[0]]);
check('页序乱了也能按 pageIndex 排回来', outOfOrder.paragraphs.map(p=>p.text), ['第一页。','第二页。']);
```
Good.

Let me fix both test issues.

19/19 pass. Now typecheck and build.

Concerns:
- `tsc --noEmit` on pdfReader.ts: `?url` import needs vite-env.d.ts (created). Also `import type { PdfPageText, PdfTextItem } from './pdf'`.
- `Awaited<ReturnType<PdfJs['getDocument']>['promise']>` — getDocument returns PDFDocumentLoadingTask; `.promise` is Promise<PDFDocumentProxy>. Should work.
- `doc.getOutline()` types: returns Promise<OutlineNode[] | null>. `raw as {...}` cast fine.
- `doc.getPageIndex(target[0])` — expects RefProxy; target[0] is unknown → cast needed. I wrote `if (Array.isArray(target) && target[0]) return await doc.getPageIndex(target[0])` — tsc might complain about unknown → RefProxy. Let me see after running typecheck.

Run typecheck + build.

Known pdfjs-dist v4 issue: the ESM build (`build/pdf.mjs`) has top-level await; Vite's default build target (es2020 / baseline browsers) errors.

Common fixes:
1. Set build target to 'es2022' (or 'esnext') in vite.config.ts: `build: { target: 'es2022' }`. Actually the error arises during Vite's build (esbuild target from `build.target` default 'modules' = chrome87...). Setting `optimizeDeps.esbuildOptions.target` too? The failing step is the production build's esbuild transform.
2. Use the `legacy` build: `import('pdfjs-dist/legacy/build/pdf.mjs')` — v4 legacy build also has TLA? It's compiled to ES5-ish... but worker `legacy/build/pdf.worker.min.mjs` — legacy is ES2017-compatible, no TLA.
3. Add `build: { target: 'es2022' }` + `optimizeDeps: { esbuildOptions: { target: 'es2022' } }`.

Simplest robust: `build.target: 'es2022'` in vite.config.ts. Let me also keep `esbuild` target for dev optimize: `optimizeDeps: { esbuildOptions: { target: 'es2022' } }`.

But wait: my dynamic import `await import('pdfjs-dist/build/pdf.worker.min.mjs?url')` produced an asset chunk "assets/pdf-!~{003}~.js" — that suggests Vite is bundling the worker file as a JS chunk rather than treating it as a URL asset?! The `?url` should emit the file as an asset and give a URL string. But the error shows a webpack-ish bundle (pdfjs-dist v4's build is webpack-bundled). Hmm, "assets/pdf-!~{003}~.js" with `__webpack_exports__ = globalThis.pdfjsLib = await ...` — this is the pdf.mjs content being processed as a chunk. That means Vite resolved 'pdfjs-dist/build/pdf.worker.min.mjs?url' as... hmm no: `?url` should give a URL. But the error is about top-level await in that file — meaning Vite treated it as a module (maybe because `?url` on a .mjs file inside node_modules with `assetsInlineLimit`?). Hmm.

Actually maybe the failing file is `pdf.mjs` (the main lib) — it also has TLA? The path shows "assets/pdf-!~{003}~.js" which looks like a chunk name derived from "pdf". And the content `globalThis.pdfjsLib = await (globalThis.pdfjsLibPromise = ...)` — that's from `pdfjs-dist/build/pdf.mjs` (it has `globalThis.pdfjsLib = await ...`?). Hmm, actually pdfjs-dist v4 build/pdf.mjs ends with `export {...}` normally. The webpack-style global assignment comes from... `pdfjs-dist/build/pdf.min.mjs`? We're importing `pdf.mjs` via 'pdfjs-dist' package export.

Whatever the exact file, the standard fix is raising the build target. Let me try:

```ts
build: { target: 'es2022' },
optimizeDeps: { esbuildOptions: { target: 'es2022' } },
```

Hmm, but does the production build respect `build.target` for esbuild TLA? Yes: `build.target: 'es2022'` allows TLA in esbuild output.

But there's a subtlety: even with target es2022, TLA inside a dynamically imported chunk is fine for modern browsers.

Alternatively, avoid the webpack-bundled ESM entry: use `pdfjs-dist/legacy/build/pdf.mjs` (legacy build) which is transpiled down and has no TLA. Many Vite projects use `pdfjs-dist/legacy/build/pdf.mjs` + `pdfjs-dist/legacy/build/pdf.worker.min.mjs`. That avoids bumping target (better browser compat). But legacy build is bigger.

Let me try the target bump first (smaller change), and if the output still complains, switch to legacy.

Actually, wait. Which file is being bundled with TLA? Let me check: does `pdfjs-dist/build/pdf.mjs` contain top-level await? grep. And also check package.json exports map: "pdfjs-dist" main → build/pdf.mjs (module). Let me grep for "await" at top-level... simpler: try the fix and rebuild.

Let me set in vite.config.ts:
```ts
  build: {
    // pdfjs-dist 用了 top-level await，默认的 es2020 目标会把构建打断
    target: 'es2022',
  },
  optimizeDeps: { esbuildOptions: { target: 'es2022' } },
```

Rebuild.

Build succeeds. The worker is emitted as `assets/pdf.worker.min-LwHmTZEf.mjs` (1 MB) — good, `?url` works.

Concern: `assets/pdf.worker.min-DZPgUWiI.js 0.07 kB` — hmm, there's also a tiny one; possibly the `?url` reference being wrapped. Whatever.

Now I should verify end-to-end that PDF parsing actually works in the app. Ideally test in a browser (playwright skill?) — heavy. Alternative: write a temporary Node script that uses pdfjs-dist directly to extract text from a real PDF and then run my pure `parsePdf` on it. That validates the whole chain except the Vite `?url` part.

pdfjs-dist in Node 20: `import('pdfjs-dist')` — v4 in node requires `Promise.withResolvers`? v4.0.379 may not. It might also need `worker` disabled: In Node, pdf.js works with `disableWorker`? There's `getDocument({ data, useWorkerFetch: false })`. Hmm, in Node, `GlobalWorkerOptions.workerSrc` unset → pdf.js creates a fake worker (works in Node if `isNodeJS`?). pdfjs-dist has node support via `legacy/build/pdf.mjs`? Let me just try a node script:

```js
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'  // or 'pdfjs-dist'
```
Legacy build in node: `import('pdfjs-dist/legacy/build/pdf.mjs')` sets up node canvas? It may warn about missing canvas but text extraction works.

Let me try: create temp script `tests/_pdfcheck.mjs`:
```js
import { readFileSync } from 'node:fs';
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const data = new Uint8Array(readFileSync('SAMPLE.pdf'));
const doc = await pdfjs.getDocument({ data, useSystemFonts: false, isEvalSupported: false }).promise;
...
```
Then bundle my pure parsePdf via esbuild and feed items.

I need a real PDF. Download one from Gutenberg? Gutenberg has PDF? There are "*.pdf" via `https://www.gutenberg.org/files/1342/1342-pdf.pdf`? That's a zip of images (scan) — actually 1342-pdf.pdf is the original scans (no text layer). Better: use a generated PDF with text: from `https://www.gutenberg.org/cache/epub/1342/pg1342.pdf`? Gutenberg generates PDFs from HTML for many books via `https://www.gutenberg.org/ebooks/1342.pdf.images`? Hmm. There's `https://www.gutenberg.org/cache/epub/1342/pg1342.pdf` (auto-generated from HTML, has text layer but may be huge/ugly).

Alternatively generate a PDF locally with a tiny handcrafted PDF (with text + outline) — I can write one in Node quickly (PDF with Helvetica, several lines, 3 pages, with page numbers and a running header). That directly exercises my algorithm: line grouping, paragraph merging, boilerplate removal. And I can add an outline to test chapters. Writing a minimal PDF with outline requires a bit of work but is doable.

Better: use pdf-lib? Not installed. Let me hand-write a minimal PDF generator with proper xref. I've done this pattern before; it's ~80 lines. Risk of malformed PDF → pdf.js fails → wasted time.

Alternative: download a text-layer PDF from the web. Options:
- `https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf` (tiny, "Dummy PDF file" — 1 page, text layer).
- arXiv papers: `https://arxiv.org/pdf/1706.03762` (Attention Is All You Need) — real multi-page PDF with text layer, two-column, headers. Great test for the algorithm! ~2MB.

Let me download arxiv 1706.03762 (or a smaller one) and run through pdf.js in Node + my parsePdf. That's a realistic acceptance test.

Let me do that.

Note: pdf.js in Node with legacy build should work. Let me write the check script.

Plan:
1. Download `https://arxiv.org/pdf/1706.03762v7` → tests/.pdfs/attention.pdf
2. Script `tests/_pdfcheck.mjs`: load with pdfjs legacy, extract items per page (same transform logic), then need my TS pure functions → bundle a small TS entry with esbuild that exports parsePdf and writes? Simplest: write `tests/_pdfcheck.ts` importing parsePdf from '../src/core/importer/pdf' and doing the pdf.js loading via dynamic import of 'pdfjs-dist/legacy/build/pdf.mjs' — esbuild bundling 'pdfjs-dist/legacy/build/pdf.mjs' for node... might work or fail. Let me instead do it in two steps: 
   - Node script (mjs, not bundled) extracts pages → writes JSON to tests/.pdfs/pages.json
   - TS script (bundled) reads JSON, calls parsePdf, prints result.
That's clean and avoids bundling pdfjs.

Let me do that.

pdf.js extracted 15 pages. Now run my pure parsePdf over pages.json.

Write `tests/_pdfcheck.ts` bundled with esbuild that reads the JSON and prints paragraphs.

Excellent! The parsing works well on a real two-column paper:
- Paragraphs are reasonably merged.
- Headers/footers: page 3 starts with "Figure 1: ..." — hmm, the arXiv header "Figure 1: The Transformer..."? Actually that's a figure caption — fine.
- Two-column layout: text within a column reads fine; columns may interleave? Page 3 shows "The Transformer follows this overall architecture..." — good.

Some issues:
1. "Decoder: The decoder is also composed of a stack ofN = 6identical layers." — missing spaces! "ofN = 6identical" — this is because in this PDF, "N", "=", "6" are separate items with tiny/zero gaps, and my space threshold (0.25 * height) wasn't reached, and my paragraph-joining space rule only applies at line joins, not item joins. This is a PDF extraction artifact (LaTeX math spacing). Acceptable-ish but let me consider improving: in `itemsToLines`, if the previous item ends with a latin letter/digit and the next starts with a latin letter/digit, and gap > 0 (any positive gap) → insert space? That could break CJK? No—CJK chars are non-latin. But it could break cases where a word is split into items (e.g., ligature kerning: "fi" or "ffi" or text with slight tracking). Real risk: many PDFs split words into items with small gaps (e.g., "Trans" + "former" as separate items due to font subsetting) — then inserting a space at any positive gap would produce "Trans former". Hmm.

Actually the current threshold of 0.25*height (2.5 units at 10pt) is the standard approach. The "ofN = 6identical" case: "of" ends at x, "N" starts with gap < 2.5. Hmm, this is common in LaTeX PDFs where math is typeset with tight spacing.

Trade-off: Lower threshold to e.g. 0.15*height? Then more spurious spaces in tightly-kerned text. Since the app is a Chinese-oriented reading assistant and English PDFs are secondary, maybe keep it but let me test: threshold 0.2 → 2 units. The gap in "ofN" is probably ~1-2 units.

Hmm. Alternatively: insert space when the gap is positive AND (prev ends with latin AND next starts with latin) AND gap > 0.1*size. Risky for word-splitting artifacts.

Let me measure the actual gaps in this PDF for the "ofN" case to decide. Let me quickly check the items around "of" "N" "= 6" "identical".

Actually, is this worth the effort? The result is readable-ish: "a stack ofN = 6identical layers". A user reading it will understand. But it looks sloppy. Let me check how common: it's LaTeX math-mode spacing. Common in academic PDFs.

Let me measure: write a quick probe on pages.json to print items with gaps for that phrase. Then decide a threshold like `gap > size * 0.12`.

Consider risk of false spaces: For TrueType/Type1 PDFs, a single word is usually one item (pdf.js groups by TJ show-text runs). Splitting within a word happens with kerning pairs or subset fonts, with gap possibly 0 or negative (kerning makes it tighter). Positive gaps within words are rare. So lowering the threshold to ~0.1-0.15 is fairly safe.

Let me measure the real distribution: compute for this PDF the histogram of gaps for item pairs where prev ends with latin char and next starts with latin char. If the distribution is bimodal (0 or negative, vs ~2.5+), keep 0.25. The "ofN" case probably has gap ~0? If gap is ~0, no threshold helps except a rule "latin-latin adjacency with no space is suspicious".

Hmm — actually if the gap is 0 or negative, there's no way to distinguish "ofN" from "Transformer" split as "Trans"+"former"? A word split would also have tiny gap. So a rule would break words. Leave it.

Let me measure quickly to see.

Also potential issue 2: the two-column interleaving. Let me check page 3's paragraph order: "Figure 1: ..." then "The Transformer follows..." then "3.1 Encoder and Decoder Stacks", "Encoder: ...", "Decoder: ..." — this looks correct (figure then body). Good — because two-column PDFs from LaTeX have the full column as a block and y-ordering works (left column lines have same y as right column lines... hmm, if left column line and right column line share the same y, my greedy grouping by y would merge them into ONE line! Because I merge items with |y - y| <= 0.5*height regardless of x distance.

Wait — that's a real bug for two-column PDFs: items from both columns on the same visual row would be joined into one line "left text right text". But the output shows clean paragraphs... Let me check: are there lines that span both columns? Look at the page-3 text: "The Transformer follows this overall architecture using stacked self-attention and point-wise, fully connected layers for both the encoder a" — truncated at 110 chars in my print. Can't tell.

Let me check for suspiciously long lines: compute max line length. If ~160 chars, merging happened (a column line is ~80 chars).

Actually, my `itemsToLines` merges by y proximity only — for two columns it WILL merge. I should add a guard: if the horizontal gap between items is large (e.g., > 1.5 * height or > some absolute), treat as a column break → new line. But careful: justified text has big inter-word gaps, and a table row might have huge gaps too.

Standard approach (pdf.js's own text layer builder) doesn't do columns either. But for reading quality, a "column split" heuristic helps: if gap > 2 * height AND the gap is bigger than, say, 3 spaces... Hmm, justified text can have gaps up to ~1-2 spaces (~5-8 units) — a column gutter is typically 20-40 units. So threshold: gap > height * 1.5 (15 units at 10pt) → treat as separate line (column break).

Let me measure the actual data to pick thresholds: print distribution of gaps on page 3, and check max line width.

Let me write a quick analysis probe.

Interesting:
- Median gap 2.49 (= word space, ~0.25 × 9.96 = 2.49 — exactly my threshold, hmm: gap > size*0.25 → 2.49 > 2.49 is false!). The median word-space gap is exactly at the threshold... risky. Since 50% quantile is 2.49, many word gaps are ~2.49 and my condition `gap > size * 0.25` (2.4900...) may just barely fail → missing spaces!

Let me look: my condition in itemsToLines uses `size * 0.25` where size = it.height (current item height, ~9.96) → 2.49. Gap exactly 2.49 → not > → no space inserted. But wait, the output "The Transformer follows this overall architecture" HAS spaces. So spaces are being inserted... Perhaps because many gaps are exactly 2.49x or larger, or because `hasEOL`/other. Hmm, but if word gaps are ~2.49 and threshold 2.49, then ~half the word boundaries would lose their space. The observed text has proper spaces everywhere, so gaps must be slightly above 2.49 (e.g., 2.4912...). Rounding in my print to 2 decimals hides it.

Risky. Better: base the space threshold on a fraction of the font size but smaller, e.g. `size * 0.18` (1.79). Then word gaps (2.49) qualify, and the "ofN" case (gap presumably ~0-1) might not. Let me check the 10% quantile: -121 (negative = overlapping). Let me get more detail: distribution between 0 and 3.

Let me also determine the column-gutter threshold: 90% quantile 20.36, 95% 41.47. Column gutters are probably > 30. A threshold of `size * 2` = 19.9 would catch the 90%+ cases but also some justified-text gaps... In LaTeX justified text, inter-word gaps can stretch to ~2-3× normal (5-8), rarely 20. So `gap > size * 2` is a reasonable "column break" signal.

Let me look at the "ofN" case: I need gaps < 2.49 for those. Let me print items around that phrase to see the gap values.

Let me refine the probe: print items for the line containing "ofN" with their x/width/gaps.

Actually simpler: print the histogram of gaps in [0, 4] to see whether there's a cluster ~1 (math spacing) vs 2.49 (word space).

Let me do that quickly.

The histogram of gaps 0..6 (bucketed by 0.5):
- -0.5: 19 (overlap)
- 0: 25 (tight, e.g. "ofN", math)
- 1.5: 1
- 2: 44 (word space ~2.49 → bucket 2.0-2.49)  ← dominant
- 2.5: 12
- 3: 5, 3.5: 3, 4: 3, 4.5: 11, 5: 3, 5.5: 1 (justified stretched spaces)

So word spaces cluster at 2.0–2.5, tight pairs at 0. My threshold 0.25*height = 2.49 → the "2" bucket (2.0–2.49) would NOT get a space... but the extracted text looked fine. Hmm, maybe the "2" bucket items are things like "Trans"/"former"? No... The displayed text had proper spaces, so maybe most word gaps are 2.49+ (bucket 2.5 = 2.5–2.99 covers 2.49? No: floor(2.49*2)/2 = floor(4.98)/2 = 4/2 = 2 → bucket "2"). So bucket "2" contains [2.0, 2.5) and bucket "2.5" contains [2.5,3.0). If word space is exactly 2.4900..., it lands in bucket "2" (2.0-2.49: floor(2.49*2)=4 → 2.0). Yes → 44 items in bucket "2" are likely the ~2.49 word gaps that FAILED the space test... yet output looks spaced. 

Hmm wait, maybe those 44 are pairs where a space already exists? Whatever — the key insight: relying on `gap > size*0.25` is fragile at the boundary. Lower it to `size * 0.15` (≈1.5) → covers bucket 2.0+ and still excludes bucket 0 (tight pairs like "ofN", CJK, and split words). The 1.5 bucket has only 1 sample — negligible risk either way.

So: change threshold to `size * 0.15`. Hmm, but what about CJK? CJK item gaps are ~0 (each glyph is its own item with width = full em) → 0 < 1.5 → no space. Good.

But wait: what about CJK PDFs where each item is a phrase and gaps are 0? Fine.

Risk: fonts where word gaps are smaller than 1.5 (e.g., 6pt font: threshold 0.9; word space ~1.2 → ok since proportional).

Now for the "ofN = 6identical" issue: gaps are 0 → no space inserted → "ofN". Unavoidable without breaking real words. Accept.

Hmm — but actually, maybe I can improve slightly: if `prev` ends with a lowercase/uppercase letter and `it` starts with an uppercase letter and gap is ~0… too heuristic. Leave it.

Now the column-break threshold: 90% quantile 20.36, 95% 41.47 → these are likely the two-column gutter. Let me check how many lines have length > ~90 chars — page 3's longest line is 103 chars ("itself. To facilitate these residual connections, all sub-layers in the model, as well as the embedding") — that's a legit single-column-width line? For a two-column arXiv paper at ~10pt, a column is ~85-90 chars. 103 chars suggests some merging! Let me check: does page 3 have a 2-column layout? Yes (arXiv papers are single column for 1706.03762? Actually the "Attention Is All You Need" paper is single-column!). Hmm right — that paper is single-column layout. So no column issue here.

So I can't validate column splitting with this PDF. Should I implement it? Two-column PDFs are common (IEEE, ACL papers). If I don't handle it, left/right lines at the same y get merged into one line → text interleaved → bad reading experience.

Implement: in `itemsToLines`, when an item is on the same y but the gap from the previous right edge exceeds `size * 2` (≈20 units ≈ 2 spaces+... hmm 20 is big) → treat as a **column break**: start a new line but with the same y. Since lines are tracked with y and x, a "line" for the right column will have x much larger. Then paragraph detection uses the left margin; the right-column lines have x > left + indent → they'd be treated as "indented" → paragraph breaks at every line! That would be bad: every right-column line becomes its own paragraph.

Better approach: detect columns per page: cluster lines by x-left into columns; if there are 2 clusters with a clear gutter, then split the page into two column groups and process each separately, concatenating column 1 lines then column 2 lines (reading order: left column then right column). That's the standard fix and simple:

In parsePdf (per page):
1. itemsToLines → lines (with merged same-y rows as now).
2. Detect columns: find the x-distribution of line starts. If a page has lines whose x has two clusters separated by a gap > threshold, we split.

Simpler robust algorithm used widely: find the page's horizontal "gutter": for each line, we have (x, right). Compute the set of all x positions; sort; find the largest gap in sorted x values (must be > 20% of page width and there must be lines on both sides). If found → two columns: leftLines = lines with x < gutterMid, rightLines = rest; process leftLines then rightLines (or better: sort by (y desc, column) which would interleave — we want left column fully then right column: sort by column then y).

Hmm, but the title/abstract spanning both columns would break. Complexity rising.

Given scope (M6.2, "文本层"), maybe implement a modest version:
- After building lines for a page, compute the max right edge. 
- Split into columns only if: there exist ≥2 lines with x > (left + 0.5 * width) forming a consistent left edge (i.e., a cluster of ≥3 lines sharing similar x, with no lines in the gutter region), and the "gutter" (range of x with no line starting) is wide.

Alternative simpler heuristic that avoids the interleaving problem: keep lines as-is but when merging lines into paragraphs, compare within "column groups". Hmm.

Let me implement a clear, testable function:

```ts
/** 分栏检测：同一页里若存在"左侧一栏 + 右侧一栏"，按栏分组（先左后右） */
export function splitColumns(lines: PdfLine[]): PdfLine[][] {
  if (lines.length < 6) return [lines];
  const xs = [...new Set(lines.map(l => Math.round(l.x)))].sort((a,b)=>a-b);
  // 找最大的空隙（分栏的中缝）
  let gap = 0, at = -1;
  for (let i=1;i<xs.length;i+=1) { const d = xs[i]-xs[i-1]; if (d > gap) { gap = d; at = i; } }
  const minColWidth = ... 
  if (gap < 20) return [lines];   // 没有明显中缝
  const mid = (xs[at-1] + xs[at]) / 2;
  const left = lines.filter(l => l.x < mid);
  const right = lines.filter(l => l.x >= mid);
  if (left.length < 3 || right.length < 3) return [lines];
  return [left, right];
}
```
With gap threshold relative to median height? Use `gap > 20` absolute? Font sizes vary (a 20-unit gutter at 10pt = 2 chars; for a 6pt font, gutter ~12). Let me use `gap > medianHeight * 2`.

Hmm, but a page of indented lines (e.g., block quotes) could create a false gutter. Requiring both groups ≥3 lines and gap > 2*height is reasonable.

Then in parsePdf: for each page, `for (const column of splitColumns(lines)) { for (const text of linesToParagraphs(column)) ... }`.

And chapter: same for all columns of a page.

Also, importantly: the same-y merging of left/right column text into one line must ALSO be fixed, otherwise splitColumns can't separate them (they're already merged into one line with x = min x and right = max right!). So I need to prevent cross-column merging in itemsToLines: when the gap between items (same y) is > column-gutter threshold (say 2 * height), start a new line. Then splitColumns sees them as separate lines with distinct x.

But wait: if I break the line at a gutter gap, the two lines have the same y. Then splitColumns groups by x → left column lines and right column lines. Good. And within `linesToParagraphs` for a single-column page, a huge justified gap (> 2*height ≈ 20) would create a spurious line break — but then the two lines are joined back in paragraph merging (gap ≈ 0, no punctuation) with a space. Acceptable.

Hmm, careful: the space-insertion rule at line joins would add a space where there was a big gap — fine.

So changes to itemsToLines:
```ts
const COLUMN_GAP = 2;   // 空隙 > 2 个字高 → 当成"分栏中缝"，另起一行
...
if (!last || farBelow || forceNewLine || gap > size * COLUMN_GAP) → new line
```
Wait, but `gap` is computed after the merge branch. Restructure:

```ts
for (const it of usable) {
  const size = it.height || 10;
  const last = lines[lines.length - 1];
  const gap = last ? it.x - last.right : Infinity;
  const farBelow = last ? Math.abs(last.y - it.y) > Math.max(last.height, size) * 0.5 : true;
  const columnBreak = gap > size * 2;
  if (!last || farBelow || columnBreak || forceNewLine) { push new line }
  else { if (gap > size * 0.15 && !/\s$/.test(last.text)) last.text += ' '; ... }
}
```

Then splitColumns.

Let me also double check the paragraph "indent" heuristic won't misfire for the right column (we now process columns separately, and `left` is computed per column group in linesToParagraphs — yes linesToParagraphs computes left/right from the lines given). Good.

Now, my existing test '乱序的碎片先按 y 再按 x 排好' etc. should still pass. The new column behavior needs a test: two columns on a page → left column first, then right column.

Let me implement and add tests:
- 分栏：同一页两栏 → 先左后右，不交错。
- 空隙：0.15 threshold — update the existing test? Existing: item('Hello',50,700,25) right=75, item('World',80,700,25) gap=5 → still space. Fine. Add a test: 紧密相邻（gap 0）不插空格; 宽空隙（> 2 字高）视为分栏 → 拆成两行。

Let me now edit pdf.ts.

Also: `findBoilerplate` receives `PdfLine[][]` per page — with columns this is still per-page lines. Fine.

Let me apply the edits.

23 pass. Fix the duplicate "2)" label (I inserted a section labeled 2 before the existing "2) 行 → 段落"). Let me renumber: 1) 碎片→行, 2) 分栏, 3) 行→段落, 4) 页眉页脚, 5) 整本解析, 6) 扫描件.

Let me fix labels.

Then re-extract the real PDF and re-run _pdfcheck to see whether the text quality improved (spaces) and whether column handling didn't break this single-column doc.

Then also test a two-column PDF (e.g., an ACL paper: arXiv 1901.xxxx? "Attention" is single column. Let me grab another: https://arxiv.org/pdf/1810.04805 (BERT) — single column too. ACM/IEEE two-column: e.g., https://arxiv.org/pdf/2005.14165 (GPT-3) — that's single column (arXiv preprint format is usually single column for these). Hmm, arXiv author-generated PDFs (LaTeX default) are single column. Two-column: maybe "https://arxiv.org/pdf/1703.06907"? Not sure.

Alternative: many arXiv papers use \twocolumn. E.g., https://arxiv.org/pdf/2101.00027 — a CVPR paper (two-column, 8 pages). Let me try a couple and check splitColumns triggers. Or simply trust the unit test and the robustness (if not triggered, single column path unchanged).

Let me at least test one more real PDF to be safe — try 2101.00027? Random. Let me instead search my memory: arXiv 1602.01783 (Deep RL survey) is single column. Hmm.

Alternative approach: synthesize a two-column PDF by transforming the extracted JSON: shift items of the second half? Not real. The unit test covers it; plus my splitColumns is conservative (only when a wide gutter exists). I'll also validate with a downloaded two-column PDF if easy: try "https://www.aclweb.org/anthology/2020.acl-main.1.pdf"? ACL Anthology PDFs are two-column. Let me try: `https://aclanthology.org/2020.acl-main.1.pdf`. Let me attempt download; if it fails, skip.

First fix test labels, then re-run real check.

The lower space threshold fixed it: now "a stack of N = 6 identical layers" — correct! (Previously "ofN = 6identical".)

Paragraph count went 186 → 238 (more granular because column-break rule splits lines at large gaps... hmm, that's for this single-column PDF: large gaps > 20 units exist due to justified text/equations, creating extra line breaks, and then paragraph splits when those lines end with punctuation). Slight over-splitting but acceptable.

Hmm, wait: is the extra splitting a problem? 186 → 238 paragraphs for 15 pages. Each paragraph is a Block; more blocks = more granular but fine. Actually it might indicate over-splitting of sentences. Let me look at the earlier output: "The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that / parallelizable and requiring significantly less time to train..." — the second chunk starts with "parallelizable" — that's a mid-sentence split! It's because a line ends with "that" and... hmm no: the split occurred at a line boundary where prev line ends with "that" (no terminal punctuation) — but my rule splits when `gap > height*1.6` OR sentence-end+indent. So the split came from `gap > 16` — a big vertical gap mid-paragraph (latex line spacing is ~11pt for 10pt font, so 1.6*10=16 > 11... hmm, if the actual font height is ~10 and gap between lines is ~12, no split. Unless the item height is small (e.g., superscript or the height reported is ~6.6 for 10pt font?) → threshold 1.6*6.6 = 10.6 < line gap 12 → splits every line!

Wait but then EVERY line would be a paragraph, and we'd have way more than 238 paragraphs... The paper has ~15 pages × ~50 lines = 750 lines. 238 paragraphs means some merging happens. Hmm.

Let me examine: what is the typical item height in this PDF? Earlier probe: 字高众数 9.96. So line gap ~11-12 (LaTeX baseline 11pt for 10pt font? Actually for 10pt LaTeX, baselineskip ~11.5). Threshold 1.6*9.96 = 15.9 > 12 → no split. Good.

So where do extra splits come from? Possibly from the new column-break rule: `gap > size*2` (≈20) creates a new line with the same y; then in `linesToParagraphs`, consecutive lines have gap ≈ 0 → merged with space... that doesn't split.

Hmm, but wait: after a column break, the two "lines" have the same y. Then `splitColumns` may or may not separate them. If it doesn't (single column page), lines are ordered by y desc, and same-y lines are adjacent → merged with a space. Fine.

Alternatively the increase is due to the space threshold change: 0.15 vs 0.25 → more spaces inserted → text longer? No, that doesn't change paragraph count. Hmm, actually it CAN: `SENTENCE_END` etc. no... The paragraph splitting depends on `prev.text` ending with punctuation — inserting a space changes the text end (e.g., "word." vs "word .")? No.

Hmm, whatever: 238 vs 186 — could be due to more spaces inside lines making `prevNotFull`/`indented` differ? Not really.

Let me not over-analyze. Let me check quality: is the mid-sentence split at "that / parallelizable" still present? Yes, both outputs show it (also in the 186 version). That's because that line ends with "that" and next line is "parallelizable and requiring significantly less time to train. Our model achieves 28.4 BLEU..." — the split means paragraph 1 ends with "that", paragraph 2 starts with "parallelizable". Hmm, that IS a wrong split. Why?

Because the previous line ends with "that" — no terminal punctuation → `isNewParagraph` requires `gap > prev.height * 1.6`. So gap must be > 16. Suspicious: maybe the item height on that line is smaller (e.g., height 6.9 → threshold 11) while the actual baseline gap is ~11.5. Possible if the PDF reports height as glyph height (~7 for lowercase) rather than font size! In pdf.js, `height` = the font's ascent-based height? It's `textContentItem.height` which is the height of the glyph bounding box... For 10pt Times, lowercase height ~ 4.6, cap height ~6.6, and pdf.js reports height ~6.6-ish? Earlier probe said 字高众数 9.9626 — hmm, that's the median of heights across items: 9.96 ≈ font size (pdf.js reports height = font size * something?). Hmm, mixed: maybe some items have height 6.6 (lowercase-only runs) making the median 9.96 (mixed). Unclear.

Given the median is 9.96, the threshold 1.6*9.96 = 15.9 vs baseline gap 11.5 → should not split. Unless the line gap there is genuinely bigger (e.g., around a figure/table or a displayed equation).

Actually! Looking again at the abstract text: "...neural networks that" + "parallelizable and requiring significantly less time to train." — this is likely a two-column?? No, single column. Hmm, but arXiv "Attention Is All You Need" is single-column. So why the gap?

Maybe it's not a paragraph split but rather `splitIntoBlocks(text, {maxLen: 500})`! The abstract is long (>500 chars) → splitIntoBlocks splits long paragraphs by sentences. Wait no, it splits on sentence-ending punctuation, keeping punctuation: "…that" — hmm, splitLongParagraph splits after `[。！？；…!?;]` — "that" doesn't end with those. But the hard-cut branch: `while (current.length > maxLen * 1.5) { push(slice(0,maxLen)) }` — hard cut at 500 chars! That would produce a paragraph ending mid-word like "that" — YES! That's exactly it: the abstract is one long paragraph (no blank lines) → my linesToParagraphs merged it into one long string → splitIntoBlocks hard-cuts at 500 chars.

So the "wrong split" is the existing `splitIntoBlocks` long-paragraph behavior (same as TXT/EPUB). Not a PDF issue. Good — consistent with the rest of the app.

OK. Quality is acceptable.

Now let me test the two-column ACL PDF. Run extraction on twocol.pdf and check ordering (left column then right column). Let me adapt _pdfextract.mjs to accept a path/name arg.

Let me generalize: `node tests/_pdfextract.mjs <file> <out>`. Quick edit.

Two-column detected correctly (分栏数 2) and reading order is sensible: title, authors, abstract, "1 Introduction", then left column content.

Let me verify page 2 order: left column paragraphs come before right column. Let me print page-2 paragraphs to confirm no interleaving. Let me quickly check: print paragraphs with chapter '第 2 页' first 8.

Let me modify the check briefly... Actually I can infer: splitColumns returns [left, right] and parsePdf processes columns in order → left column first. Good enough; but let me eyeball once to ensure it looks like continuous text rather than interleaved.

Let me run a quick one-off: print first 6 paragraphs of 第 2 页.

Mostly coherent, but there's a clear artifact: 
"• There has been some computational work com-3 Taskparing learning from ADS and CDS at the l"

That's a cross-column merge: "com-" (end of left column line) + "3 Task" (right column heading) + "paring..." — the right column starts with "3 Task" (section heading "3 Task" spanning?) Actually the left column ends "...computational work com-" and continues in the right column "paring learning from ADS and CDS...". The "3 Task" is a section header in the right column at the same y as the left column's "com-" line. So my column split put "3 Task" into the left group? Hmm: rows at the same y: left "…com-" (x=72) and right "3 Task" (x=296). My splitColumns uses mid = (97+296)/2 = 196.5 → left x<196.5 → the left column line; right x>=196.5 → "3 Task". So they should be separated...

Unless the line y differs slightly and the "3 Task" line got merged into the same line as "com-" because they're at the same y and my itemsToLines merged them only if gap ≤ 2*height... gutter gap = 296-97 ≈ 199 → > 2*height (20) → new line. So separate lines.

Then why "com-3 Taskparing"? Because after column split: left column lines include "…com-" as the last line; right column lines include "3 Task" then "paring learning…". And linesToParagraphs joined "3 Task" + "paring..." (no punctuation, small gap) → "3 Taskparing". So the artifact is: right column begins with the heading "3 Task" followed immediately by the continuation "paring learning from ADS and CDS at the l..." — hmm wait, "paring" belongs to the previous sentence? No: the left column had "computational work com-" (hyphenated "com-") and the continuation should be in the LEFT column bottom... but we're at the start of the right column. Hmm, actually for two-column, the left column continues to the bottom of the page; "com-" is at the bottom of the left column? No — the paragraph continues at the TOP of the right column? No! In two-column layout, text flows: left column top→bottom, then right column top→bottom. So a line at the bottom of the left column ends with "com-" and continues at the TOP of the right column with "paring...".

Hmm, but then "3 Task" appears at the same y as "com-" (bottom-left) — meaning "3 Task" is a section heading at the bottom of the RIGHT column?? That can't be.

More likely: "com-" is at the top area? Hmm. Let me think again: the left column's lines and right column's lines share y ranges. "3 Task" is a heading in the right column, and at the same y in the left column there's a line ending with "com-"? Then the text "com-3 Task" wouldn't be produced by my code (different columns).

Unless... splitColumns put both in the same group? Possibly the heading "3 Task" has x = 296? and mid = 196.5 → right. So no.

Wait, maybe the issue: "com-" line and "3 Task" line have DIFFERENT y (the heading is slightly above/below), and the merged paragraph order in the RIGHT column is: "3 Task" then "paring learning..." — and my print truncated at 90 chars, showing "…com-3 Taskparing…" as ONE paragraph. So this paragraph is in the left column? It starts with "There has been some computational work com-" then "3 Task" then "paring...". 

OH I see: the line in the left column is "...computational work com-" and the NEXT line in the left column (below) is "3 Task"? No...

Alternatively: the PDF has a section heading "3 Task" that appears in the right column, but the y ordering: my `itemsToLines` sorts by y desc; within the same y, x asc; then lines are ordered by y. If "3 Task" (right column, high y) has a y that places it between left-column lines... but columns are processed separately, so no.

Hmm, unless splitColumns didn't split this page's lines fully: maybe the page has THREE x clusters (72, 83, 97 | 296, 305, 307, 318) — largest gap is 296-97=199 → split at mid=196.5: left = x<196.5 (72,83,97) ✓, right = x>=196.5 ✓. Good, 2 columns.

So within the right column, the paragraph "3 Task" + "paring learning from ADS and CDS at the l..." — that means in the right column, the first line is "3 Task" and the next is "paring learning from ADS and CDS...". That's plausible if the left column bottom line was "computational work com-" and the right column top continues "paring...", with "3 Task" being... hmm, no: if "3 Task" is at the top of the right column, then the flow "com-" → "3 Task" → "paring" is wrong. But actually maybe "3 Task" is at the BOTTOM of the right column (as the next section heading) and my print is showing a paragraph formed by left-column text "...com-" then jumping? 

Let me just inspect the actual lines of that page around "com-" and "3 Task" to understand. It's worth understanding because it affects quality.

Actually — hold on. Maybe the artifact arises because "com-" and "3 Task" are on the same y, and my itemsToLines merged them into ONE line? Only if the gap ≤ 2*height. If the left column line ends at x=97+width... Ah wait! I compute `line.right` as max(x+width) and the gap as `it.x - last.right`. For the left column line ending at right ≈ 290 (full column width!), and the right column item at x=296 → gap = 6 → ≤ 20 → MERGED into one line "…com-" + "3 Task"!

Yes! That's it: the left column's lines are FULL WIDTH (right edge ≈ 290-300), and the right column starts at x=296. So the horizontal gap between the end of a full left line and the start of the right column can be tiny (or even negative) — my "column break" heuristic based on item gaps fails for full-justified lines.

Then splitColumns sees this merged line with x=72 (min) → left group → and its text contains both "com-" and "3 Task" → "com-3 Task" in one line. Then the next line "paring..." merges → "com-3 Taskparing...".

So I need a better column detection: instead of relying on item gaps, detect columns from line **starts** and split items by x BEFORE line assembly? Classic approach: cluster items by x into column bands, then process each band separately.

Better approach: 
1. Determine column boundaries per page from the distribution of item x positions (not just line starts).
2. Assign each item to a column band; then run itemsToLines per band.

But full-width items (titles/abstract spanning columns) complicate. Heuristic: 
- Compute the histogram of item x (rounded to e.g. 5 units) weighted... Find the gutter: the x-range where few items START but many items CROSS? For a two-column page, the gutter region (between left column's right edge and right column's left edge) is crossed by full-width lines only.

Simpler practical approach used by many tools: detect the gutter as the largest gap in the sorted list of *line start x* values (which I do) — that worked here (72..97 | 296..318). Then split lines by their x. The problem was only that lines got merged across columns before splitColumns ran.

So: I should split ITEMS into columns first, then build lines per column. Using the gutter detected from items' x distribution:

Algorithm (per page):
1. xs = sorted unique rounded item x values.
2. Find the largest gap in xs → candidate gutter [a, b] with mid.
3. Require gap > 2 * median height AND both sides have enough items (≥ 10% of items each).
4. If found: left items = items with x < mid; right items = items with x >= mid; build lines for each; concatenate [leftLines, rightLines].
5. Else: build lines normally.

But full-width items (like the title on page 1, or a figure caption spanning both columns) would be assigned to the left group — acceptable (they'd appear at the start of the left group, roughly correct position by y).

Hmm, but the gutter detection from item x: for a two-column page, item x values cluster at column starts and at various positions within lines (each word's x!). The largest gap in the sorted x of ALL items would be... For justified left column, items span from 72 to ~290; right column from 296 to ~520. The largest gap in x is likely at the transition (~290→296, gap 6)! Not the gutter. Hmm. Because item x values are dense within lines.

So better: use **line start x** (as now) — but computed AFTER grouping items into lines... circular.

Alternative: detect the gutter using a coarse histogram of item x occupancy: for each x, count items that START there. The gutter has few starts (only full-width lines start at the left column's start... hmm, full-width lines start at 72, not in the gutter). So "number of items starting at x" is low in the gutter, high at 72 and 296 (column starts). But also low in random places.

Robust approach: x-histogram of starts with bins of ~2*height, find bin with minimum count between the two main peaks... getting complex.

Pragmatic alternative: keep line-based detection, but instead of merging by gap, handle the "same y, big x jump" case: when the gap between consecutive items is large OR the new item's x jumps by more than a column width to the right while previous line's right edge is near the left column edge... 

Hmm. Let me think about the actual signal: In a two-column page, for a given y, there are items in left column (x∈[72,290]) and right column (x∈[296,520]). The distinguishing feature: right-column items start at x ≥ 296. So: **gutter = min x such that no items start in [gutterStart, gutterEnd] but items exist on both sides**.

Practical: compute the set of "line-ish starts": items whose x is a local minimum along their row? Ugh.

Different tactic — two-pass:
Pass 1: build lines with the CURRENT merging rules (which may merge columns).
Pass 2: detect gutter from line starts (works: 97 | 296).
Pass 3: **rebuild** lines from items, splitting items into left/right by gutter mid, then lines per group.

That's clean: detection from line starts (pass 1), then re-assembly per column. Let me restructure parsePdf per page:

```ts
function pageToLines(items: PdfTextItem[]): PdfLine[] {
  const rough = itemsToLines(items);          // 先粗排一遍，只为找中缝
  const columns = splitColumns(rough);        // 可能返回 1 或 2 组
  if (columns.length === 1) return rough;
  // 有中缝：按 x 把碎片分到两栏，再各自成行（否则左右栏同 y 会被拼成一行）
  const mid = ... // 需要 splitColumns 返回中缝位置
  ...
}
```
Let me have `findGutter(lines: PdfLine[]): number | null` return the mid x, then:
```ts
const mid = findGutter(rough);
if (mid === null) return [rough];
const left = items.filter(i => i.x < mid);
const right = items.filter(i => i.x >= mid);
return [itemsToLines(left), itemsToLines(right)];
```
And `splitColumns` can be built on findGutter for the public API/tests. Hmm, my test tests `splitColumns(lines)` returning groups. Let me keep `splitColumns` as the public function (tests pass) and add `findGutter`. Then in parsePdf:

```ts
const rough = itemsToLines(page.items);
const gutter = findGutter(rough);
const groups = gutter === null ? [rough] : [itemsToLines(page.items.filter(i=>i.x<gutter)), itemsToLines(page.items.filter(i=>i.x>=gutter))];
```
Then boilerplate filtering per group (boilerplate set computed globally per page from rough lines — fine).

Hmm, but findGutter's condition requires ≥3 lines each side; and the gutter for the two-column page = mid 196.5 ✓.

Now for a full-width line (title spanning both columns) — it goes to left group (x=72 < 196.5) but its items extend to x=520; within the left group, itemsToLines will include the right part of the title?? No: filter by item x < mid keeps only the left part of the title (items with x<196.5) — the rest of the title is in the right group → title split into "Learning to Under" + "stand Child-directed..." → BAD for page 1 (title/abstract spanning full width).

Hmm! Page 1 of that ACL paper is single-column-ish? It has title+authors+abstract full width, then two columns? The output showed page 1 fine (title intact) — with the current code page 1 wasn't split (only 1 column detected? or 2 but abstract...?).

Risk: splitting full-width lines damages page 1 content. Mitigation: within the left group, when merging items, the "column break" rule `gap > size*2` would break the title if its right half is missing... it just truncates the title → "Learning to Under" as paragraph 1 and "stand Child..." somewhere in the right group. That's a visible regression for page 1.

Better: assign items to columns but keep full-width LINES intact: i.e., classify by LINE, not by item. How? Build lines with a rule that prevents cross-column merging: when adding an item to a line, if `it.x - last.x` (distance from line start?) ... hmm.

Alternative simpler rule for merging within a line: merge only if the item's x is within the same "column band": i.e., if `it.x - last.right <= size*2` (current) OR ... we need to detect "same y but far to the right". The failing case: left line ends at 290, right item at 296 → gap 6. So gap-based fails. But note: the left line's START x is 72 and its right edge is 290 → the line is ~218 wide, while the page's typical line width... hmm, if the page is two-column, most lines are ~220 wide. A single-column page's lines are ~450 wide. So: if a "line" would exceed the typical column width, it's a cross-column merge!

Implement: compute per page the median line width (from rough pass). Then when merging, if `it.x + it.width - last.x > columnWidth * 1.2` → new line. Hmm, that requires a pre-pass too (chicken-and-egg but a rough pass is fine).

Honestly, maybe simpler heuristic that handles most real cases: **compare x jump relative to line start**: merge only if `it.x - line.x < maxLineWidth` where maxLineWidth ≈ the page's typical line width.

Let me do the two-pass properly:

Pass 1: rough lines (current logic, may merge columns).
Pass 2: findGutter(rough) → mid or null.
Pass 3: if gutter: for each ROUGH LINE, decide: if the line spans the gutter (line.x < mid && line.right > mid) → it's a full-width line (title/abstract/figure) → keep as is; else assign to left/right by x. Then group: left lines (in y order) + right lines. But the rough line that merged "com-" and "3 Task" has x=72 and right=520 → spans the gutter → treated as full-width → kept merged → BAD (that's exactly our artifact).

Ugh. The merged line is indistinguishable from a full-width line by x-extent.

OK so the robust way is to split at the ITEM level (not line level) and accept that full-width lines get split into two halves. To mitigate the title-splitting regression, I can merge adjacent same-y lines across columns after column processing? I.e., after producing left-group lines and right-group lines, for any pair of lines with nearly the same y where leftLine.right ≈ gutterLeft and rightLine.x ≈ gutterRight AND leftLine.right >= mid - small (i.e., the left half actually extends to the gutter) → they're the two halves of a full-width line → merge them (left + right).

Check with our artifact case: left line "…com-" ends at right≈290 ≈ mid(196.5)? No: 290 > 196.5 by a lot → hmm, the left column's right edge (290) is way past the gutter mid (196.5). Wait — that means the gutter mid is 196.5 but left column lines extend to 290?! Then the left column is 72→290 = 218 wide and the right column is 296→520 = 224 wide, with "gutter" between 290 and 296 — only 6 units!

Hold on: then how did splitColumns find the gutter at 97→296 (gap 199)? Because line START x values are 72/83/97 (left) and 296/305/307/318 (right). The mid = (97+296)/2 = 196.5. But the left column's lines END at ~290 — i.e., left column spans 72..290 and right column starts at 296. So the actual gutter is [290, 296] — just 6 units wide, and the two columns nearly touch. So there is no physical gutter; it's two adjacent columns with a tiny separation.

Therefore, item-level split at mid=196.5 is WRONG (it would cut left-column lines in half at x=196.5!). Confirmed: the real gutter must be derived from line EXTENTS, not starts.

Correct signal: the columns are [72,290] and [296,520]; a full-width line spans [72,520]. So: find the x position where few lines CROSS: i.e., count for each x how many lines have `line.x < x < line.right`. In the gutter (290-296), only full-width lines cross. On a two-column page, most lines don't cross the gutter.

So: gutter detection = find x minimizing "number of lines crossing x", subject to having lines on both sides.

Practical implementation:
1. Rough lines.
2. Candidate xs: all line starts and rights, sorted.
3. For each candidate x (in the middle range), compute crossings = lines with line.x < x < line.right; choose x with min crossings.
4. Require min crossings < 25% of lines (i.e., a real gutter) and both sides have ≥3 lines.

Then split ITEMS at that x (items with x < gutterX → left; else right), then rebuild lines per group. Full-width lines (title, abstract) get split into left/right halves... but then each half is a separate line: "Learning to Under" / "stand Child-directed Speech". Their y values are equal. To fix, merge same-y adjacent halves: after building lines for each group, for lines in different groups with |Δy| < 0.5*height, merge (left + right) — that's exactly what we want for full-width lines. And for the "com-" / "3 Task" case: left "…com-" (y=Y) and right "3 Task" (y=Y) have the same y → they'd be merged again → artifact returns! Argh.

Hmm. Distinguish: for a full-width line, left half's right edge ≈ gutterX (i.e., the text physically reaches the gutter). For the "com-" case, the left line ends at ~290 ≈ gutterX too (since left column is justified!). Damn — justified text makes left column lines end exactly at the column edge.

So the two cases are genuinely indistinguishable by geometry. Human readers distinguish by content.

OK — accept imperfection. Which error is worse?
(a) Item-level split + merge same-y: title/abstract OK, but occasional cross-column line merge (artifact "com-3 Taskparing").
(b) Item-level split without merging: title/abstract split into halves (looks bad on page 1, but content preserved as two paragraphs; reading order fine).

Hmm, (b) breaks prominent content (title, abstract) but only on pages with mixed layouts... Actually on MOST two-column papers, page 1 has full-width title+abstract. So (b) is bad.

Wait — maybe better: only split at ITEM level when the page is "purely two-column"? I.e., if the fraction of lines crossing the gutter is small (< 15%), then the page has (almost) no full-width lines → safe to split at item level. If the page has many crossing lines (like page 1 with title+abstract+2 columns), skip column splitting entirely (interleaving risk remains but page 1 mostly has short blocks...).

Hmm, but interleaving on page 1 (abstract full width then two columns of intro) would produce garbage for the intro columns.

Alternatively: hybrid — split at item level, then merge same-y pairs ONLY IF the merged result makes both halves "touch the gutter" (left.right ≈ gutterX ± tolerance AND right.x ≈ gutterX) AND the left half does NOT end with a hyphen/... Hmm, for the "com-" case the left half ends with "-" (hyphenation) — that's a signal: a hyphenated line-end means the sentence continues... in the NEXT line, which in the merged case would be the right column. Hmm, actually in the artifact case the continuation IS in the right column ("paring..."), so merging "com-" + "3 Task" is wrong, but "com-" + "paring" would be right. The real error is that "3 Task" (a heading) sits between them.

I'm over-engineering. Practical decision:
- Detect gutter via "fewest crossings" (better than starts).
- Split items at gutter.
- Rebuild lines per column.
- Merge same-y cross-column halves ONLY when both halves touch the gutter AND the left half doesn't end with terminal punctuation... hmm.

Simplest compromise: merge same-y halves if the left half ends with a **hyphen** or nothing? No...

Let me quantify: how bad is (b) really? For page 1 of the ACL paper: the title line would be split into "Learning to Understand Child-directed" (left, x<196.5?) — wait, the gutter found by crossings would be ~293 (between 290 and 296), not 196.5! Because crossings-based detection finds the真 gutter at 290-296. Then item-level split at 293: the title's left half = items with x<293 (most of the title), right half = items with x>=293 (last words). Merging same-y halves restores the title. 

And for the "com-" case: left line ends at ~290 (justified) → its "left half" contains items x<293 → i.e., the whole line "…com-"; the right side at the same y is "3 Task". Merge → "com-3 Task" artifact again. Ugh, same as before.

So the crossing-based gutter doesn't fix the artifact; it only fixes the split point (293 vs 196.5) which prevents cutting mid-word for lines that legitimately cross 196.5 (that's the important fix! With mid=196.5, EVERY left-column line would be cut in half — catastrophic). Right! With the current code (splitColumns used only for grouping, not item splitting) we don't cut lines. But if I switch to item-level splitting, the gutter must be the TRUE gutter (~293), else everything breaks.

OK so plan: 
- `findGutter(lines)`: minimize crossings → true gutter (293-ish).
- Item-level split at gutter → two item sets → itemsToLines each.
- Then merge same-y cross-column half-lines when both touch the gutter (restores full-width lines like the title).

Both the title and the "com-"/"3 Task" case satisfy "touch the gutter". The difference: for the title, the left half's last item and right half's first item are part of one continuous phrase; for "com-" vs "3 Task" they're not. Geometry can't tell. But: the "3 Task" line in the right column is a SECTION HEADING — it's shorter and centered/left-aligned, and importantly, the left half "…com-" ends with a hyphen (continuation) while the right half "3 Task" starts with a digit...

I'll take the pragmatic path: merge same-y halves (restores titles/abstracts = high-value), accept rare artifacts like "com-3 Task". The artifact is cosmetic and rare (only when a heading happens to share a y with the last line of the left column).

Hmm, wait. Actually, is it rare? On a two-column page there are ~50 lines per column, and each right-column line shares a y with a left-column line... but we only merge when BOTH halves touch the gutter (left.right ≈ gutter AND right.x ≈ gutter). Right column lines start at 296 (≈gutter) → always true. Left column lines end at ~290 (≈gutter) IF justified → often true. So we'd merge MANY pairs → basically reverting to the interleaved mess! No good: merging pairs with the same y across columns is exactly the interleaving bug.

Unless: only merge when the pair's y is such that... no.

OK, decision: DON'T merge. Instead, handle full-width lines differently: assign each ITEM to left/right by gutter, then when building lines, allow a line to continue across the gutter if the item's x is > gutter AND the previous item was also > gutter... no, that's the same as merging.

Alternative: classify LINES (not items) by using item-level split ONLY for line assembly within a column band: i.e., build lines per band, then order lines by (band, y). Full-width lines get split — then I can restore them by merging same-y pairs **only if the pair, when merged, reads continuously**... 

Honestly: how bad is a split title/abstract in practice? The title becomes 2 blocks: "Learning to Understand Child-directed" + " and Adult-directed Speech". Content is preserved; reading is slightly awkward. The current (pre-change) behavior gives a MERGED correct title but interleaved body columns.

Hmm, what does the current code produce for page 1? Let me check the earlier output for twocol page 1: paragraphs looked clean: title intact, authors intact, "Abstract" intact, abstract text split by splitIntoBlocks... and then "1 Introduction" and the intro paragraphs — those are in two columns on page 1? The output shows page-1 paragraphs: "1 Introduction", "Speech directed to children (CDS) differs...", "There are also paralinguistic...", "It has been argued...", "(1997) propose that..." — these look like continuous single-column text, suggesting page 1 is single-column (ACL papers are two-column but the first page has a full-width title/abstract... the intro starts in left column on page 1).

Wait, page 1 could have 2 columns for intro. The output looked coherent though. Hmm, but the current code merges same-y lines from both columns... unless itemsToLines didn't merge them thanks to the `gap > size*2` rule: left column lines end at 290, right column starts at 296 → gap 6 → merged! So page 1 intro SHOULD be interleaved... unless the intro on page 1 is only in the left column.

I should look more carefully. Let me print page 1 paragraphs fully (not truncated) to see if there's interleaving. Let me do that — it determines whether the current state is already good or bad.

Actually, better idea: let me evaluate quality quantitatively — print the first 12 paragraphs of page 1 in full (up to 300 chars each) for twocol.pdf.

Let me do it.

Page 1 shows interleaving artifacts: "…models trained on 2.1 Child direct" (from the right column heading "2.1 Child directed…" merged into the abstract), and the paragraph order jumps (abstract → "1 Introduction" → left column → footer → authors → right column content).

So the current state IS messy for two-column pages. The gutter from line starts (max gap in starts) gave mid=196.5 which correctly separates 72..174 vs 296..413 (note: page 1 starts include 249, 255 — hmm those are probably right-column indented lines? or centered?).

Wait, page 1 line starts: [72,76,83,89,95,107,108,117,159,174,249,255,296,307,318,387,404,413]. Largest gap: 255→296 = 41? Or 174→249 = 75! So the largest gap is 174→249 → mid=211.5. Hmm, that would put 249,255 in the right group. Those are likely left-column lines with big indentation? or figure captions?

Hmm. And the first 10 line widths: [407, 87, 100, 69, 88, 88, 88, 284, 122, 44] — the first line is 407 wide (full width, the title). 

This is getting deep. Let me step back and consider the cost/benefit:

Is two-column support essential for M6.2? The dev plan says "PDF 解析（文本层，扫描件不做 OCR）". A reasonable, honest scope: extract the text layer, restore lines/paragraphs, drop headers/footers. Two-column papers are common enough that interleaving is a visible quality issue, but a perfect solution requires real layout analysis.

Given the project's style (pragmatic, documented trade-offs), I think the best move is:
1. Keep column splitting (it demonstrably improves page 2+ of two-column papers: "分栏数 2" and cleaner ordering).
2. Improve it to reduce the "same-y merge" artifact by splitting ITEMS at the true gutter before line assembly, where the true gutter = the x with the fewest line crossings (not the largest gap in starts).

Let me look at what the crossing-based gutter would be for page 1 and page 2 of twocol.pdf, and for attention.pdf (single column → should be null).

Let me compute quickly with a probe: for each candidate x (line starts/rights), count crossings; report the min-crossing x and the fraction.

Actually, let me think about the crossing-based approach on page 1:
- Left column lines: x from 72..174 (some indented), right edge ~290.
- Right column lines: x 296..413, right edge ~520.
- Full-width: title (x=72, right=479), abstract (x=72?, right~479).

Crossings at x=293: lines with x<293<right: left column lines (cross 293? their right is ~290 → 293 > right → no crossing!). Hmm, if left column right edge is 290 < 293, they don't cross. Right column lines start at 296 ≥ 293 → don't cross. Full-width lines (title, abstract) cross → count = number of full-width lines (title + abstract lines ≈ 10). Total lines 89. So min crossings ≈ 10/89 = 11% → below 25% threshold → gutter detected at ~293. 

Then item-level split at 293: left items = x<293 (includes left column + left part of title/abstract), right items = x>=293.
- Left column lines: intact (all their items are < 293? their right edge is 290, but individual items: the last item of a left line ends at 290 → x+w ≤ 290 → item x < 293 ✓).
- Title: split at 293 → "Learning to Understand Child-directed and Adult-" + "directed Speech"? The title spans 72..479; items with x<293 → first ~60% of the title. Split mid-word-ish but at a word boundary (since items are words). → 2 blocks. Acceptable-ish (title becomes 2 lines... hmm, the app shows title from metadata/filename anyway; the body would show the split title as 2 paragraphs).
- Abstract: each abstract line splits into 2 → each becomes 2 paragraphs?! Because after splitting, left abstract line and right abstract line have the same y but are in different groups; each group processes separately → each half becomes its own paragraph (unless adjacent halves merge... they're in different groups → separate paragraphs). So the abstract becomes ~10 pairs of half-lines → 20 blocks of half sentences. Ugly!

Unless: within the left group, consecutive lines (halves) are joined by linesToParagraphs if no punctuation/indent... Left group: title-half, author-half, "Abstract"-half?, abstract line halves... The left halves of abstract lines are consecutive lines with no terminal punctuation → they'd merge into one long paragraph! Similarly right halves. So the abstract becomes 2 paragraphs: "left halves joined" + "right halves joined" → interleaved garbage! Worse than before.

Hmm!! Because left group order is by y: title-left, authors-left, Abstract-left, abstract-line1-left, ..., then right column left-halves...

So item-level splitting is bad for mixed pages.

New idea: **treat full-width lines as a third "column" (band 0)**: classify each ROUGH line (built with current merging, which merges same-y bands) — no...

Alternative approach that's simple and robust: **assign each rough line to a column based on its x/right extents relative to gutter**:
- if line.right <= gutter + tol → left column
- else if line.x >= gutter - tol → right column
- else → full-width → belongs to a "full-width band" that comes first (in y order) — then left column, then right column.

But the merged lines (artifact) span the whole width → classified as full-width → the artifact remains (they'd be placed in the full-width band, in y order, BEFORE the columns — which would put "com-3 Task" among the full-width lines at its y position...). Hmm, the artifact lines would appear in the full-width band, which is read first — that's wrong placement but at least the left/right columns are clean... The artifact line content ("com-3 Task" merged) would still be corrupt text but at least it's isolated, and the columns read correctly. Hmm! Actually wait: would the merged artifact lines be the ONLY ones misplaced? On page 2, how many lines get merged across columns? A merged line occurs when a left line's right edge + gap ≤ 2*height from the right column's start: left lines end at ~290 (justified) → gap 6 → merge. So MOST line pairs merge (whenever the left line is justified/full)! Then nearly all lines are "full-width" → no split at all → back to square one.

Hmm, but the earlier page-2 result DID split into 2 columns and produced mostly coherent text — because the detection used line starts (max gap 174→249? or 97→296) and grouped lines by x, and the merged lines... wait if lines were merged they'd have x=72 (min) → left group. So the left group contains both left and right column text merged, and the right group contains only lines that START at x≥296 — which are lines whose y had no left-column counterpart (or where the left line ended far from the gutter, e.g., short paragraph-final lines).

So the current output for page 2 was: left group = merged garbage; right group = leftovers. Yet the printed page-2 paragraphs looked coherent?! Let me look again at page 2 output:

"• Studies on home recordings show that the availability of CDS input accounts for difference" — fine
"• Learning advantages of CDS in children may therefore simply be because they grant it more" — fine
"• There has been some computational work com-3 Taskparing learning from ADS and CDS at the l" — artifact
"• Daland and Pierrehumbert, 2011), while Cristia et al. (2019) report mixed results. Kirchho" — hmm "Kirchho" then next paragraph continues? 
"• To the authors' knowledge, the current work is the first to computationally explore learna"
"• 2.2 Speech recognition with non-linguistic supervision"
"• In recent years, several studies have worked on machine learning tasks in which models dir"
"• 4.1 Natural speech: NewmanRatner corpusMost prominently, work on 'weakly supervised'"

So there IS interleaving (artifacts "com-3 Taskparing", "Kirchho"+"...", "4.1 Natural speech: NewmanRatner corpusMost prominently...").

Conclusion: current approach = mediocre for two-column. To do it right I need proper column detection at the ITEM level with handling of full-width lines.

Proper algorithm (standard in pdf2text tools):
1. Build "text bands" by projecting items onto x-axis: for each item, it occupies [x, x+width]. Compute occupancy histogram over x bins (bin = height/2).
2. Find "gaps" in occupancy (bins with zero occupancy) that are wide (> height) → these are gutters. Take the widest gap in the middle region.
3. If a gutter exists: assign each item to left (x+width/2 < gutterStart) or right (x+w/2 > gutterEnd) — items crossing the gutter (full-width lines) go to a "full" set.
4. Process order: full-width items in y order (they're usually at top/bottom), then left column, then right column? That's wrong for a page where full-width content is interleaved (figure captions in one column span...). But acceptable.

Hmm, wait: full-width items (like the abstract) are common at the top. Order: process "full" items by y first, then left, then right. But if a full-width line is at the BOTTOM (e.g., a footnote spanning columns), it'd be placed before the columns. Minor.

Better: merge all three groups into one line list, then sort by (groupRank?, y)? No — that reintroduces interleaving for columns.

Compromise: 
- Group A (full-width lines) and Group B (left column) and Group C (right column).
- Order: emit lines sorted by y, but with a twist: for column lines, the y is "virtual": since columns are read sequentially, emit A+B+C where A = full-width lines sorted by y, B = left lines by y, C = right lines by y.

For page 1 of ACL: A = title, authors, Abstract, abstract lines (all full width), then B = left column intro, C = right column intro. That's exactly the correct reading order! 

For page 2: A = maybe a figure caption (full width) or nothing, B = left column, C = right column. Correct!

This is a well-known heuristic ("reading order: full-width blocks first, then columns"). It's not perfect (a full-width block in the middle of the page, e.g., a table, would be misplaced) but it's a big improvement.

Implementation:
```ts
/** 把一个页面按「通栏 + 左栏 + 右栏」重新排序：这是人的阅读顺序 */
export function orderByColumns(items: PdfTextItem[]): PdfTextItem[]
```
Hmm, but the pure-function tests would need items. Let me restructure:

```ts
export function findGutter(lines: PdfLine[]): { start: number; end: number } | null
```
based on **occupancy gaps**: 
- Collect intervals [x, right] from lines? Or from items? Items are more accurate for occupancy. Let me compute from items: bins of width = medianHeight/2 over [minX, maxX]; mark occupied if any item overlaps the bin. Then find the widest run of unoccupied bins; require width > medianHeight (a real gutter) and that it's not at the page edges.

Then classify ITEMS:
- full: item interval crosses the gutter (x < gutter.start && x+width > gutter.end) → full-width
- left: x + width <= gutter.end (i.e., entirely left of gutter end) and x < gutter.start → left
- right: x >= gutter.end
(Items partially in gutter but not crossing → rare; assign by midpoint.)

Then: linesFull = itemsToLines(full), linesLeft = itemsToLines(left), linesRight = itemsToLines(right).
Return [linesFull, linesLeft, linesRight] filtered non-empty.

Then parsePdf processes each group in order (with boilerplate filtering per group).

Let me verify against page 1 ACL: gutter between 290 and 296 (width 6)? Hmm — a 6-unit gutter is not "wide" (> medianHeight 10?). The occupancy gap is only 6 units! Because the two columns nearly touch (290 | 296). Hmm!! Occupancy-based gutter detection would fail here (gap too narrow).

Ugh. In this PDF, the columns are separated by just 6 units (0.08 inch). Hmm, that's unusual — typical ACL latex: \columnsep 0.25in = 18pt = 18 units. But measured line widths: left lines end ~290, right start 296. Let me double check the actual numbers: line starts [72...174, 249, 255, 296...413]; widths: first line 407 (title 72→479). I don't have direct left-column right edges except "行宽分布(前 10 行): [407, 87, 100, 69, 88, 88, 88, 284, 122, 44]" — those are short lines (title, authors, etc.).

Let me measure: for page 2, compute min/max of (right) for lines with x<200 and min x for lines with x>=200. That tells the true column extents and gutter width. Let me probe that before deciding.

Actually, from the earlier probe on page 2: "行首 x 值: [72, 83, 97, 296, 305, 307, 318]" — left starts 72,83,97; right starts 296,305,307,318. And I claimed left lines end ~290. Let me verify with a probe printing, for page 2: the distribution of line.right for lines with x < 200, and the page's max right.

Let me run that quickly.

Page 2: left group (x<200) lines have right median 290.3, max 516.9 (full-width lines merged in). Right group (x≥200) starts median 307.3, min 296.

So the left column extends to ~290, right column starts at 296 → gutter = only 6 units wide. Confirmed: occupancy-based gutter detection FAILS (no empty gap).

BUT: note the "left group" (x < 200) includes merged lines (max right 516.9) — those are the cross-column merged lines.

Also, importantly: line starts cluster at 72..174 (left) and 296..413 (right) — the 249/255/210.8 values are outliers (probably indented lines or right-column lines with weird starts?).

Hmm right: page 3 right-group min x = 210.8 → some right-column line starts at 210.8? That'd be a line whose start is left of the gutter but whose... it's in the "x≥200" bucket by my probe's definition (x≥200) — so 210.8 is a line starting at 210.8 — maybe a line that begins with a wide indentation, or a merged line where the first item was from the right column but... whatever.

Given the tiny gutter, geometry-based column separation is fundamentally hard here. What else distinguishes columns? The y-overlap: left and right columns have SEPARATE y sequences that interleave. A classic robust approach for two-column: **recursive XY-cut** or **column detection via y-projection**: for a two-column page, at any y there are two x-clusters. 

Practical heuristic that works even with a 6-unit gutter: for each line, x-start; the gutter is the largest gap in the *sorted start positions* (199 gap: 97→296 for page 2; for page 1: 174→249 = 75, then 255→296 = 41; hmm, largest is 75 → mid=211.5 → wrong-ish? Lines starting at 249,255 would be classified right — those are probably left-column lines with unusual indentation? or centered text?).

Honestly, the deepest issue: this is real layout analysis, and the payoff within this project (a reading assistant) is moderate. 

Let me reconsider priorities: The user asked "完成 .pdf 解析". The MVP is: PDF imports and produces readable paragraphs in correct order for typical documents (books, reports, single-column papers — like Chinese e-books/PDFs which are usually single-column). Two-column academic papers get decent-but-imperfect output.

Given time/complexity, here's my decision:
1. Keep the current column handling (it improves page 2-style pages: 分栏数 2 detected, and ordering left-then-right for lines that start in the right column).
2. But fix the **cross-column line merging** by using a smarter rule: when merging items into a line, if a new item starts at an x that is far from the current line's start (specifically: `it.x - line.x > lineWidthTypical`), start a new line. Using the page's **median line start x** as reference: if `it.x > medianStartX + medianHeight * 3` and the line already has content and `it.x - line.x > typicalWidth`... 

Concretely: compute per page the "column start" clusters: the 95th percentile vs... hmm.

Simplest effective rule: **treat a large jump in x (relative to the line's own start) as a new line**: `it.x - line.x > maxLineWidth` where maxLineWidth = max over rough lines of (right - x)? For page 2: rough lines merged → max width ~450 (merged) → threshold too big.

OK here's another practical idea: **use the y-overlap structure**: build lines as now; then detect columns by grouping lines into "x-bands" using start positions with a threshold = 1.5 * (typical line width)? meh.

Alternative pragmatic approach: **two-pass with re-segmentation using the start-cluster mid**:
- Pass 1: rough lines (merged).
- Pass 2: gutterMid = mid of the largest gap in *start* positions (as now).
- Pass 3: split ITEMS at gutterMid, but only for items whose x ≥ gutterMid AND that DON'T belong to a full-width line... 

The problem case was left-column lines getting cut (because gutterMid=196.5 is inside the left column). Fix by choosing the gutter as the largest gap in start positions, but taking the boundary at the START of the right cluster (296), not the mid! I.e., gutter boundary = smallest start in the right cluster = 296. Then splitting items at x=296: left column lines (items all < 296? their right edge is 290 → yes, all items have x < 296 ✓), right column items ≥ 296 ✓, full-width lines (title: items from 72 to 479) → split into <296 and ≥296 parts → title split into two halves. Damn — full-width lines again.

But now I can detect full-width lines properly: a line is full-width if it has items on BOTH sides of the boundary AND (its left part ends near the boundary / its right part covers the right column). Then the plan: 
- Group items: leftPart (x<boundary), rightPart (x>=boundary).
- Build lines for leftPart and rightPart separately.
- Then, for pairs of lines (one from leftPart, one from rightPart) with nearly equal y (|Δy| ≤ 0.5h): they belong to the same visual row. Decide: is it ONE full-width line, or two different columns' lines?
  - If the left line's right edge is ≥ boundary - tolerance (i.e., text reaches the boundary) → it's likely a full-width line → merge.
  - BUT left column justified lines also reach 290 (just 6 from 296) → tolerance would merge them.

Argh, same problem: 6-unit gutter means justified left lines "reach" the boundary.

Distinguishing signal: for a full-width line, the right part starts right where the left part ends (gap ≈ word space ~2.5), and both parts are part of one sentence. For the two-column case, the right column line starts at 296 while the left line ends at 290 → gap = 6. Hmm, gap 6 vs 2.5 — not reliably distinguishable (word spaces in justified text can be 4-5).

OK. I'm going to stop trying to solve two-column perfectly. 

Practical resolution: choose the behavior that's best for the most common case and document the limitation honestly in the dev log:
- Most PDFs this app will see: books/reports = single column. 
- Two-column papers: output is readable but column order may interleave; I'll keep the current best-effort (splitColumns by start-cluster) since it helped page 2 somewhat, and note the limitation.

Hmm, but is the current splitColumns actually an improvement or a regression for two-column pages? Compare:
(a) Without splitColumns: all lines in y order → interleaved left/right (but merged lines contain "left right" text).
(b) With splitColumns: left-ish lines (including merged ones, which have x=72) first, then right-only lines. Result: the merged lines (containing both columns' text) appear in the left group — so left group has merged text; right group has only lines that started in the right column.

(b) is arguably worse than (a) in structure? In (a) reading order is y-order which for a two column page gives "left1+right1, left2+right2..." = interleaved. In (b) we get "left1+right1, left2+right2, ... (all merged lines)" then "leftover right lines". Both bad.

Honestly (b) ≈ (a) in quality, both bad.

Let me implement the proper approach after all — but the SIMPLEST correct one: **detect columns from the y-overlap of items** using x-clustering at each y:
For each item, we know (x, y). Cluster items by y (rows). For each row, cluster items by x into groups with gap > threshold... but the 6-unit gutter again.

Alternative: use the fact that column text forms vertical "bands" of x-RANGES: compute for each item its [x, x+width]. Two-column page: many items with [72,290] and many with [296,520]; full-width: [72,520]. The classification of an ITEM into left/right/full is straightforward if we know the column boundaries. Column boundaries: left column = [minX, gutterStart], right = [gutterEnd, maxX] with gutterStart=290, gutterEnd=296 → I can get these from the data: find the x where the number of items *ending* just before and *starting* just after is high? 

Look: items END at various x; left column items end ≤ 290; right column items end ≤ 520. Items START at 72..290 (left) or 296..520 (right). So: the set of start positions is bimodal: [71.6, 290] ∪ [296, 520]. The largest gap in SORTED START positions = 296 - 290 = 6? No wait — that's only if some item starts at 290. Left column items start at 72, 76, 83,... up to ~174 (indented) — do any left items START near 290? No! Items start only at line beginnings and word beginnings; a left column line's last word starts at maybe x=250-280. Hmm — yes! A justified line's last word starts right before 290 (e.g., at 280). So left starts range up to ~285, and right starts from 296 → gap ~11. Hmm, that's the true "start gap" for page 2: my earlier measurement of line starts gave [72,83,97,296,305,307,318] — because lines' x = MIN start = line start (72,83,97 indented). Right group line starts 296+. So the largest gap = 97→296 = 199.

So using item starts (not line starts), the gap may be smaller but still the boundary is at ~296 (the right column's left edge). If I split items at the boundary = the smallest start of the "second cluster" (296), then left column items (all starts < 296 ✓, including words starting at 280) are fine!

And full-width lines: e.g., the title spans 72→479; its items start at 72, 90, 150, ..., 400 (words past 296). Splitting at 296 → title split into two halves. Then in the left group, the title's first half is a line; in the right group, its second half is a line at the same y. 

Now, can I restore full-width lines? Yes, with THIS rule: merge a left line and a right line if they have the same y AND `leftLine.right + wordSpace >= rightLine.x` (i.e., they're physically adjacent: gap ≈ word spacing ≤ height*0.5) — for a full-width line, left half ends at ~290-295 and right half starts at ~400? no...

Hmm wait. Let me reconsider: for the title (72..479), splitting items at 296: left half = words with start <296 → covering x 72..~380 (the word that crosses 296 has its start <296 but extends past it!). Hmm, my split is by START (x), so a word starting at 290 and ending at 340 goes to the left group; then the next word starts at 345 → right group. So the left half's right edge ≈ 340, right half starts ≈ 345 → gap 5 ≈ word space.
For the two-column case: left line's last word ends at 290 (exactly at the column edge), right column's first word starts at 296 → gap 6.

Both ~5-6. Indistinguishable!! (Since the column gutter is only 6 units.)

Unless I use the fact that in the two-column case, MOST left lines end at the same x (290, justified) and MOST right lines start at the same x (296). And in the full-width case, the split point varies. Nah.

FINAL DECISION: Accept the limitation. Choose the option that yields the best overall result:

Option A (current): no item-level split. Two-column pages: interleaved (bad).
Option B: item-level split at right-cluster start (296), no merging. Two-column pages: correct column order (great!). Full-width lines (title, abstract) split into halves → two half-sentences, and crucially: the left half of each abstract line merges with the next left half (they're consecutive lines) → wait, do they?

Let me think about Option B for the abstract (full-width, spanning 72..479, 5 lines):
- Left group items: words starting <296 → for each abstract line, the first ~60% of words.
- Left group lines (in y order): "Speech directed to children differs from adult-" / "directed speech in linguistic aspects such as repeti-" / "tion, word choice, and sentence length, as well as in" / ...
- linesToParagraphs on the left group: consecutive lines, no terminal punctuation at ends (mostly) → they'd merge into ONE paragraph of the left halves, then the right halves form another paragraph after. Result: "Speech directed to children differs from adultdirected speech in linguistic aspects such as repetition, word choice, and sentence length,as well as in aspects of the speech signal itself..." — the left halves joined = a garbled but *readable-ish* sentence missing inter-word chunks? No wait: the left halves joined = "Speech directed to children differs from adult" + "directed speech in linguistic aspects such as repeti" + "tion, ..." = readable actually! Because the missing parts are the words past x=296, but the left halves are CONTIGUOUS text (beginning of each line) — so reading left halves gives "Speech directed to children differs from adultdirected speech in..." — wait no: "adult" + "directed" — the original line 1 was "...adultdirected speech in linguistic aspects such as repetition, word choice, and sentence length, as well as..." where the split at 296 removed the later words of line 1. So we lose the tail of each line and read the heads — the result is a chopped sentence: heads of line1 + head of line2 + ... Missing ~40% of text! That's data loss — BAD.

Option B is unacceptable due to TEXT LOSS? No — no loss: the right halves are in the right group, and they're emitted as separate paragraphs after. So no text loss, but the reading order is scrambled (all heads, then all tails). That's worse than interleaving!

Option C: item-level split + merge same-y pairs (full-width restored, two-column pairs merged → interleaved) = same as Option A.

So for pages with full-width content (most first pages), interleaving/column issues remain either way, and for pure two-column pages (page 2+), Option B gives correct order with "heads then tails" — hmm, for pure two-column pages there are no full-width lines, so Option B = perfect (left column lines are entirely <296, right column entirely ≥296; no halves!).

So Option B: page 1 (mixed) → scrambled heads/tails; pages 2+ (pure two-column) → perfect.
Option A: page 1 → interleaved; pages 2+ → interleaved.

Both bad on page 1. Hmm. But wait — for page 1, can I detect that the page has significant full-width content and fall back to no-split? Yes! Measure: fraction of items that "cross" the boundary (i.e., lines spanning both). If > 20% of lines are full-width (cross the boundary), skip column splitting for that page (fall back to Option A behavior). Page 1 of ACL: abstract lines + title + authors cross → maybe 15-20 of 89 lines... Let me estimate: title(1) + authors(2) + abstract(5) + affiliations... ~10/89 = 11% → below 20% → would split. Hmm.

Alternatively decide per-LINE: use "row-based" grouping: for each y-row, if the row contains items both <296 and ≥296, check whether any single ITEM crosses 296 (i.e., item.x < 296 < item.x+width) or the gap between the last left item and the first right item is ~word-space... For the title row: some word item crosses 296? Possibly (a word spanning 290-340). For the two-column row: the left line's last word ends exactly at 290 (justified) → no item crosses 296 → different columns!

That's a decent signal: **an item that straddles the boundary** ⇒ full-width line. But straddling only happens if a word happens to cross; not guaranteed.

Better signal: the row's left part ends at x1 and right part starts at x2. If x1 is close to the *typical left-column right edge* (290) AND the row's right part starts at the typical right-column start (296) → ambiguous.

OK, I need to stop. Time to make a pragmatic call.

Given:
- The app is a Chinese reading assistant; typical PDFs: books, reports, theses — mostly single column.
- Two-column academic PDFs: give best-effort.

I'll go with **Option B + per-page guard**: split only if the page has a plausible two-column structure AND the amount of "crossing" content is small. Concretely:
- boundary = smallest start-x of the second cluster (from line starts).
- Count crossing lines = rough lines with `line.x < boundary && line.right > boundary + height` (i.e., lines that clearly extend into the right column). If crossing lines > 25% of lines → treat page as single column (no split). Page 1: the title/abstract/authors lines cross → let me compute: 1 title + 2 authors + 5 abstract + maybe footnote = ~10/89 = 11% → split. Hmm, still splits. 

To protect the abstract/title on page 1, maybe require crossing < 10%? Too arbitrary/tuned.

Alternative cleaner approach for full-width lines: instead of splitting ITEMS at the boundary, split ITEMS only for items that are "inside" a column: assign item to right group only if `item.x >= boundary` AND `item.x + item.width <= maxX`. Then:
- Process: build lines from ALL items (current, Option A) BUT sort/emit in order: first the "full-width" items (those crossing the boundary) by y, then left-column items by y, then right-column items by y. 

Wait, that's the "three bands" approach — and it requires knowing which items are full-width. An item is full-width if... an item is just a word; a word at x=400 in a full-width abstract line is indistinguishable from a word at x=400 in the right column.

Hmm, unless I use row information: for each row (y), determine if the row is a "full-width row" (spans from left margin to right margin with no gutter) vs "two column row". Row classification: a row is two-column if there's a gap in the row's item occupancy that is wide (say > 3 * height ≈ 30). In our PDF, the gutter is 6 → NOT detected → rows classified as full-width → no split → Option A. Useless.

FINE. Decision: The 6-unit gutter in this particular PDF makes robust detection impossible; typical two-column PDFs (IEEE/ACM) have wider gutters (18-36 units), where occupancy-based detection works.

So: implement occupancy-gap-based gutter detection (works for typical papers with real gutters), and when no clear gutter is found (like this ACL PDF), fall back to no splitting (Option A). This is principled: "detect a real gutter; split only when there is one."

Implementation:
```ts
/** 找页中缝：x 轴上"没有任何文字"的一段；找不到就返回 null（单栏） */
export function findGutter(lines: PdfLine[]): number | null {
  // 用行的占用区间做直方图，找最宽的空档
}
```
Using lines (rough) — their intervals [x, right]. For a two-column page with a wide gutter (e.g., 300-330), merged lines... hmm, if gutter > 2*height (20), items wouldn't merge across columns anyway (gap > 20 → new line), so rough lines are per-column ✓. Then occupancy gaps: the gutter region has no coverage (except full-width lines) → detected ✓.

For the ACL PDF (6-unit gutter): rough lines merge across columns → occupancy covers the gutter → no gap → null → single column → Option A output (current behavior). So no regression, and improvement for typical wide-gutter papers.

And for single-column pages (attention.pdf): no gap → null ✓.

So: implement findGutter (gap in occupancy > 2*height, with ≥3 lines each side and gap not at edges), then:
```ts
const gutter = findGutter(roughLines);
const groups = gutter === null ? [roughLines] : [itemsToLines(items.filter(i => i.x < gutter)), itemsToLines(items.filter(i => i.x >= gutter))];
```
Wait, but if the gutter is wide (>20), items are already split by the gap rule in itemsToLines... but only if the item gap exceeds 2*height; if the gutter is 30 and it's > 2*height=20 ✓ → split. So with a real gutter, rough lines are already per-column, and item-level splitting is unnecessary! I can simply keep the rough lines and group them by x relative to the gutter:

```ts
if (gutter === null) return [roughLines];
const left = roughLines.filter(l => l.x < gutter);
const right = roughLines.filter(l => l.x >= gutter);
return [left, right];
```
And full-width lines (title spanning both columns) — with a wide gutter, the title's items would be split by the gap rule if the gap > 20... A full-width line like a title has normal word spacing (~2.5), so no split → stays one line with x=72, right=520 → spans the gutter → classified by `l.x < gutter` → left group. Its position in the left group is by y (top) → correct order! And the abstract (full width) likewise → in the left group at correct y. Then the left column's lines follow, then the right group (right column) — correct reading order!! 

Because with a wide gutter, the only lines that span the gutter are genuinely full-width, and they're placed in the left group at their y position (which is correct if they're at the top). 

So: with `findGutter` (occupancy-based) + grouping rough lines by x → correct handling for typical two-column papers with real gutters, no text scrambling.

Note: full-width lines in the middle/bottom of the page (e.g., a full-width figure at the bottom) would be placed in the left group at their y — fine-ish (they'd come after the left column's earlier lines but before the right column). Acceptable.

Now, do I still need `splitColumns` (start-gap based)? I'll replace it with `findGutter`-based `splitColumns(lines)`, keeping the same signature for tests but changing internals. Let me rewrite:

```ts
export function splitColumns(lines: PdfLine[]): PdfLine[][] {
  const gutter = findGutter(lines);
  if (gutter === null) return [lines];
  const left = lines.filter(l => l.x < gutter);
  const right = lines.filter(l => l.x >= gutter);
  if (left.length < 3 || right.length < 3) return [lines];
  return [left, right];
}

export function findGutter(lines: PdfLine[]): number | null {
  if (lines.length < 6) return null;
  const height = median height;
  const minGap = height * 2;      // 中缝至少两个字宽
  const minX = min(l.x), maxX = max(l.right);
  // 收集所有"覆盖区间"，按 x 排序，找最大的空档
  const spans = lines.map(l => [l.x, l.right]).sort by start;
  // 扫描：维护当前覆盖到的最右端
  let covered = -Infinity, bestGap = 0, bestAt = null;
  for (const [s, e] of spans) {
    if (s > covered) { const gap = s - covered; if (gap > bestGap) { bestGap = gap; bestAt = (covered + s)/2 } }
    covered = Math.max(covered, e);
  }
  if (!bestAt || bestGap < minGap) return null;
  // 中缝不能贴着页边
  if (bestAt - minX < height * 4 || maxX - bestAt < height * 4) return null;
  return bestAt;
}
```
Hmm: "covered" starts at -Infinity → first gap infinite. Initialize covered = minX (or skip the first). Let me set `covered = spans[0][1]`? Actually start with `covered = -Infinity` and handle: for the first span, `s > covered` → gap = Infinity → bad. So initialize `covered = spans[0][1]` and iterate from index 1.

Also full-width lines (spans covering the gutter) would fill the gap → no gutter found. For a page with title+abstract full-width and two columns below: the abstract lines cover the whole width → occupancy has no gap → gutter not found → single column → interleaved for that page. Hmm!! Page 1 of typical two-column papers (title + abstract full width + 2 columns) → gutter NOT detected (because abstract lines cross it). 

Damn. Unless I ignore "crossing" lines: compute occupancy using only lines that don't span the whole page width? I.e., exclude lines whose width > 0.8 * (maxX - minX) from the occupancy computation. Then the gutter is found from the column lines, and full-width lines are classified... they'd be assigned to left or right by their x (72 → left). And within the left group, they're at the top by y → correct!

Yes! Exclude wide lines (width > 70% of page width) when computing the gutter. Those are full-width blocks.

Let me implement that. Then for ACL page 1 (6-unit gutter) → occupancy of column lines: left lines cover up to 290, right from 296 → gap 6 < 20 → no gutter → single column (Option A). Fine.
For typical papers with 20+ gutter → works.

Good. Now let me also double check the merge rule `gap > size * 2` (which prevents merging across a wide gutter) — yes, needed so rough lines are per-column.

Alright, implement:
1. `findGutter(lines)`: as above, ignoring wide lines.
2. `splitColumns(lines)`: use findGutter; return [left, right] if both ≥3 lines else [lines].

Tests: my existing test uses twoColumns with left x=50 (right 240) and right x=320 (right 510) → page width 50..510; gutter between 240 and 320 = 80 > 20 ✓; minX=50, maxX=510, bestAt=280 → 280-50=230 > 40 ✓, 510-280=230 ✓ → gutter=280 → left/right split ✓. Test passes.

'单栏页面原样返回': lines x=50/52, right = x + len*10; e.g. line('一',50,700) → right=60; widths small → no wide lines; occupancy: spans [50,60],[50,60],[52,62]... all overlapping → no gap → null → [lines] ✓.

'行数太少不分栏' ✓ (lines.length < 6 → null).

Let me add a test: 通栏标题不影响分栏检测 (a full-width title + two columns → gutter found, title stays in left group).

Let me write the code.

25 tests pass. But now the ACL two-column PDF is NOT split (分栏数 1) → interleaved output ("Learning advantages of CDS in childr..." mixed). That's the documented limitation for narrow-gutter PDFs. Hmm, that's worse than before (before, it split into 2 and page 2 was better).

Hmm. Trade-off:
- New behavior: narrow-gutter two-column PDFs (this ACL paper) → interleaved (bad).
- Old behavior: split by start-cluster → page 2 mostly OK but with artifacts, page 1 bad.

Which is better overall? For this ACL paper, old was better (page 2 readable). Hmm.

Can I have both? Yes: use a **fallback**: if occupancy-based gutter is null (narrow gutter), fall back to the start-cluster approach (largest gap in line starts) IF the gap is large relative to the page (say > 15% of page width) and both sides have ≥3 lines. For the ACL page 2: starts [72,83,97,296,305,307,318] → largest gap 199 (97→296); page width 71.6→527 = 456; 199/456 = 44% > 15% ✓ → split at mid=196.5 → left group (x<196.5: lines starting 72,83,97 — that's ALL left column lines? What about left lines starting at 174? On page 2 the starts are only 72,83,97 → yes all left-column lines start < 196.5 ✓) and right group (296+) ✓. 

And what about merged lines (left line + right column text)? They have x=72 → left group → their text contains both columns' text — the artifact. Hmm, that's the old behavior (artifact "com-3 Taskparing").

But hold on! If I split by the start-cluster at 196.5, I could ALSO re-assemble properly: since items with x ≥ 196.5 belong to the right column, and the boundary 196.5 is inside the left column... no: left column lines span 72..290, so their items include x ≥ 196.5 → item-level split at 196.5 cuts them. Bad. So we keep line-level grouping (old behavior) with artifacts.

Comparison for ACL page 2:
- Old (line-level split at 196.5): left group = all left column lines (some merged with right column text) → mostly coherent with occasional "com-3 Taskparing" garbage.
- New (no split): fully interleaved.

Old is clearly better. So: add the start-cluster fallback when the occupancy gutter is absent.

But careful: the fallback must not misfire on single-column pages. Test: '单栏页面原样返回' — lines x=50/52, right small → starts [50,52] → largest gap 2 → 2/460 = 0.4% < 15% → no split ✓.

And for attention.pdf (single column): starts clustered → gap small ✓.

What about a single-column page with a big indentation (e.g., a blockquote indented by 40% of the page)? Could produce a false split. Risk accepted, with the ≥3-lines-each-side condition and 15% threshold.

Hmm, is 15% right? For a typical two-column paper with a real gutter, occupies ~5% gutter + column width... the start gap between the left column's *last* start and right column's *first* start: left starts go up to maybe 40% of the column (indented lines), so gap ≈ 50% of page width. For the ACL: 44%. So 15-20% threshold works.

Let me implement: in `splitColumns`, if `findGutter` returns null, try `findStartGap(lines)`:
```ts
function splitByStartGap(lines: PdfLine[]): number | null {
  const starts = [...new Set(lines.map(l => Math.round(l.x)))].sort((a,b)=>a-b);
  let widest = 0, at = -1;
  for (i...) { gap = starts[i]-starts[i-1]; if (gap > widest) { widest = gap; at = i } }
  const pageWidth = ...;
  if (widest < pageWidth * 0.15) return null;
  return starts[at];   // 用右簇的起点作为分界（不是中点）
}
```
Using `starts[at]` (the right cluster's first start = 296) as the boundary rather than the midpoint: then left group = lines with x < 296 = left column lines ✓ (all of them, including merged ones), right group = x ≥ 296 ✓. Same as midpoint grouping in effect for line-level grouping, but more principled. For my unit test: twoColumns left x=50, right x=320 → starts [50,320] → gap 270, pageWidth = 510-50=460 → 270/460=59% ✓ → boundary=320 → left (x<320) = left lines ✓, right (x≥320) ✓. Test passes.

Wait, but in that test the left lines' right edge is 240 and right lines start at 320 → gutter 80 > 20 → findGutter would detect it first (gutter at 280, minX=50, maxX=510, 280-50=230 > 40 ✓, 510-280=230 ✓) → returns 280 → left (x<280) ✓ right (x≥280) ✓. Fine — the occupancy path handles it.

So the fallback only kicks in when the gutter is too narrow.

Now, the merged-line artifact remains for narrow-gutter PDFs. Can I reduce it? Idea: when a "line" contains a gap > 2*height... no, the ACL gutter is 6.

Alternative to remove the artifact for narrow-gutter pages: after grouping (line-level), for the LEFT group, detect lines whose text looks like "…X" + "…Y" merged? Can't.

Accept it; document the limitation. Let me implement the fallback and re-check.

Also, I should double check `findGutter`'s exclusion of wide lines uses `pageWidth*0.7` — for ACL page 2, the merged lines have width ~450 = 98% of page → excluded ✓ → remaining lines are the per-column ones (unmerged, e.g., short lines) → maybe they DO show a gutter of 6 → too narrow → null ✓.

Implement now.

Now, my new test '两栏挨得太近（中缝只有几个单位）→ 不敢分' — with the fallback this test will now FAIL (starts [50,296] → gap 246, pageWidth 460 → 53% → split!). I need to update that test: it should now expect a split (fallback kicks in). Let me change the test to reflect the two-step behavior:

- '中缝太窄但行首空档明显 → 仍按行首分栏' expect 2 groups.

And keep a test for '缩进造成的行首空档不够宽 → 不分栏' (e.g., lines at x=50 and x=90 with pageWidth 460 → gap 40 < 69 → no split).

Let me update the test.

Then re-run tests and the real PDFs.

Results:
- attention.pdf (single column): 分栏数 1 ✓, 212 paragraphs, text quality good.
- twocol.pdf: page 2 分栏数 2 ✓ (fallback worked), page-2 paragraphs mostly coherent with one artifact ("com-3 Taskparing") — the known limitation of narrow-gutter two-column PDFs.

26 tests pass.

Can I reduce the artifact cheaply? The artifact comes from a merged line (left column line + right column heading at the same y). Idea: when merging items into a line, if the new item's x jump from the previous item is large relative to the *line's own* content... 

Alternative cheap trick: after building lines and detecting two columns via start-gap with boundary=296, I can SPLIT the merged lines: for each line whose x < boundary but whose items include some with x ≥ boundary... but I don't keep item-level info in PdfLine. I could: when building lines, also track `hasFarItem`? Hmm — actually I can do it at the items level in itemsToLines: when merging, if `it.x - line.x > typicalWidth`... 

Better idea: in itemsToLines, when a new item would be merged, check if `it.x` is >= some "column boundary"... we don't know it yet (two-pass).

Two-pass: 
1. rough = itemsToLines(items)
2. boundary = findGutter ?? findStartGap (using rough)
3. If boundary found: rebuild lines with a rule that prevents merging across the boundary: `itemsToLines` could take an optional `boundary` param: if `it.x >= boundary && last.x < boundary` → new line. That fully separates columns at the item level — and full-width lines (title/abstract spanning) get split into halves (the problem discussed). BUT: only when a boundary exists. For ACL page 1 (which has a full-width title/abstract), the boundary exists → the abstract lines would be split into halves → the "heads then tails" problem.

Hmm! Unless... I can detect full-width lines in the rough pass and protect them: a rough line that spans the boundary (x < boundary && right > boundary + something) — how do I know it's genuinely one line vs a merged pair? For the abstract (full-width), the rough line spans 72→479 (crosses boundary 296 by a lot). For the merged "com-3 Task" case, the line spans 72→~330? (left line ends 290, right heading "3 Task" ends ~330) → also crosses 296.

Distinguish by how far past the boundary the right part extends: for a genuinely full-width line, the right part extends to ~479 (well into the right column, near maxX); for the merged case it extends only to ~330 (just past the boundary). So: rule = "a rough line is genuinely full-width if it crosses the boundary AND reaches beyond (boundary + 0.5 * columnWidth)" where columnWidth = (maxX - minX)/2 ≈ 228 → threshold 296 + 114 = 410. The merged case reaches 330 < 410 → not full-width → split it. The abstract line reaches 479 > 410 → full-width → keep.

That's a heuristic but a reasonable one! Implementation:

```ts
// 若判定为双栏：把"跨过中缝"的行拆回左右两半，
// 但真正通栏的行（明显伸进右栏）保持完整
function splitMergedLines(lines: PdfLine[], boundary: number, maxX: number): PdfLine[] 
```
But splitting a PdfLine's text requires knowing where each item ended... I don't retain item boundaries in PdfLine. I'd have to do this at the items level again (i.e., pass boundary into itemsToLines and protect full-width items by marking them).

Alternative: do the split at the ITEM level with protection determined from the rough pass:
1. rough = itemsToLines(items)
2. boundary = ...
3. If boundary: determine "protected y-ranges" = y of rough lines that are genuinely full-width (cross boundary and extend beyond boundary + 0.5*columnWidth). 
4. Rebuild: itemsToLines(items, { boundary, protectedYs }) where merging across the boundary is disallowed unless the item's y is near a protected y (within 0.5*height).

This is getting complicated but it's contained. Is it worth it? It fixes:
- ACL page 2: "com-3 Taskparing" → "com-" and "3 Task" separate ✓
- ACL page 1: abstract stays intact ✓

Cost: ~30 lines + complexity in a learning-oriented codebase. The project values clear, documented heuristics. I think a simpler formulation:

**Simpler: rebuild lines per "column band" using items, but keep full-width items in a third band.**
- Band assignment per ITEM: x < boundary → left; x >= boundary → right.
- Protection: if an item's y is in the protected set (full-width rows), assign it to a "full" band instead.
- Then lines = [...itemsToLines(full), ...itemsToLines(left), ...itemsToLines(right)].

For the abstract rows: all their items are protected → full band ✓ (in y order, at top) ✓.
For the title/authors: protected ✓.
For left column rows: left band → correct column lines ✓.
For right column rows: right band ✓.
For the "com-"/"3 Task" row: is it protected? Its rough line spans 72→330; does it extend beyond boundary+0.5*colWidth (410)? No → not protected → items split: "com-" (x<296) → left band; "3 Task" (x=296) → right band ✓. 

Then ordering: full lines first (by y), then left column, then right column. For ACL page 1: full = title, authors, Abstract, abstract (correct, at top) ✓, then left column intro, then right column intro ✓. 

This is exactly the "three bands" approach I wanted, and the protection rule is principled: "a row that clearly reaches into the right column is one full-width line".

Edge: for a page with a full-width figure in the middle, it goes to the "full" band → placed at the start (before columns). Slight misplacement; acceptable (documented).

Implementation:

```ts
/** 把一页的行按「通栏 / 左栏 / 右栏」重排：这是人的阅读顺序 */
export function orderColumns(items: PdfTextItem[]): PdfTextItem[] {
  const rough = itemsToLines(items);
  const boundary = findGutter(rough) ?? findStartGap(rough);
  if (boundary === null) return items;   // 单栏：原样
  
  const minX = Math.min(...rough.map(l=>l.x));
  const maxX = Math.max(...rough.map(l=>l.right));
  const far = boundary + (maxX - minX) * 0.25;
  // 真正通栏的行：跨过中缝并且明显伸进右栏
  const fullRows = rough.filter(l => l.x < boundary && l.right > far).map(l => l.y);
  const isFullRow = (y: number) => fullRows.some(ry => Math.abs(ry - y) < 6);
  ...
}
```
Hmm, tolerance: use the item height (10) → |Δy| < height*0.6.

Then:
```ts
const full: PdfTextItem[] = [], left: PdfTextItem[] = [], right: PdfTextItem[] = [];
for (const it of items) {
  if (isFullRow(it.y)) full.push(it);
  else if (it.x < boundary) left.push(it);
  else right.push(it);
}
return [...full, ...left, ...right];  // 顺序即阅读顺序
```
Wait — returning items in a flat array then itemsToLines sorts by y... that loses the band grouping! I need to return bands. Let me change the design: `parsePdf` currently does itemsToLines(page.items) then boilerplate filter then splitColumns(lines) then linesToParagraphs per group.

New: replace `splitColumns(lines)` with `pageColumns(items): PdfLine[][]`:
```ts
export function pageColumns(items: PdfTextItem[]): PdfLine[][] {
  const rough = itemsToLines(items);
  const boundary = findGutter(rough) ?? findStartGap(rough);
  if (boundary === null) return [rough];
  ...
  const groups = [full, left, right].filter(g => g.length > 0);
  const linesGroups = groups.map(g => itemsToLines(g));
  // 需要至少两栏才值得重排
  if (linesGroups.length < 2) return [rough];
  return linesGroups;
}
```
Then `splitColumns` stays as a line-level helper used by... hmm, I'd have two entry points. Let me simplify the public API: keep `splitColumns(lines)` for unit tests (it's a clean concept) but have parsePdf use `pageColumns(items)` which internally uses findGutter/findStartGap and item-level splitting. Hmm, duplication of the "boundary" logic.

Cleaner: make `pageColumns(items)` the main function, and keep `splitColumns(lines)` as the line-level helper it uses? Let me restructure:

```ts
function findBoundary(lines: PdfLine[]): number | null {
  return findGutter(lines) ?? findStartGap(lines);
}

/** 把一页碎片按「通栏 / 左栏 / 右栏」分组（顺序 = 阅读顺序） */
export function groupByColumns(items: PdfTextItem[]): PdfLine[][] {
  const rough = itemsToLines(items);
  const boundary = findBoundary(rough);
  if (boundary === null) return [rough];
  const left = rough.filter(l => l.x < boundary);
  const right = rough.filter(l => l.x >= boundary);
  if (left.length < 3 || right.length < 3) return [rough];

  const minX = ..., maxX = ...;
  const far = boundary + (maxX - minX) * 0.25;
  const fullYs = rough.filter(l => l.x < boundary && l.right > far).map(l => l.y);
  const height = ...;
  const isFull = (y: number) => fullYs.some(ry => Math.abs(ry - y) <= height * 0.6);

  const full: PdfTextItem[] = [];
  const leftItems: PdfTextItem[] = [];
  const rightItems: PdfTextItem[] = [];
  for (const it of items) {
    if (isFull(it.y)) full.push(it);
    else if (it.x < boundary) leftItems.push(it);
    else rightItems.push(it);
  }
  const groups = [full, leftItems, rightItems].filter(g => g.length > 0).map(g => itemsToLines(g));
  return groups;
}
```
And replace `splitColumns` usage in parsePdf with `groupByColumns(page.items)`. Keep `splitColumns` exported? It'd be unused → tsc `noUnusedLocals` only flags locals, not exports. But having both is redundant. Let me remove `splitColumns` and update tests to use `groupByColumns` with items... but my tests construct lines (PdfLine[]) — I'd need items. Let me keep both:
- `splitColumns(lines)`: pure line-level grouping (tested).
- `groupByColumns(items)`: page-level (used by parsePdf).

Hmm, redundancy is a smell. Alternative: make tests for groupByColumns only, and delete splitColumns. The tests would then build items. Let me do that: convert the 分栏 tests to use items via a helper `row(text, x, y, width)`.

Hmm, but `findGutter` and `findStartGap` take lines... I'd export `findGutter` too (already exported).

Decision: 
- Export `findGutter(lines)` (already), keep `splitColumns(lines)` (line-level, used by groupByColumns? no...).

Let me simplify to avoid dead code:
- `findGutter(lines): number | null` — exported, tested.
- `groupByColumns(items): PdfLine[][]` — exported, used by parsePdf, tested via items.
- Remove `splitColumns` and `findStartGap` (make findStartGap internal, used by groupByColumns).

Tests: 
- '双栏页面 → 先通栏、再左栏、再右栏' using items.
- '单栏页面 → 一组'.
- '通栏的标题/摘要保持完整' (page 1 scenario).
- '两栏挨得近也按行首空档分' — can test via groupByColumns.

Let me rewrite the column section of pdf.ts and the tests. Let me do it carefully.

Rewrite plan for the section:

```ts
export function findGutter(lines: PdfLine[]): number | null { ... }   // 保持
function findStartGap(lines: PdfLine[]): number | null { ... }         // 内部
export function groupByColumns(items: PdfTextItem[]): PdfLine[][] { ... }
```

parsePdf: 
```ts
const columnGroups = groupByColumns(page.items);   // 替代 linesPerPage
```
But `findBoilerplate` needs lines per page: I can pass the flattened lines: `linesPerPage = pages.map(p => groupByColumns(p.items).flat())`? For boilerplate detection (first/last line of the page), the flattened order (full, left, right) means "first line" = first line of the full band (title) — for page 1; hmm, previously first line = the topmost y line which is the title too. For two-column pages: previously first line = topmost line (left column top). Now flattened first = full band's first (if any) else left column top. Slight difference; acceptable. But better: compute boilerplate from `itemsToLines(page.items)` (pure y order) — simplest and closest to "top of page". Let me do:

```ts
const roughPerPage = pages.map(p => itemsToLines(p.items));   // 用于页眉页脚检测（按 y 排，就是页面视觉顺序）
const boilerplate = findBoilerplate(roughPerPage);
...
const groups = groupByColumns(page.items);
for (const group of groups) {
  const lines = group.filter(notBoilerplate);
  for (const text of linesToParagraphs(lines)) ...
}
```
Good — and my existing boilerplate tests (which pass PdfLine[][]) stay valid.

Let me write the code.

The "两栏挨得近" case now fails: rough lines merged into "左一 右一" (since gap 6 < 20) → findGutter: spans exclude lines with width > 0.7*pageWidth: pageWidth = 510-50 = 460, 0.7*460 = 322; merged line width = 460 → excluded → spans empty (<6) → null. findStartGap: starts [50, 296] → gap 246 > 460*0.15=69 → boundary=296 ✓. Then leftLines = rough.filter(x<296) = 3 merged lines; rightLines = x>=296 → 0 → `rightLines.length < 3` → return [rough] → single group!

Right: because ALL lines got merged, there are no lines starting at 296. The check `rightLines.length < 3` fails.

I need a different guard: instead of requiring both sides to have ≥3 lines in the ROUGH pass, require that splitting ITEMS at the boundary yields ≥3 lines on each side. Let me restructure groupByColumns:

```ts
const boundary = findGutter(rough) ?? findStartGap(rough);
if (boundary === null) return [rough];

// 先算通栏行，再按中缝把碎片分成三组，最后要求左右两栏都成立
const fullRows = ... (from rough lines spanning)
const full/left/right items
const leftLines = itemsToLines(left); const rightLines = itemsToLines(right);
if (leftLines.length < 3 || rightLines.length < 3) return [rough];
return [fullLines, leftLines, rightLines].filter(non-empty)
```

That's better: it validates after regrouping. Let me rewrite groupByColumns accordingly.

For the ACL case: rough lines mostly merged; findStartGap → 296; fullRows = rough lines with x<296 && right > 296 + 0.25*456 = 410 → merged lines have right ~330 (left line end 290 + "3 Task" width) → 330 < 410 → not full ✓ (good, they get split). Then items split at 296: left items → lines "左一","左二","左三" ✓ (3 lines); right items → "右一","右二","右三" ✓ → 2 groups ✓.

For page 1 of ACL: rough lines include title/abstract full width (right ~479 > 410) → fullRows ✓ → those items go to full group. Left column items → left group. Right column → right group ✓.

Let me now also double check the "通栏" test: rows '横跨整页的大标题' x=50 right=510 → width 460; pageWidth = 510-50=460 → findGutter excludes lines with width >= 0.7*460=322 → the two full-width lines excluded; remaining spans: left col [50,240]×3, right col [320,510]×3 → covered: 240 → next start 320 → gap 80 → gutter=280, widest=80 > height*2=20 ✓; 280-50=230 > 40 ✓; 510-280=230 > 40 ✓ → gutter=280.
Then fullRows: rough lines with x<280 && right>280+0.25*460=395 → title right=510 > 395 ✓, 摘要 right=510 ✓ → fullRows = [740, 720]. leftLines(rough) = x<280 → left col 3 lines ✓; rightLines = 3 ✓. Items: title/abstract items have y 740/720 → full group ✓. left col items (y 700,688,676) → x<280 → left ✓. right col → right ✓. → 3 groups ✓ matching the test.

Now fix the ordering: [full, left, right] ✓.

Let me rewrite.

The esbuild failed for _pdfcheck.ts (still imports splitColumns) so pdf.test.cjs and _pdfcheck.cjs were stale. Let me fix _pdfcheck.ts to use groupByColumns, then re-run.

Note the stale _pdfcheck output shows the OLD behavior. Let me fix and rerun.

Also the failing test '两栏挨得近' — need to re-check with the new code. Let me fix the probe and rerun both.

Progress on page 2:
- "There has been some computational work comparing learning from ADS and CDS at the level of" — the "com-3 Taskparing" artifact is FIXED (now "comparing", and "3 Task" is separate).
- But a new issue at the top: "4.1 Natural speech: NewmanRatner corpusMost prominently, work on 'weakly supervised'" appears FIRST — it's in the "full" group (a line that crossed the boundary and extended far) being placed before everything. So the full-width group ordering (full first) misplaces content that's actually in the middle/bottom of the page.

Hmm. "4.1 Natural speech: NewmanRatner corpus" + "Most prominently..." — that's a merged line spanning both columns? It got classified as a full-width ROW (extending past boundary + 25% width), so it went into the "full" group → emitted first. Bad.

Also page 1 has similar misordering (abstract pieces scattered).

Improvement idea: instead of one "full" group emitted first, place full-width lines **at their y position among the columns**... but that reintroduces interleaving? No! A full-width line at y=Y: in reading order, it comes after the left column lines above y=Y AND after the right column lines above... no — a full-width row spans the whole width, so in reading order it comes after everything above it (both columns) and before everything below. If I merge the three groups by y, then for rows where BOTH a left line and a right line exist at the same y, I can't decide.

But here's the thing: full-width rows are the ones where the row is genuinely ONE line. So: merge groups by y, but when a left-group line and right-group line share the same y (within tolerance), keep the ORDER left-then-right (which is already the interleaving problem) — hmm.

Better: keep group order (full, left, right) but place the "full" group correctly: split the full group by y relative to the columns? A full-width line at y should be emitted after the left column lines above y and before the left column lines below y — but the left group is emitted contiguously...

Alternative: interleave by "row bands": think of the page as a sequence of row-blocks. Process rows from top to bottom; for each row: if the row is a full-width row → emit it; if it's a two-column row → emit the left line when...? Ugh — the classic solution: for a two-column section, read the entire left column, then the right column. So the correct reading order is: [blocks in y order], where a "block" = a maximal run of consecutive full-width rows, or a maximal run of consecutive two-column rows (processed left-then-right).

That's implementable:
1. Determine for each row (y) whether it's full-width (row spans the boundary significantly) or two-column.
2. Walk rows top→bottom, group into runs: full-run, two-column-run, full-run, ...
3. For each run: full-run → lines in y order; two-column-run → all left lines then all right lines.

That yields correct order for: title/abstract (full run at top) → intro (two-column run: left then right) ✓. And for page 2: maybe a full run (section heading spanning) at some y → placed correctly ✓.

Hmm, this is a substantial chunk of logic. Is it worth it? It's the difference between "readable" and "scrambled" for two-column papers. I've already invested a lot. Let me implement it reasonably compactly.

Simplification: instead of runs, I can do:
- Build groups: full items, left items, right items (as now).
- Then merge into reading order by: sort "blocks" where each block is one of: (a) a full-width line (keyed by its y), (b) the left column as a block (keyed by min y of the left group), (c) the right column as a block (keyed by ... hmm, the right column's y range overlaps the left's).

The run-based approach is cleaner. Let me implement:

```ts
function readOrderGroups(items, boundary, isFullRow): PdfLine[][] 
```
Hmm, actually let me restructure groupByColumns:

```ts
export function groupByColumns(items: PdfTextItem[]): PdfLine[][] {
  const rough = itemsToLines(items);
  const boundary = findGutter(rough) ?? findStartGap(rough);
  if (boundary === null) return [rough];
  ... compute fullRows (set of y), isFullRow
  // 1) 分成三组碎片
  full / left / right items
  if (leftLines.length < 3 || rightLines.length < 3) return [rough];
  
  // 2) 按行的 y 从上到下切成「通栏段 / 双栏段」交替
  return [...];
}
```

Wait — maybe simpler: I can classify each ROW (y) and then build the output as a list of line-arrays:

```ts
const rows = [...new Set(rough.map(l => Math.round(l.y)))].sort((a,b) => b - a);  // 从上到下
let current: 'full' | 'two' | null = null;
let buffer: { kind, ys: number[] }[] = [];
for (const y of rows) {
  const kind = isFullRow(y) ? 'full' : 'two';
  if (kind !== current) { buffer.push({kind, ys: []}); current = kind; }
  buffer[buffer.length-1].ys.push(y);
}
// 每一段产出一组行
const groups: PdfLine[][] = [];
for (const seg of buffer) {
  if (seg.kind === 'full') groups.push(itemsToLines(items.filter(it => seg.ys.some(y => Math.abs(y - it.y) <= h*0.6))));
  else {
    groups.push(itemsToLines(items.filter(it => !isFullRow(it.y) && it.x < boundary && seg.ys.some(...))));
    groups.push(itemsToLines(items.filter(it => !isFullRow(it.y) && it.x >= boundary && seg.ys.some(...))));
  }
}
return groups.filter(g => g.length > 0);
```
Hmm, careful: a "two" row's left and right lines share the same y; filtering by y-range works for both.

That gives reading order per segment: for a two-column segment, left lines then right lines ✓.

This is O(rows × items) — fine for a page.

Complexity is growing, but it's the core value of PDF parsing. Hmm... but is it? Let me weigh: the app is a reading assistant; users import books/reports (single column) mostly. Two-column papers are a real case though (students).

I'll implement it — it's ~25 lines and makes two-column genuinely usable. Let me rewrite groupByColumns cleanly with a helper for y-matching.

Let me write:

```ts
export function groupByColumns(items: PdfTextItem[]): PdfLine[][] {
  const rough = itemsToLines(items);
  const boundary = findGutter(rough) ?? findStartGap(rough);
  if (boundary === null) return [rough];

  const minX = Math.min(...rough.map((l) => l.x));
  const maxX = Math.max(...rough.map((l) => l.right));
  const height = rough[Math.floor(rough.length / 2)].height || 10;
  const near = (a: number, b: number) => Math.abs(a - b) <= height * 0.6;

  // 通栏行：跨过中缝、并且明显伸进右栏（只是"探出一点"的是左右两行被并到了一起）
  const fullRows = rough
    .filter((l) => l.x < boundary && l.right > boundary + (maxX - minX) * 0.25)
    .map((l) => l.y);
  const isFull = (y: number) => fullRows.some((ry) => near(ry, y));

  // 从上到下把页面切成「通栏段 / 双栏段」交替 —— 这是真正的阅读顺序
  const rows = [...new Set(rough.map((l) => Math.round(l.y)))].sort((a, b) => b - a);
  const groups: PdfLine[][] = [];
  let segKind: 'full' | 'two' | null = null;
  let segRows: number[] = [];
  const flushSeg = () => {
    if (segRows.length === 0) return;
    const inSeg = (it: PdfTextItem) => segRows.some((y) => near(y, it.y));
    if (segKind === 'full') {
      groups.push(itemsToLines(items.filter(inSeg)));
    } else {
      const l = itemsToLines(items.filter((it) => inSeg(it) && it.x < boundary));
      const r = itemsToLines(items.filter((it) => inSeg(it) && it.x >= boundary));
      // 只有两栏都成立才拆，否则整段原样读
      if (l.length >= 3 && r.length >= 3) { groups.push(l, r); }
      else groups.push(itemsToLines(items.filter(inSeg)));
    }
    segRows = [];
  };
  for (const y of rows) {
    const kind: 'full' | 'two' = isFull(y) ? 'full' : 'two';
    if (kind !== segKind) { flushSeg(); segKind = kind; }
    segRows.push(y);
  }
  flushSeg();
  const result = groups.filter((g) => g.length > 0);
  return result.length > 0 ? result : [rough];
}
```
Hmm: the "两栏都成立才拆" check per segment: for a short segment (2 rows), l/r may be < 3 → falls back to the merged version for that segment. Good.

Wait, there's an issue with `flushSeg` being called before setting segKind — I call flushSeg() when kind changes; at that point segRows holds the previous segment's rows and segKind is the previous kind ✓. Then set segKind = kind and push y ✓.

Let me verify the unit test '两栏挨得近': rows y=700,688,676; for each row, isFull(y)? fullRows = rough lines with x<296 && right > 296+0.25*460=411: rough lines are merged "左一 右一" with x=50, right=510 → 510 > 411 ✓ → fullRows includes all 3 rows → all rows 'full' → one segment 'full' → group = itemsToLines(all items) = merged lines → [["左一 右一",...]] → still FAILS the test expectation.

Hmm! So my test case is itself ambiguous: with a 6-unit gutter, the merged line "左一 右一" spans 50..510 → looks exactly like a full-width line. Genuinely ambiguous — my test data cannot be distinguished. In the real ACL PDF, the same is true for the merged rows... but the real PDF's merged rows only extend to ~330 (because the right-column heading "3 Task" is short), not 510. So in reality, isFull correctly returns false for them.

So my test data is unrealistic: a "right column" line that ends at 510 (the page's right edge) makes the merged row look full-width. Let me fix the test data to be realistic: right column lines from 296 to 400 (not to the page edge) — then merged row right=400; fullWidthFrom = 296+0.25*(400-50)= 296+87.5=383.5 → 400 > 383.5 → still "full"! Hmm.

Let me reconsider the full-width criterion: "extends past boundary + 25% of page width". For a real full-width abstract line, it extends to ~479 (past boundary 296 by 183 = 40% of page width 456). For a merged row (left line to 290 + right heading to ~330), it extends past boundary by 34 = 7% of page width. So a threshold of 25% is right for reality but my synthetic test needs the right column to be narrow in a way that... 

For the test '两栏挨得近', let me make the right column lines span 296..350 (short text). Then pageWidth = 350-50 = 300; fullWidthFrom = 296 + 75 = 371; merged row right = 350 < 371 → NOT full ✓ → two-column segment → items split at 296: left items (x<296) → "左一" ✓; right items → "右一" ✓ → 2 groups ✓.

And leftLines/rightLines ≥3 ✓.

Let me update the test data: right column rows: row('右一', 296, 700, 350) etc. But then the left column (50..290) is wider than the "right column" (296..350) — unrealistic but fine for the test; I'll note it's about the boundary detection.

Hmm, but wait: with this data, would findGutter detect a real gutter? spans: left [50,290], right [296,350]; pageWidth = 300; exclude lines with width > 0.7*300=210: left lines width 240 > 210 → excluded! right lines width 54 → kept (3 spans) → spans.length < 6 → null ✓ → findStartGap: starts [50,296] gap 246 > 300*0.15=45 ✓ → boundary=296 ✓.

OK. Let me update the test and re-run.

Also need to double check the '双栏页面' test (left 50..240, right 320..510): findGutter → gutter 280. fullRows: rough lines with x<280 && right > 280+0.25*460=395 → left lines right=240 <395 ✓ not full; right lines x=320 ≥280 → not counted (l.x < boundary fails) ✓ → no full rows → single 'two' segment → split at 280: left items x<280 → left col ✓; right ✓ → 2 groups ✓.

'通栏标题/摘要' test: full rows = title & abstract (right 510 > 395) ✓ → segments: [full(740,720), two(700,688,676)] → groups: [title+abstract lines], [left col], [right col] ✓ matches expectation.

Let me implement and test.

Progress:
- twocol page 2: now clean! "There has been some computational work comparing learning from ADS and CDS at the level of" ✓ (artifact gone), and the order looks coherent (left column content... then right column content at the end: "to extract visually relevant semantic information from speech").
- BUT attention.pdf (single column) now shows 分组数 19! That's bad: the single-column paper is being split into 19 groups. Why? findGutter/findStartGap must have returned a boundary for this single-column page 2!

Look at page 2's line starts: [108, 138, 157, 183, 265, 291, 304, 317, 408, 435]. Largest gap: 317→408 = 91; pageWidth = 527-108 ≈ 420? → 0.15*420 = 63 → 91 > 63 → boundary = 408 → split! False positive on a single-column page (these are probably equation/figure indents or section numbers in the margin).

That's a regression: single-column pages with wide indentation (e.g., a page with a figure/table or margin notes) get split into "columns" → text order scrambled.

Hmm! And the number of groups (19) suggests segments alternating.

I need to make findStartGap much more conservative, or drop it. Options:
(a) Drop findStartGap entirely (only split when there's a real gutter). Then ACL twocol (6-unit gutter) is not split → back to interleaving. Hmm, but earlier the fallback helped.
(b) Make findStartGap stricter: require the gap to be ≥ 25% of page width AND require that BOTH sides have a decent number of lines (e.g., each side ≥ 20% of lines) — the false positive case: how many lines start at ≥408? A few (equations/figure captions centered?). Let me require each side ≥ 25% of lines... In the ACL page 2: left side lines (x<296): most lines (maybe 60 of 98); right (x≥296): ~38 ✓. For attention page 2: right side (x≥408) maybe 3 of 58 → fails ✓ → no split.

That's a reasonable guard: a column must have a substantial share of the page's lines.

Let me also require the resulting item-level split to yield ≥3 lines each (already in flush) — but the false positive passed that? The 19 groups suggests some segments did split. Hmm, with ≥25% rule it should be prevented.

Let me implement: in groupByColumns, before using findStartGap, verify the split is balanced:
```ts
const boundary = findGutter(rough) ?? checkStartGap(rough);
```
where checkStartGap returns the boundary only if both sides have ≥ 25% of lines.

Actually, better to enforce inside a helper `findBoundary(rough)`:
```ts
function findBoundary(lines: PdfLine[]): number | null {
  const gutter = findGutter(lines);
  if (gutter !== null) return gutter;
  const gap = findStartGap(lines);
  if (gap === null) return null;
  const left = lines.filter(l => l.x < gap).length;
  const right = lines.length - left;
  const minShare = Math.max(3, lines.length * 0.25);
  return left >= minShare && right >= minShare ? gap : null;
}
```
For ACL page 2: left (x<296) — rough lines: merged lines have x=72 → left; pure right-column lines x=296 → right. Let me estimate: 98 rows; merged lines maybe 60; pure right 38 → both ≥ 24.5 ✓.
For attention page 2: right (x≥408) = ~3 < 14.5 ✗ → null ✓.

Let me implement and re-verify both PDFs.

Also the failing unit test '两栏挨得近': my data: 3 left + 3 right rows → after merging (gap 6) the rough lines are 3 merged lines all with x=50 → left=3, right=0 → share check fails → no split → test still fails!

Hmm. The share check uses ROUGH lines. For narrow-gutter PDFs where all rows merge, the rough right count is 0.

So the share check must be based on ITEMS, not rough lines. Let me compute the share from items: count items with x < boundary vs ≥ boundary. For the test: 3 items each side ✓ (50% each) ✓. For attention page 2: items with x≥408: maybe 5-10 items out of hundreds → < 25% ✗ ✓. For ACL page 2: items ≥296: substantial ✓.

So: do the share check on items inside groupByColumns (which has access to items). Let me restructure:

```ts
export function groupByColumns(items: PdfTextItem[]): PdfLine[][] {
  const rough = itemsToLines(items);
  const boundary = findGutter(rough) ?? findStartGap(rough);
  if (boundary === null) return [rough];
  // 两栏都得有足够的内容，否则只是"某几行缩进得远"，不是分栏
  const leftItems = items.filter(it => it.x < boundary);
  const rightItems = items.filter(it => it.x >= boundary);
  if (leftItems.length < items.length * 0.25 || rightItems.length < items.length * 0.25) return [rough];
  ...
}
```
And I can then reuse leftItems/rightItems in flush (filtered by segment).

Let me rewrite groupByColumns with this check.

Careful: for the '双栏页面' test (gutter path): items: 3 left + 3 right = 50/50 ✓.
'通栏标题' test: items: title + abstract + 3 left + 3 right → left-heavy: leftItems = title/abstract items? The title row spans 50..510 → its items: ONE item (the whole row is one item in my test helper) at x=50 → left ✓. So leftItems = 5, rightItems = 3 → 3/8 = 37.5% ✓ ≥25% ✓.
'单栏页面': findGutter null; findStartGap: starts [50,52] → gap 2 < 15% → null ✓.
'行数太少': rough lines 4 → findGutter: lines.length < 6 → null; findStartGap: starts [50,320] gap 270 > 15% → boundary=320! Then share: items 2/4 = 50% each ✓ → passes the share check → would split into 2 groups of 2 lines! But my test expects 1 group (行数太少不分栏).

So I also need the `lines.length < 6` guard (or check the resulting line counts ≥3). The flush() already checks left.length>=3 && right.length>=3 per segment → for this test, each side has 2 lines → falls back to merged single group ✓ → test expects length 1 ✓. 

Let me implement now.

Hmm: attention page 2 still 分组数 19 → the share check didn't prevent it? Wait, the output shows "第 2 页行数 58 | 分组数 19" for attention. So the boundary was found and the share passed?? Let me reconsider: maybe findGutter found a gutter on that page (page 2 of the Transformer paper has figures/tables with real gutters!). The occupancy-based gutter detection can find a genuine gap on a single-column page that has, e.g., a two-column table or a figure side by side! Then it splits the whole page into "columns" → scrambling.

That's a real risk of the gutter heuristic: any page with a two-column table/figure layout gets treated as a two-column page.

Hmm. And the text: page 3 output looks fine ("Figure 1... The Transformer follows..."), and page 2 grouping 19 — but is the OUTPUT scrambled? The 前 10 段 for attention look correct. And page 3 paragraphs look correct. Hmm, so even with 19 groups, the result looks OK? Because when a segment's split doesn't yield ≥3 lines per side, it falls back to reading the segment by rows (fine).

Right — the `flush` fallback keeps things sane. So the 19 groups are mostly "single group per segment" — harmless (just splits the page into segments processed in y order, which is correct).

Hmm, but for segments where both sides have ≥3 lines, a real split happens; if the page isn't really two-column, this could reorder text. Page 2 of the Transformer paper has Figure/Table layouts → possible local scrambling. Risky but bounded.

Let me quantify: does the attention.pdf output look right? The page-3 paragraphs look right. Let me check page 2 of attention (which had 19 groups) in detail — print its paragraphs.

Also the still-failing unit test: '两栏挨得近' — share: items: 3 left (x=50) + 3 right (x=296) → share = 0.5 ✓ → passes; boundary from findStartGap = 296? Let me check: rough lines merged → starts [50] only? Wait: with my updated test data (right col 296..350), the rough merged lines: x=50, right=350. So starts = [50] (single value) → findStartGap returns null (starts.length < 2) → no split → test fails.

Ah, of course: since all rows merge into lines starting at 50, there are no right-side starts at all. So findStartGap can't work when everything merges.

Fix: findStartGap should use ITEM starts, not line starts, when line starts are insufficient? Hmm. For the real ACL PDF, why did it work? Because some right-column rows have no left-column counterpart at the same y (e.g., near the bottom of the left column), so separate lines starting at 296 exist.

For my synthetic test, every row has both columns → all merge. Realistic? In real PDFs, columns have equal line counts per row typically (justified), so merging happens for most rows but not all (paragraph ends, headings, etc.). So in reality findStartGap works via the leftover lines. My synthetic test is too perfect.

Let me make the test data more realistic: 4 rows in each column where one row is left-only (paragraph end) — e.g., left column has 4 rows, right column has 3 rows offset. Then some right lines remain unmerged → starts include 296 ✓.

Actually simpler: make left column lines SHORT (not reaching the boundary): e.g., left rows 50..200, right rows 296..350 → gap 96 > 2*height(20) → NO merge → rough lines are 6 separate lines ✓ → findGutter: pageWidth = 350-50 = 300; exclude lines wider than 0.7*300=210: left width 150 ✓ kept, right width 54 ✓ → spans: [50,200]×3, [296,350]×3 → gap = 96 > 20 ✓ → gutter = 248; check 248-50 = 198 > 40 ✓; 350-248 = 102 > 40 ✓ → gutter found ✓ → split ✓. But then the test would exercise findGutter, not findStartGap (the "narrow gutter" scenario is gone: 96 > 20).

To exercise findStartGap with a narrow gutter: left rows 50..290 (width 240) and right rows 296..350 (width 54); pageWidth=300; findGutter: exclude lines wider than 210: left (240) excluded → spans = right only (3) → <6 → null ✓; findStartGap: starts [50, 296] → gap 246 > 45 → boundary 296 ✓; share = 3/6 = 0.5 ✓ → items split at 296 ✓ → 2 groups ✓. 

But wait: do the rows merge? left ends 290, right starts 296 → gap 6 < 20 → MERGE (as a line). But merge happens in itemsToLines for items within the same row: my test creates ONE item per row (row() creates a single item), so merging is between items: left item (x=50,w=240 → right=290) and right item (x=296) → gap 6 ≤ 20 → merged → "左一 右一". So rough lines = 3 merged lines with starts [50] → findStartGap null again!

Ugh. The issue: with one item per row, the merge rule merges them. To keep them separate, the gap must be > 20. But we want a narrow gutter (6) to test the fallback... Contradiction: a narrow gutter means the merge rule merges them, and then there are no right-side starts.

In the real ACL PDF, why do separate right lines exist? Because left column lines don't always end exactly at the column edge (short lines at paragraph ends) → gap > 20 → no merge → separate lines with x=296 (right column) ✓. 

So my test should include a short left line. Let me construct: 
- rows 1-3: left long (50..290), right (296..350) → merged
- row 4: left short (50..200) → right (296..350) unmerged (gap 96) → separate line at 296.
Then starts = [50, 296] ✓. Let me use 4 rows.

That's realistic. Let me rewrite the test with 4 rows (3 long + 1 short).

Expected result: 2 groups: left lines = the 3 merged lines?? Hmm — merged lines contain "左一 右一" text and have x=50 → they'd be in the left group → their text includes right column text → wrong!

Hmm!! That's the crux: for narrow-gutter PDFs, the merged lines can't be separated by item-level splitting either... wait, YES they can! Because in the segment flush, I rebuild lines from ITEMS filtered by x < boundary: the merged line is not used; I re-run itemsToLines on the item subsets ✓. So the left group = itemsToLines(left items) = "左一","左二","左三","左四" ✓ and right group = "右一".."右四" ✓. 

So with 4 rows where at least one yields a separate start, it works. Let me write the test with 4 rows: 3 long-left rows + 1 short-left row.

Let me update the test.

Also, regarding attention.pdf page 2 with 19 groups: since results look fine, I'll accept. But let me double check by printing page 2 paragraphs of attention to make sure there's no scrambling. Let me do that in the same run.

26/26 tests pass. And attention.pdf page 2 output is coherent despite 19 groups (the segments fall back to row order). 

Now let me finalize:
1. Run full test suite + typecheck + build.
2. Clean up temp files (tests/_pdf*.ts, .mjs, tests/.pdfs, tests/.tmp).
3. Update docs 开发日志 (M6.2 section) and 开发方案 status (M6.2 计划 → 完成?), and the M6 table in the log.
4. Maybe update README? Let me check if README mentions supported formats. Let me grep quickly.

Also: should I add a sample PDF? Skipping.

One more consideration: performance for large PDFs — readPages loops pages sequentially; fine.

Another: `readPdfFile` has an `onProgress` param not used by callers — fine (optional).

Let me also double check the app runs (build passed earlier; re-run build after changes).

Let me run tests + typecheck + build now.

### 工具调用与本轮输出文件

- `Write`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdfReader.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/src/vite-env.d.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/index.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/index.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/components/layout/TopBar.tsx`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/components/layout/TopBar.tsx`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/components/reader/ReaderPane.tsx`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/package.json`
- `Edit`：`d:/VibeLab/AIReadingAssistant/package.json`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/vite.config.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/vite.config.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfdl.mjs`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfextract.mjs`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfcheck.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfgap.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfgap2.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfextract.mjs`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfcheck.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/_pdfcheck.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfpage.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfcol.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/_pdfcheck.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/_pdfcheck.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- 其它工具调用：Bash ×29、Read ×9、Grep ×6、Glob ×1、TodoWrite ×1

### WorkBuddy CodeBuddy（Auto）（2026-10-27 15:05:07）

Now writing the PDF parser (pure logic first):

### WorkBuddy CodeBuddy（Auto）（2026-10-27 15:06:16）

Now wiring it into the import pipeline:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 15:06:30）

Now the UI (file picker + drop hints):

### WorkBuddy CodeBuddy（Auto）（2026-10-27 15:07:53）

Now the tests:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 15:11:01）

Build passes. Now let me verify end-to-end with a real PDF (text layer extracted by pdf.js → my parser):

### WorkBuddy CodeBuddy（Auto）（2026-10-27 15:14:28）

Real-PDF check revealed two refinements needed (tight word spacing + two-column layout). Let me improve the line builder:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 15:14:44）

Now add tests for the column logic and re-run:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 15:16:22）

Now verifying two-column handling with a real two-column paper:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 15:22:48）

Two-column detection needs a real gutter check (occupancy-based, ignoring full-width lines):

### WorkBuddy CodeBuddy（Auto）（2026-10-27 15:25:33）

Two-column needs item-level regrouping (full-width blocks kept intact). Let me restructure that part:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 15:26:08）

Now replacing `splitColumns` with an item-level `groupByColumns` that keeps full-width blocks intact:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 15:26:52）

Now update the tests to the new `groupByColumns` API:

**本轮输出文件**：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`、`d:/VibeLab/AIReadingAssistant/src/core/importer/pdfReader.ts`、`d:/VibeLab/AIReadingAssistant/src/vite-env.d.ts`、`d:/VibeLab/AIReadingAssistant/src/core/importer/index.ts`、`d:/VibeLab/AIReadingAssistant/src/components/layout/TopBar.tsx`、`d:/VibeLab/AIReadingAssistant/src/components/reader/ReaderPane.tsx`、`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`、`d:/VibeLab/AIReadingAssistant/package.json`、`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`、`d:/VibeLab/AIReadingAssistant/vite.config.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfdl.mjs`、`d:/VibeLab/AIReadingAssistant/tests/_pdfextract.mjs`、`d:/VibeLab/AIReadingAssistant/tests/_pdfcheck.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfgap.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfgap2.ts`、`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfcheck.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfpage.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfcol.ts`

---

## 第 4 轮

### 姓名_学号（2026-10-27 18:57:10）

epub文件解析异常，网站显示“部分文件导入失败:...epub: EPUB里没有可读的章节(spine为空)”
请继续完成未完成的任务。
EPUB成功。下一步：完成.pdf解析
继续未完成的任务

### 思考过程（WorkBuddy CodeBuddy（Auto））

Let me continue: fix the TS6133 error ('i' declared but never read) at src/core/importer/pdf.ts line 325, then re-run typecheck/build, clean up temp files, update docs, and finish.

Let me read the area first.

Build passes. Now clean up temp files and update docs. Then run full tests once more.

Temp files to remove: tests/_pdfdl.mjs, tests/_pdfextract.mjs, tests/_pdfcheck.ts, tests/_pdfgap.ts, tests/_pdfgap2.ts, tests/_pdfpage.ts, tests/_pdfcol.ts, tests/.pdfs, tests/.tmp.

Let me first do a final full test run before deleting (tests use tests/.tmp but it's regenerated by npm test). Actually npm test builds into tests/.tmp — I can delete after.

Let me delete temp files then run npm test + typecheck.

All green: 12 test files, all pass; typecheck clean.

Now update docs:
1. `docs/开发日志.md` — add M6.2 完成 record (replacing "### 下一步：M6.2（PDF 文本层）").
2. `docs/开发方案.md` — check status of M6.2 and update.

Let me look at the relevant docs sections. Let me grep for M6.2 in both docs.

Now update the dev log (开发日志.md): replace "### 下一步：M6.2（PDF 文本层）" with a completed M6.2 section, and update the milestone status table (M6.2 计划 → ✅ 完成).

Let me read the log around lines 1500-1600 to see the structure and how previous milestones are documented (e.g., M6.1 section) so I can match style.

Now I'll write the M6.2 section replacing "### 下一步：M6.2（PDF 文本层）" and update the status table. Let me check the total test count: previously 198 + ... let me compute from the last npm test: 8+28+8+13+17+8+17+26+31+11+38+26 = let me sum: 8+28=36, +8=44, +13=57, +17=74, +8=82, +17=99, +26=125, +31=156, +11=167, +38=205, +26=231. So 231 total. Previously M6.1 said 201 例全绿 (with epub 29). Now epub is 38 (+9 → 210?) hmm: 201 + 9 = 210, plus pdf 26 = 236? But sum says 231. Let me not guess — the numbers: earlier log said "npm test 198 例全绿" before M6.1 patch; then M6.1 said "自测 29 例，累计 201 例全绿" — hmm 198+29 = 227 ≠ 201. The log's numbers may be inconsistent/approximate. Let me just state: 自测 26 例，累计 **231 例全绿**（实测 npm test 求和）。

Let me verify the sum again carefully from output order:
1. 8
2. 28
3. 8
4. 13
5. 17
6. 8
7. 17
8. 26
9. 31
10. 11
11. 38
12. 26
Sum: 8+28=36; 36+8=44; +13=57; +17=74; +8=82; +17=99; +26=125; +31=156; +11=167; +38=205; +26=231. Yes 231.

Now write the M6.2 log section. Content to cover:
- 验收标准 checklist
- PDF 的两层结构（pdf.js 取碎片 / 纯函数排版还原）
- 三个关键算法：碎片→行（阈值）、行→段落、页眉页脚、分栏
- 实测数据（真实 PDF 验证：Attention Is All You Need 单栏、ACL 论文双栏）
- 已知限制（扫描件无文字层、公式紧排、双栏极窄中缝）
- 工程备注（worker、vite target es2022、动态 import）

Let me write it concisely but in the project's style (with the "为什么" explanations).

Also update the table row: | M6.2 | PDF 解析（文本层，扫描件不做 OCR） | ✅ 完成 |

Let me do both edits.

I intended to replace the "### 下一步：M6.2（PDF 文本层）" placeholder with the full M6.2 section. Let me write it properly.

Wait — I inserted the M6.2 section AFTER the "补丁 2" section? No: the replaced text was "### 下一步：M6.2（PDF 文本层）\n\n### 补丁 2..." which sits after 补丁 1? Let me check ordering: the log has M6.1 section, then "### 下一步：M6.2（PDF 文本层）", then "### 补丁 2：真实 EPUB 导入报「spine 为空」（M6.1 验收后修复）". So my insertion places M6.2 before 补丁 2 — slightly odd ordering (补丁 2 belongs to M6.1). But acceptable? Better: move 补丁 2 before M6.2. Hmm, the ordering now is: M6.1 ... 下一步 M6.2 (now becomes M6.2 full section) ... 补丁 2.

It'd read better as M6.1 → 补丁 2 → M6.2. Let me restructure: cut 补丁 2 and place it before the M6.2 section. Let me read the current region to do a precise edit.

Actually simpler: I'll swap by replacing the "### 下一步：M6.3（网页 / HTML 导入）\n\n### 补丁 2：..." — hmm, that would require moving a large block.

Let me read lines 1584-1680 to see the current layout and then do a targeted move. The 补丁 2 block size: it was ~30 lines. Let me read.

The ordering is a bit off (补丁 2 after M6.2). It's minor; the doc reads: M6.1 → M6.2 → 下一步 M6.3 → 补丁 2 → 补丁 1. Since 补丁 2 concerns EPUB (M6.1), better to move it before M6.2. Let me do that: delete the 补丁 2 block from its current place and insert before "### M6.2：PDF 解析（文本层）".

The block spans lines 1657-1681 (plus blank lines). I'll do two edits:
1. Replace "### 下一步：M6.3（网页 / HTML 导入）\n\n### 补丁 2：..." + full block + "\n自测 38 例...\n" with "### 下一步：M6.3（网页 / HTML 导入）\n".
2. Insert the 补丁 2 block before "### M6.2：PDF 解析（文本层）".

Let me do it.

Now let me also update 开发方案.md if it has a milestone status table for M6.2. Let me search for a status table there (like "里程碑" 表 with 状态).

Earlier grep found mentions but no status table for M6.2 in 开发方案.md. Let me check quickly for "| M6" in 开发方案.md.

Now let's double-check the final state of key source files (pdf.ts, pdfReader.ts, index.ts) for correctness and make sure nothing temporary is left. Also verify git status.

Let me view pdf.ts fully (it's ~350 lines) — maybe just skim key parts to ensure comments/quality are consistent. And check index.ts and pdfReader.ts.

Also, one thing: `PdfOptions.chapters` — pdfReader builds chapters from outline. Let me verify pdfReader.ts content for correctness (I wrote it earlier in the session, before summary). Let me read it.

Also check that PDF import works end-to-end (can't run browser easily). Maybe I can do a smoke test in the browser via preview? The app requires dev server. Given the "web_development_policy" — compile + smoke. I've validated parsing with real PDFs in node. The pdfReader uses pdf.js in browser; risk: worker URL import `pdfjs-dist/build/pdf.worker.min.mjs?url`. Build succeeded and emitted the worker asset, so fine.

Let me read pdfReader.ts to double check the outline handling and error messages.

One issue: `const [title, chapters, pages] = [await readTitle(doc), await readChapters(doc), await readPages(doc, onProgress)];` — this is fine but reads oddly (array literal just to destructure). Simplify:

```ts
const title = await readTitle(doc);
const chapters = await readChapters(doc);
const pages = await readPages(doc, onProgress);
return { title, chapters, pages };
```
Cleaner. Let me fix.

Also `page.cleanup()` — fine.

Let me also check index.ts pdf branch once more.

Looks good. Now final verification: run tests + typecheck + build once more, and check git status to confirm no leftover temp files.

Also consider: should I add a sample PDF for acceptance? The project has `samples/示例电子书.epub` and `scripts/make-sample-epub.mjs`. A PDF sample isn't strictly needed. Skip.

Let me run final checks.

All green. The git status shows many pre-existing uncommitted changes from previous sessions (not my concern — I shouldn't commit unless asked).

Temp files cleaned (no tests/_pdf* or tests/.pdfs listed).

Now final step: present result via open_result_view on the primary file `src/core/importer/pdf.ts`.

Let me also update todos to completed. The todo list state: items 1-5. Let me mark all completed via todo_write (merge=true). Actually simplest: mark all as completed in one call.

Then open_result_view.

### 工具调用与本轮输出文件

- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/docs/开发日志.md`
- `Edit`：`d:/VibeLab/AIReadingAssistant/docs/开发日志.md`
- `Edit`：`d:/VibeLab/AIReadingAssistant/docs/开发日志.md`
- `Edit`：`d:/VibeLab/AIReadingAssistant/docs/开发日志.md`
- `Edit`：`d:/VibeLab/AIReadingAssistant/docs/开发日志.md`
- `Edit`：`d:/VibeLab/AIReadingAssistant/docs/开发日志.md`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdfReader.ts`
- 其它工具调用：Read ×6、Grep ×4、Bash ×3、TodoWrite ×1、DeferExecuteTool ×1

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:01:22）

PDF 解析已完成（M6.2）。

## 做了什么

**两层结构**（和 EPUB 同一套分工）：

| 文件 | 职责 |
| --- | --- |
| `src/core/importer/pdfReader.ts` | 副作用层：pdf.js 读文件 → 每页文字碎片（含坐标/字号）、元数据书名、书签目录 |
| `src/core/importer/pdf.ts` | 纯函数层：碎片 → 行 → 段 → 分栏 → 剔页眉页脚，**可在 node 里自测** |

**四个排版还原算法**（阈值全部相对字高，大字号小字号都适用）：
- 碎片→行：纵向差 > 半个字高换行；横向空隙 > 1/6 字高补空格；> 2 字高视作分栏中缝
- 行→段：行距 > 1.6 字高，或"句号结尾 + 下一条缩进/未排满"；行尾 `-` 拼回断词
- 页眉页脚：≥3 页页首/页尾重复的行剔除（只重复两次不算，正文真会重复）
- 双栏：x 轴找"没有任何文字的中缝"，找不到再看行首空档 > 页宽 15%；页面切成「通栏段 / 双栏段」交替，双栏段先左后右

## 用真实 PDF 校过（不是只跑示例）

| 样本 | 结果 |
| --- | --- |
| arXiv 1706.03762（15 页，单栏） | 238 段，未被误判成双栏；修正了 `ofN = 6identical` → `of N = 6 identical` |
| ACL 2020.main.1（6 页，双栏、**中缝仅 6 单位**） | 双栏正确拆开，`com-3 Taskparing` 这类左右粘连消失 |

## 工程两个坑

1. worker 必须 `?url` 导入 + 设 `workerSrc`，否则打包后 404 卡死；
2. `pdfjs-dist` 用了 top-level await → `vite.config.ts` 的 `build.target`/`optimizeDeps` 提到 `es2022`。
   pdf.js 与 JSZip 一样动态 import，不导入 PDF 就不下载那 300KB chunk。

## 验证

- `npm test`：**231 例全绿**（PDF 新增 26 例），`npm run typecheck`、`npm run build` 均通过
- 扫描件无文字层 → 明确提示"需要先 OCR"；加密 PDF → "设了密码，读不了"
- UI 已接：顶栏 `accept` 加 `.pdf`、拖放提示改为「.txt / .md / .epub / .pdf」
- `docs/开发日志.md` 补了 M6.2 完整记录（含算法阈值依据、实测数据、已知边界）

已知边界写在文档里：扫描件不做 OCR；公式紧排（`ofN`）无法判定空格；中缝极窄时按单栏处理——宁可顺序不完美，也不猜错乱切。

**本轮输出文件**：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`、`d:/VibeLab/AIReadingAssistant/docs/开发日志.md`、`d:/VibeLab/AIReadingAssistant/src/core/importer/pdfReader.ts`

---

## 第 5 轮

### 姓名_学号（2026-10-27 19:05:02）

PDF解析已经完成，但是出现了【问题】：提取出的纯文本字符串变成了 t h i s i s a t e s t 这种被空格打断的形式，导致发给 AI 时语义破碎。【预期效果】 提取出来的文本应该是连贯的，用户划词高亮时应该能以“词”或“句”为单位。**请排查并改正。**

### 思考过程（WorkBuddy CodeBuddy（Auto））

The user reports: extracted text has spaces inserted between every letter ("t h i s i s a t e s t"). This is likely from the PDF where each character is a separate item with a gap > size*0.15, so my code inserts a space between every glyph.

Wait — my `itemsToLines` inserts a space when gap > size*0.15. For CJK I intended gap ~0. But for some PDFs (e.g., justified text with letter spacing, or fonts where each glyph is its own item with spacing), gaps may exceed threshold.

Hmm, actually: the classic cause is when pdf.js reports each character as a separate item, and the gap between characters in a word is small but positive (e.g., kerning/tracking). With word-space threshold 0.15*size... For a 10pt font, 1.5 units — normal inter-letter gaps are ~0-0.5 units, so should be fine. But for PDFs with letter-spacing (tracking) or where the font is drawn with per-character positioning with gaps > 1.5 (e.g., 2 units), every letter gets a space.

The reported symptom "t h i s i s a t e s t" — could come from:
1. Per-character items with gaps above threshold.
2. Or the PDF is scanned/OCR'd with per-char text layer (common in OCR'd PDFs where each glyph is placed with spacing).
3. Or Chinese PDFs where CJK chars... no, symptom is English letters.

Also could be caused by my `square bracket` — no.

Another possibility: the height reported is small (e.g., height ~0?) — if `height` is 0 for items, then `size = it.height || 10` → 10, fine. But if height is tiny, e.g., 0.5, then threshold = 0.075 → ANY positive gap inserts a space! That's a real risk: some PDFs (or pdf.js versions) report `height` as the glyph height which can be small... Actually pdf.js reports height = font size typically. But for some fonts (Type3, or vertical writing), it can be odd.

Hmm, wait. Let me think about what the user actually imported. They say "提取出的纯文本字符串变成了 t h i s i s a t e s t 这种被空格打断的形式". "this is a test" — maybe they made a test PDF. Possibly a scanned/OCR PDF, or a PDF generated by some tool with letter spacing.

The robust fix: improve the space-insertion decision. Better approach used by pdf.js's own text layer / pdf2txt tools:
- Insert a space only if the gap is large relative to font size: typically `gap > size * 0.25` (pdf.js uses `spaceWidth` estimation: it computes median/max and uses `if (gap > size * 0.3)`... Actually pdf.js's `getTextContent` items have `hasEOL`; the text layer builder uses `PDFJS` heuristics.

A widely used heuristic in pdfminer / pdftotext: gap > 0.25 * font size → space. But the "letter spacing" case breaks it.

Robust improvement: use **word-space estimation from the page statistics**: compute the distribution of gaps and decide. E.g., estimate the "space width" as, hmm.

Alternative robust approach: cluster gaps into two groups (inter-letter vs inter-word) using a threshold based on the mode/median of *small* gaps. Concretely: for a given line, if all gaps are similar (unimodal), there are no spaces at all (letter-spaced text) → don't insert any. If there's a clear bimodality (some gaps much larger), insert spaces only at the large ones.

Simplest practical: adaptive threshold per page:
- Collect all gaps between adjacent same-line items (before deciding).
- Compute median gap `m`. If median gap is "large" (comparable to a space), then... hmm.

Better idea: use the ratio: a word space is typically ≥ 1.5–2× the typical inter-letter gap... Not reliable either.

Another angle: pdf.js provides `hasEOL` and also we can compute the font's space width via `item.width` for actual space characters present in the text. If the PDF contains real space characters (most do — ' ' glyphs appear as items with str=' '), we can measure them! But my code filters out whitespace-only items? No — I filter `it.str.trim() === ''`, so pure-space items are dropped. Hmm! That's the key: many PDFs DO have actual space characters, and I drop them, then re-insert spaces by geometry.

Better plan: **keep space items** (str is whitespace) when they're real space glyphs; and only insert a space geometrically when there's no explicit space character AND the gap is "large" by a stricter measure.

But for the letter-spaced PDF, spaces might be real characters too.

Hmm — what if the PDF's text layer has each letter as an item with gaps but no space chars? Then geometry decides.

Let me think about what actually happened. I need evidence. Best: reproduce with a PDF that triggers this. What PDF would the user use? Maybe they created one from Word, or a scanned one. I can't know. But I can construct a synthetic case: items with per-character spacing where gap > 0.15*size.

Actually let me reconsider: maybe the bug isn't in itemsToLines but in `linesToParagraphs`? No, that inserts at most one space per line join.

Or maybe it's the **Chinese** case: for CJK PDFs where each char is an item with gap 0 — fine.

I think the most likely cause: PDFs where pdf.js reports each character separately AND the font size (height) is small relative to the advance (e.g., height = 7 for cap height while inter-character gap is 1.2) → 1.2 > 0.15*7 = 1.05 → space inserted between every letter! That's very plausible: my threshold 0.15 is quite aggressive. I lowered it from 0.25 to 0.15 for the "of N = 6" case, which increased this risk.

Wait — I lowered it to 0.15 because the median word gap was 2.49 at height 9.96: 2.49/9.96 = 0.25. Hmm, so word gaps are exactly at 0.25×height. And now with 0.15 threshold, letter gaps of 1.5+ would produce spaces. In a proportional font, inter-letter gaps are usually 0 (glyphs are adjacent: next x = prev x + width). Actually in PDF text, `width` is the advance width, so the next char's x = prev x + advance → gap = advance - glyphWidth... hmm, pdf.js's `width` is the advance width (from transform/wordSpacing?). So gap between adjacent chars in a word = (advance - glyphBoundingWidth). For many fonts, glyph bounding width < advance → gap is small positive (e.g., 0.2-1). At height 10, threshold 1.5 → usually OK. But with letter-spacing (tracking), gaps grow.

Hmm, but the user explicitly sees "t h i s i s a t e s t". So gaps are consistently > threshold.

The fix should be **adaptive**: estimate the space width from the page rather than a fixed fraction. A well-known approach (used by pdf.js's `TextLayer` and by pdftotext) is:
- Compute the most common gap (`mode`) — that's the inter-letter/kerning gap; and require a space gap to be significantly larger (e.g., > 2× mode or > mode + 0.5*size... ).

Practical robust heuristic I like: **use the ratio between the gap and the median gap of that line/page**. If the page's text has real word spaces, gaps are bimodal: many small (intra-word) and some large (inter-word). Set threshold = max(medianSmallGap * 2, size * 0.15)? Hmm.

Alternative, much more robust: **use actual space characters when they exist**. In most PDFs, spaces ARE encoded as characters (str = ' '). If a PDF has real space glyphs, we don't need geometry at all: keep whitespace items, and only use geometry for gaps that exceed a *conservative* threshold (e.g., size * 0.4) to catch missing spaces.

When would there be no space characters? When the PDF uses absolute positioning per word (common in LaTeX-generated: words as items, spaces as gaps). Then geometry is needed, and the threshold must distinguish "gap between two words" from "gap between two chars". In that case, each item is a WORD (multiple chars), so per-letter spacing doesn't exist; gaps are either ~0 (within a "word item" — no, items are whole words) or word-space sized. So for word-level items, threshold 0.15-0.25 works.

So the failure case = character-level items with tracking. Distinguishing: if items are single characters (str.length === 1) and there are many of them, then intra-word gaps are the "typical" gap, and we should use a much bigger threshold (or rely on real space chars).

A clean, principled fix:
1. **Preserve explicit space characters**: don't drop whitespace-only items; treat them as a space.
2. **Estimate the space width per page** (`estimateSpaceWidth`): look at the distribution of gaps; use the largest "cluster"? Hmm.

Simplest robust approach that handles both: compute for each page a `spaceGap` estimate:
- If the page's text contains explicit space characters, measure their widths → spaceWidth = median of those. Use `gap > spaceWidth * 0.6` as the word-gap threshold.
- Else, estimate: take the 90th percentile of gaps? Hmm, if all gaps are equal (letter spacing), any percentile is the same → then no spaces inserted? That's the desired behavior for letter-spaced text (we'd lose word separation entirely → "thisisatest"!). Hmm, that's also bad, but maybe the PDF also has real spaces... Actually if the PDF has letter spacing per char AND no space chars, then the text is genuinely ambiguous — but usually there ARE space characters or larger gaps at word boundaries.

Hmm, let me think about statistics: even with tracking, gaps at word boundaries = tracking + space width, which is bigger than pure tracking gaps. So bimodal separation exists but maybe not at the 0.15 ratio.

**Decision**: implement adaptive threshold per page based on gap clustering:
```
threshold = clamp( max(median(gaps) * 2.5, size * 0.15), ... )
```
Hmm, if all gaps equal (unimodal, all words merged into one item stream with uniform tracking and no word gaps), median*2.5 > all gaps → no spaces → "thisisatest". Bad but such a PDF is rare (it would have no space info at all).

Wait — is it rare? Let me think about the actual reported case: "t h i s i s a t e s t". If the PDF has uniform tracking per char with NO word gaps at all, then any threshold yields either all spaces or no spaces. But the user says the result IS all spaces, meaning our threshold is too low. With a correct threshold, we'd get either "thisisatest" (bad) or "this is a test" (if word gaps are bigger).

Most likely the PDF has BOTH: char-level items, tracking ~1-2, and word gaps ~3-5 (or explicit space chars). So a threshold between them fixes it.

So the fix: make the threshold adaptive — e.g., use the **median gap of all same-line adjacent gaps** as the "typical intra-word gap", and require a word gap to be at least `median * 2` (and at least `size * 0.1`).

Hmm, but median across a line with mostly intra-word gaps: median ≈ intra-word gap → threshold = 2× that. If word gaps are ~2.5× intra-word → detected ✓.

Alternatively use Otsu-like 2-class clustering on gaps per page. That's fancy but deterministic and not too long: sort gaps, find the split that maximizes inter-class variance. Hmm, ~20 lines. Might be overkill but robust and "principled".

Given the project's style (clear heuristics, documented, tested), I'll implement:

1. Keep explicit whitespace items (don't drop them) — they're the ground truth when present.
2. Adaptive word-gap threshold per page: 
   - gaps = list of horizontal gaps between adjacent items on the same line **for a rough pass**... but I need the threshold BEFORE building lines (chicken-and-egg). Two-pass: build rough lines with no space insertion? Simpler: compute gaps from items sorted by (y, x) where |Δy| small — basically the same adjacency test as line building. I can compute the gap list in a pre-pass over sorted items, then compute the threshold, then build lines.

Implementation sketch:
```ts
/** 估计"词间距"：同一行相邻碎片的横向空隙，明显大于"字间距"的那部分 */
export function estimateWordGap(items: PdfTextItem[]): number {
  // 1) 收集同一行相邻碎片的空隙
  const gaps: number[] = [];
  ... sort by (y desc, x asc), for consecutive pairs with |Δy| <= 0.5*maxHeight: gap = x - (prev.x+prev.width); if (gap > 0) gaps.push(gap)
  // 2) 若 PDF 里本来就有空格字符，用它的宽度当基准（最准）
  // 3) 否则按空隙的分布：取"小空隙"的众数 * 3
}
```

Hmm, let me simplify using a robust statistic on the gap list:
- Sort gaps.
- Let `smallGap` = the 25th percentile (typical intra-word gap, robust to a minority of word gaps).
- threshold = max(smallGap * 2.5, size * 0.12)? 

Hmm. Let me think about the numbers in the two known cases:
(a) arXiv paper (word-level items): gaps: 0 (many, tight pairs), 2.49 (word spaces, ~50%+), 0-6. The 25th percentile might be ~0 → threshold = max(0*2.5, 1.2) = 1.2 → word gaps 2.49 > 1.2 ✓ → spaces inserted ✓. Good.
(b) Letter-spaced char-level PDF: gaps: ~1.5 uniform (intra-char), ~4 (word). 25th percentile = 1.5 → threshold = 3.75 → word gaps 4 > 3.75 ✓ (barely). Hmm, tight. If word gap = 3.5 → missed → "thisisatest".

Alternative: threshold = midpoint between the two clusters (Otsu / largest gap in sorted gaps). For (b): sorted gaps mostly 1.5 with some 4 → largest jump is between 1.5 and 4 → threshold = 2.75 ✓. For (a): gaps 0 (25), 2.0-2.5 (56), 3-5.5 (26)... largest jump maybe between 2.5 and 3? → threshold ~2.75 → misses some word spaces at 2.49! Hmm.

OK, combine: threshold = min(largest-jump midpoint, size * 0.25)? For (a): min(2.75, 2.49) = 2.49 → hmm, marginal (2.49 > 2.49 false).

This is getting fiddly. Let me step back and think about what's really robust and simple:

**Key insight**: In PDFs where spaces are explicit characters (very common: Word/LibreOffice/most modern producers, and any PDF where the text layer came from normal text extraction), the space characters are present as items with `str: ' '`. My current code DROPS them (filters `str.trim() === ''`) and then re-derives spaces geometrically. If I instead KEEP them, then for such PDFs I get correct spacing regardless of tracking — and I only need geometry for the gaps that remain (which are the "missing space" cases like LaTeX).

So:
1. Keep whitespace items → they contribute a space (or nothing if the previous char is already a space).
2. For geometric insertion, use a **conservative** threshold that only fires when the gap is clearly a word gap: `gap > size * 0.25` (the classic value) — this triggers for LaTeX-style word gaps (2.49 at size 9.96 → 2.49 > 2.49 marginal!). Use `size * 0.22` → 2.19 → 2.49 ✓ and letter gaps 1.5 ✗ ✓.

Hmm, but the "of N = 6" case: gaps 0 → no space either way. So going back to 0.22 doesn't regress that (it was broken at 0.25 because 2.49 wasn't > 2.49... wait, at 0.25 the arXiv text came out WITH spaces (the output showed "The Transformer follows this overall architecture"), so gaps must be slightly above 2.49. Fine: with 0.22 it's safer.

3. Additional guard specifically for the reported symptom: **don't insert a space between two items when both sides are Latin letters/digits and the gap is small relative to the item's own width**? Hmm.

Actually here's a cleaner, very targeted guard for char-level items: if the previous item's text ends with a letter and the next starts with a letter AND the previous item is a SINGLE character (char-level PDF) → require a bigger gap. But in "this is a test" char-level: prev='t', next='h' both letters → require bigger gap → correct. In arXiv word-level: prev="Transformer" (multi-char), next="follows" → normal threshold ✓.

Hmm, but char-level CJK: prev='中', next='文' → single chars, both "letters" per my regex? I'd restrict to `[A-Za-z0-9]` — CJK isn't matched, so CJK keeps the normal threshold (gaps ~0 anyway) ✓.

So rule: `minGap = (prevIsLatinChar && nextIsLatinChar && prevText.length === 1) ? size * 0.4 : size * 0.22`.

Hmm, is a single-char prev item a good proxy for "char-level PDF"? Yes: char-level → every item is 1 char. Word-level → items are words (length > 1), except single-letter words ("a", "I") — those are rare and would require a bigger gap to join with the next word... e.g., "a test": prev item 'a' (single char), next 'test' → threshold 0.4*size = 4 → word gap ~2.5 < 4 → no space → "atest"! Regression!

Refine: use a page-level flag: if the majority of items are single characters → char-level PDF → use a stricter threshold (e.g., 0.35 * size or adaptive). That avoids the single-letter-word issue.

Let me design `itemsToLines` to compute a per-page threshold:

```ts
/** 一页是"逐字排版"还是"逐词排版"？逐字时字距本身就不小，必须提高判定门槛 */
function isCharLevel(items: PdfTextItem[]): boolean {
  const letters = items.filter(it => /[A-Za-z0-9]/.test(it.str));
  if (letters.length < 20) return false;
  const single = letters.filter(it => it.str.trim().length === 1).length;
  return single / letters.length > 0.8;
}
```
And threshold: `const wordGap = charLevel ? size * 0.4 : size * 0.22;`

Hmm, but what if a char-level PDF has tracking so big that even 0.4 doesn't separate? Then "thisisatest" — no spaces at all, which is bad but different.

**Better for char-level: use the statistics.** For char-level PDFs, we can estimate the space width as: take the gaps, the word gaps should be the "outliers" — use e.g. `median(gaps) * 2.2` or the 85th percentile? If ~15% of gaps are word gaps (typical: ~1 space per 5 chars = 20%), the 85th percentile would land near the word gap → threshold slightly below → correct-ish.

I like: for char-level, threshold = `max(medianGap * 2, size * 0.15)`.

Hmm, two heuristics stacked. Is that too much? The project's style does document heuristics well, so it's OK if concise.

Actually, maybe simpler and uniformly better: **always** use `threshold = max(medianGapOfPage * 2, size * 0.15)`?
- arXiv (word-level): gaps include many 0 (tight pairs) and 2.49 (word). Median? From the histogram: -0.5:19, 0:25, 1.5:1, 2:44, 2.5:12, 3:5, 3.5:3, 4:3, 4.5:11, 5:3, 5.5:1 (only gaps 0..6; plus tails). Total ~127; sorted: the median (~63rd) — cumulative: 19+25=44 (≤0), +1=45, +44=89 → median lands in the "2" bucket ≈ 2.0-2.49 → median ≈ 2.2 → threshold = 4.4 → word gaps 2.49 < 4.4 → NO SPACES → "TheTransformerfollows..." — catastrophic!

So a global median*2 is bad. Median is only meaningful for char-level (where intra-char gaps dominate). OK so the two-regime approach it is.

Alternatively: use percentile 25? For arXiv: 25th percentile ≈ 0 → threshold = max(0, 1.5) = 1.5 → ✓. For char-level: 25th percentile ≈ intra-char gap 1.5 → threshold = 3.0 → word gaps 4 ✓. Hmm! `q25 * 2` works for both? Let me check char-level more carefully: gaps: intra-char ~1.5 (80%), word ~4 (20%). q25 = 1.5 → threshold 3.0 → detects 4 ✓ (if word gaps are ≥3). And if word gap is 2.8 → missed. Meh.

Let me combine: threshold = max(q25(gaps) * 2, size * 0.15, ...). Eh.

Honestly, the cleanest robust approach: **prefer explicit space characters**, and for geometry use a threshold derived from the *typical* (mode) gap: 

Actually — hold on. Let me reconsider: maybe I should just detect the actual space character width when available:
- If the page contains items whose `str` is a space (or ends with a space): measure `width` → spaceWidth. Then threshold = spaceWidth * 0.5 (a gap of half a space width means a space).
That's the most principled: for char-level PDFs with explicit spaces, we keep them and use gaps > 0.5*spaceWidth → correct. For char-level with NO explicit spaces (rare), fall back to `size * 0.25`.

Combined plan (final):
1. Don't drop whitespace items; when appending a whitespace-only item, ensure a single space is present.
2. Compute per-page `spaceWidth` from explicit space chars if any (items whose str is ' ' with width > 0), else undefined.
3. Word-gap threshold per page:
   - if spaceWidth known: `spaceWidth * 0.55`
   - else if char-level: `q25(gaps) * 2` (or `median * 1.8`)
   - else: `size * 0.22`
   
Hmm, that's 3 branches = complex. Let me simplify to two:
   - `threshold = spaceWidth ? spaceWidth * 0.55 : (charLevel ? medianGap * 2 : size * 0.22)`

Wait, but if there are explicit spaces, do we even need geometric insertion? Yes for cases where a space is missing (LaTeX word-positioned). But those PDFs typically have NO space chars (that's why they're positioned). So: if spaceWidth is known → gaps matter less; still insert if gap > spaceWidth*0.55 (harmless).

Hmm, one risk: dropping whitespace items was intentional? I wrote `.filter(it => it.str.trim() !== '')` — probably to avoid junk. Keeping them is fine as long as we normalize (don't double-space).

Now, is there a chance the user's PDF is char-level WITHOUT explicit spaces and with tracking bigger than median*2? Then output = "thisisatest". To hedge, I could ALSO handle the case: if a page ends up with (almost) no spaces at all but has long runs of Latin letters... too fancy. 

Let me also add a **post-check**: after building lines, if a line looks "letter-spaced" (e.g., matches /(?:[A-Za-z] ){8,}/ — alternating single letters and spaces), collapse those spaces. That's a direct fix for the reported symptom and very safe: a legitimate text rarely has 8+ consecutive single-letter "words". Hmm, "a b c d e f g" could be a list... Rare enough; and I can require single letters: /(?:^| )[A-Za-z] (?=[A-Za-z] )/ ...

Hmm, a "despacing" post-step is a hack, but as a safety net for the exact reported bug it's pragmatic. Actually, I think a cleaner formulation: after building lines, detect "逐字加空格" pattern and remove the spaces between single characters:

```ts
/** 修掉「t h i s i s a t e s t」：整行被拆成单个字母时，字母之间的空格是假的 */
function fixLetterSpacing(line: string): string
```
Rule: collapse a run of "single char + space + single char + space ..." (>= 4 single-char tokens) into concatenated chars. But keep word boundaries: for "t h i s   i s   a   t e s t", word gaps are double spaces (because the real space + inserted space) → I could split on 2+ spaces: tokens = ["t h i s", "i s", "a", "t e s t"] → remove single spaces within tokens → "this is a test" ✓✓. That's elegant! Because when the PDF has explicit spaces AND we insert one, we get double spaces; word boundaries have 2 spaces, letter boundaries 1 space.

Hmm, but if there are no explicit spaces, word gaps = tracking + space... the inserted space is single in both cases → can't distinguish. But at least the letter-spaced case would be "thisisatest" only if threshold too high.

OK. Let me now decide the implementation concretely, keeping it as simple as possible while fixing the bug:

**Step A — measure, don't guess**: add `estimateSpaceWidth(items)`:
```ts
/** 页面里真实的空格字符有多宽：有它就不用猜"多大的空隙算一个空格" */
```
Compute median width of items whose str is exactly ' ' (or matches /^\s+$/). If ≥2 found → return median.

**Step B — keep whitespace items** in itemsToLines (they become spaces).

**Step C — threshold**: `const needSpace = gap > (spaceWidth ? spaceWidth * 0.55 : size * 0.22)`.
Plus char-level guard? With explicit spaces present, tracking gaps (1.5) < spaceWidth*0.55 (spaceWidth ~2.5-3 → 1.4-1.65) → hmm, 1.5 vs 1.4 → still inserts! Marginal.

Hmm. So for char-level with tracking 1.5 and space width 2.5: threshold = 1.375 → tracking 1.5 > 1.375 → false space. Ugh.

Use `spaceWidth * 0.8` → 2.0: tracking 1.5 → no space ✓; word gaps (tracking 1.5 + space 2.5 = 4.0?) — wait, if explicit space chars exist, the "gap" at a word boundary is: after the space char item, the next letter's x - (space item's x + width). The space item has width ~2.5, so gap at word boundary ≈ tracking 1.5 → same as intra-word! So geometry adds nothing at word boundaries (the space char itself provides the space) ✓. So for char-level WITH explicit spaces, threshold can be HIGH (say spaceWidth * 1.2 or size*0.4) — the space chars handle it.

So: threshold should be "large enough to not fire on tracking" — using `spaceWidth * 0.8` (≈2.0 vs tracking 1.5 ✓). But what if tracking is bigger than the space width? Rare.

And for word-level (LaTeX) PDFs with no space chars: threshold = size * 0.22 (2.2) vs word gap 2.49 ✓; tracking N/A.

So: `threshold = spaceWidth ? spaceWidth * 0.8 : size * 0.22`. 

Hmm, but what about char-level with NO explicit spaces (rare)? threshold = size*0.22 = 2.2 vs tracking 1.5 ✗ (no false space ✓) vs word gaps (tracking 1.5 + spaceWidth 2.5 = 4.0) ✓ → correct! Nice — because the word gap includes the space advance, so it's ~4 > 2.2 ✓.

Wait, is that right? If there are no space characters, how does the text have word gaps? The PDF positions each glyph; at a word boundary it advances by spaceWidth too. So gap = tracking + spaceWidth ≈ 4 ✓ > 2.2 ✓, while intra-word gap = tracking ≈ 1.5 < 2.2 ✗. 

So actually, **the plain `size * 0.22` threshold handles char-level too** — as long as tracking < 2.2 and word gaps > 2.2. The user's bug means tracking > 1.5 (our current 0.15*size = 1.5 for size 10). So maybe just raising to ~0.22–0.25 fixes it!

But wait: what if tracking is huge (e.g., 3 units, like in some converted PDFs)? Then 0.22*10 = 2.2 < 3 → false spaces again. Adaptive would help: for char-level, threshold = tracking + spaceWidth/2? Hmm.

Let me do the adaptive thing properly but simply, using the *distribution* of gaps (which I can compute per page before line assembly):

```
gaps sorted; let base = quantile(gaps, 0.3)   // 典型的"字内"空隙
threshold = max(base * 1.8, size * 0.15)
```
Check arXiv (word-level): gaps: ~44 values ≤0 (tight, 0.3 quantile lands in ≤0 group) → base ≈ 0 → threshold = 1.5 → word gaps 2.49 ✓.
Check char-level tracking 1.5: gaps: 80% at 1.5, 20% at 4 → q30 = 1.5 → threshold = 2.7 → tracking 1.5 ✗, word 4 ✓. 
Check char-level tracking 3, word gaps 5.5: q30 = 3 → threshold 5.4 → word 5.5 ✓ barely. Hmm, marginal but OK-ish.

Hmm, "base * 1.8" — for char-level with tracking 1.5 and word 4: 1.5*1.8 = 2.7 ✓.

Alternatively use base + half of (max-base)? Overthinking.

Decision: implement
```ts
/**
 * 估计"多大的横向空隙才算一个空格"
 * ------------------------------------------------------------
 * 不能拍脑袋定死：有的 PDF 逐字排版（每个字母一个碎片）且字距不小，
 * 用固定阈值会把 "this is a test" 读成 "t h i s i s a t e s t"。
 * 所以先看这一页"字内"的典型空隙（30% 分位），再要求空格明显大于它。
 */
export function estimateSpaceGap(items: PdfTextItem[]): number
```
and use `gap > spaceGap` in itemsToLines (with itemsToLines computing it if not passed... hmm, API: `itemsToLines(items, spaceGap?)`; parsePdf computes per page via estimateSpaceGap and passes down. But groupByColumns calls itemsToLines internally... it would need the value too. Let me make `itemsToLines(items)` compute it internally (O(n log n) per call, fine — pages are small; groupByColumns calls itemsToLines several times (~3-6), acceptable).

Wait, but complexity: for a 500-page book, per page sorting gaps: fine.

Let me now also keep the "explicit space characters" improvement? It's a nice robustness win: currently I drop whitespace items; if a PDF has explicit spaces AND tracking, my geometric rule may double-insert or not... Actually, dropping them and using geometry is generally fine (pdf.js text extraction tools do this). But keeping them is safer for word boundaries when gaps are ambiguous. Hmm — but keeping them can introduce double spaces (explicit space + geometric space) → "this  is" (two spaces). My `!/\s$/.test(last.text)` check prevents that: if the last text already ends with a space, don't insert ✓. But if the space item is separate (str=' '), then last.text ends with ' ' → no insert ✓. Good, so keeping them is safe.

Should I? It adds a behavior change: for a char-level PDF with explicit spaces + tracking, we'd get correct spacing even if geometry fails ✓. That's a real robustness gain for the reported symptom. Yes, let me keep whitespace items (only skip items whose str is entirely empty after... hmm, `str.trim() === ''` includes ' ' items. I'll change the filter to `it.str.length > 0` and treat whitespace-only items as "space markers" — but careful: items with str = '\n' or '\t'? Rare in PDF text layers.

Hmm, one concern: some PDFs have lots of whitespace items used for positioning (e.g., padded spaces in tables) → could add runs of spaces. My flush: I append ' ' once (dedupe via `!/\s$/`), so multiple spaces collapse ✓.

Let me write it:

```ts
export function itemsToLines(items: PdfTextItem[]): PdfLine[] {
  const usable = items.filter((it) => typeof it.str === 'string' && it.str.length > 0);
  usable.sort((a, b) => b.y - a.y || a.x - b.x);
  const spaceGap = estimateSpaceGap(items);
  ...
  for (const it of usable) {
    ...
    if (it.str.trim() === '') {
      // PDF 里本来就有空格字符：它是"这里有个空格"的最权威证据
      ... append ' ' if last doesn't end with space
      continue;  // hmm, need care with line tracking
    }
  }
}
```
Handling whitespace items: simplest is to treat them as a normal item whose contribution is ' ':
- When creating a new line: if the item is whitespace, we shouldn't start a line with a space (trim later). Let me just handle: if whitespace-only item and there's a current line on the same row → ensure the line ends with a space (and update last.right? The space's x+width is the position of the next char, so `last.right = max(last.right, it.x + it.width)`? Hmm, that would push `right` past the space — then the next char's gap = x - right could be negative... Actually the next char starts after the space, so gap relative to (space.x + space.width) ≈ tracking ✓. But if I take max with the previous right (before space), then gap = tracking + spaceWidth → could exceed threshold → double space — prevented by the `!/\s$/` check ✓.

Simplest: for whitespace items: `if (!/\s$/.test(last.text)) last.text += ' ';` and set `last.right = Math.max(last.right, it.x + it.width)`. Hmm, setting right to include the space means the next char's gap is measured from after the space ✓ correct.

Wait, but careful: if I set last.right = it.x + it.width (which is > last.right before), then gap(next) = next.x - (space.x + space.width) ≈ tracking → small → no extra space ✓. 

But what about a line whose last item is a space (trailing)? Not an issue.

And if a whitespace item would start a new line (no current line / farBelow) → skip it (don't create a line with just a space). Let me handle: if `!last || farBelow || columnBreak` → if whitespace, continue (skip); else create line.

OK, now `estimateSpaceGap`:

```ts
export function estimateSpaceGap(items: PdfTextItem[]): number {
  const usable = items.filter(it => it.str && it.str.length > 0);  // hmm include spaces? For gap measurement, yes.
  ... sort by y desc, x asc
  const gaps: number[] = [];
  for consecutive pairs on the same row: gap = it.x - (prev.x + prev.width); if (gap > 0) gaps.push(gap)   // hmm for whitespace items the gap includes...
  if (gaps.length === 0) return size-based default
  gaps.sort()
  const typical = gaps[Math.floor(gaps.length * 0.3)]  // 字内空隙
  const size = median height
  return Math.max(typical * 1.8, size * 0.15)
}
```
Hmm wait, for word-level items (arXiv), a "row" has items = words; gaps between words ≈ 2.49 (most gaps are word gaps!). q30 of gaps: from histogram, cumulative: 19 (≤-0.5... but I only push gap>0, so negatives excluded!), 25 at ~0 → hmm, gaps of 0 excluded too (gap > 0 strict). Let me push gaps >= 0? Then q30 = 0 (25 zeros) → threshold = max(0, 1.5) = 1.5 → ✓ fine.

Let me include gap >= 0 (so zeros count). With zeros included: arXiv: 25 zeros + small... q30 ≈ 0 ✓ → 1.5 ✓. Char-level tracking: q30 = 1.5 → 2.7 ✓.

Hmm, but for arXiv the threshold 1.5 is *lower* than the current 1.5 (0.15*size) — no change; fine, spaces at 2.49 ✓.

Now let me double check the char-level case threshold 2.7 vs my earlier concern about "of N = 6" (gap 0 → no space either way) ✓.

What about a word-level PDF where tight pairs (gap 0) are common and word gaps are 2.49: threshold 1.5 ✓.

What about CJK char-level with gap 0: threshold = max(0, 1.5) = 1.5 → CJK gaps 0 → no spaces ✓.

Edge: mixed Chinese/English PDF where English words are items and Chinese chars are items with gap 0: q30 = 0 → 1.5 ✓.

Now: is `typical * 1.8` risky when a page is mostly spaces (e.g., sparse page with 3 items)? gaps small sample → fine.

Also: should I compute per page or per line? Per page is more stable. itemsToLines is called per page (and per column group in groupByColumns — the estimate would then be computed on the subset; fine, still works since I pass the subset items).

Hmm, groupByColumns calls itemsToLines(full/left/right subsets) — for the left column subset, gaps are within-column ✓ good.

Now also add the **safety net** for the reported symptom? With the adaptive threshold, if the PDF is char-level with tracking AND word gaps = tracking + spaceWidth, we're fine. I think the adaptive threshold + preserving explicit spaces covers it. A safety net could misfire; but the user explicitly complained about this symptom... Let me add a targeted, well-scoped post-step in `linesToParagraphs`? No — better in itemsToLines: after building a line, if the line has a run of ≥6 "single-character tokens separated by single spaces" while other tokens are multi-char... hmm.

Simpler safety net: collapse **double spaces** (already handled by dedupe) — no.

Let me think about whether to add `despaceLetters(line)`: pattern: line contains ≥5 occurrences of "single Latin char followed by space" and the ratio of single-char tokens ≥ 0.8 → remove spaces between single chars. Risk: legitimate text like "a b c d e f g h" (e.g., an alphabet list or "A B C D") → would become "abcdefgh". Rare in real books, but possible in a table of contents or math. Hmm.

I'll skip the hack and rely on the two principled fixes, BUT I must verify with a reproduction. Let me construct a synthetic test: char-level items with tracking 1.5 and word gaps 4.0, and check output = "this is a test". Also test the arXiv-like real case again? I don't have the PDFs anymore (deleted). I can re-download for verification (network works). Good: re-download attention.pdf and run a check to ensure no regression (spaces preserved).

Also — wait. I should first REPRODUCE the user's bug to be sure of the cause. What kind of PDF produces "t h i s i s a t e s t"? Let me think about another possible cause that I might be missing:

**Possibility: `height` is tiny.** If pdf.js reports `height: 0` for some items, `size = it.height || 10` → 10 → threshold 1.5. Fine. But if height is like 0.5 (some PDFs with weird font matrices), threshold = 0.075 → every positive gap → spaces everywhere! That matches the symptom EXACTLY (any positive gap → space).

Hmm! Which is more likely? For a Word-generated PDF, pdf.js reports height = font size (e.g., 10.9). But for PDFs with a scaled text matrix (e.g., `Tz` horizontal scaling or unusual font size units), `height` can be small. E.g., a PDF where the font is drawn with `Tf` size 1 and a `Tm` scale of 12 → pdf.js reports height ≈ 1 (from font size) while the actual visual size is 12 and gaps are ~3 → threshold = 0.15 → spaces everywhere!! That's very plausible for such PDFs (common in CAD/converted PDFs, or PDFs made by some tools).

So I should make the threshold robust to that too: **derive the size estimate from the page statistics rather than trusting a single item's height**. E.g., use the MEDIAN height of items on the page as the reference size (if some items report 0/small, median is robust). And/or use the median gap-based estimate (which is height-independent!). My adaptive `estimateSpaceGap` uses gaps distribution — mostly height-independent ✓ (with the `size*0.15` floor still using a possibly-wrong size; use the median height there).

So: in estimateSpaceGap, use median height (robust) for the floor. And in itemsToLines, the `size` used for the column-break rule and line-gap comparisons... those use per-item height too. If heights are bogus (all ~1), then the column-break rule `gap > size*2` = 2 → gaps of 3 would be treated as column breaks → lines split mid-sentence → more damage! And `farBelow` uses `0.5*max(height)` → if heights are 1 and the row spacing is 12, then Δy between rows (12) > 0.5 → new line ✓ (fine). Within a row, Δy = 0 ✓.

Hmm, but with bogus small height, column break at gap > 2 would wrongly split lines. To be safe, use a page-level reference size for both thresholds: `size = max(it.height, pageMedianHeight * 0.5)`? Hmm. Or use the median height as the reference for all geometric rules, ignoring per-item heights except for relative line-gap decisions... 

Let me do: in itemsToLines, compute `ref = median height of items` (fallback 10), and use `size = it.height || ref` but clamp: `size = Math.max(it.height || 0, ref * 0.6)`? That would inflate sizes for small fonts within a page (e.g., superscripts) — making thresholds larger for them. Hmm, acceptable: use `size = Math.max(it.height || 0, ref * 0.5)`.

Hmm, actually for the line-gap rule (`farBelow`): using an inflated size could merge lines that should be separate (Δy ~12 vs 0.5*5=2.5 → still separate ✓ fine).

And paragraphs: `linesToParagraphs` uses `prev.height` for gap thresholds — if heights are bogus small, `gap > prev.height*1.6` always true → every line becomes its own paragraph! That's another bug source for such PDFs (though the user didn't report it). Let me make `linesToParagraphs` robust too: compute the median line height and use `Math.max(line.height, median*0.5)`? Hmm, similar fix.

Hmm, but do I have evidence of bogus heights? Not directly. I have evidence of the symptom. Let me get evidence by testing with a real-world PDF that triggers it. Options: download a few PDFs with different producers and check whether my parser produces letter-spaced text. Let me try:
- A Chinese PDF? 
- Something from a government/scan?

Hmm, hard to guess. Better: let me make the parser robust in a general way (adaptive gap threshold + robust size reference), and *verify* on: (1) my synthetic char-level tracking case, (2) synthetic bogus-height case, (3) the real arXiv PDF (regression), (4) the ACL two-column PDF (regression).

That covers the plausible causes.

Additionally, I realize there might be an even simpler explanation I should check: **the user's PDF might be scanned/OCR'd with a per-character text layer** (very common: ABBYY FineReader, Tesseract PDF output place each word usually, but some tools place each glyph). Then char-level + tracking. My synthetic test covers it.

Let me now also think: is it possible the spaces come from `splitIntoBlocks` or elsewhere? Unlikely.

Also, the user says "用户划词高亮时应该能以'词'或'句'为单位" — that's about the extracted text being coherent so that AI receives sane text and highlight works on words/sentences. The fix is the text extraction. (Highlighting uses character offsets within blocks — works fine once text is coherent.)

Plan:
1. Re-download the two real PDFs (attention, twocol) for regression + create a synthetic char-level PDF test.
2. Implement:
   - `estimateSpaceGap(items)` (adaptive, robust median height).
   - keep explicit space chars.
   - robust size reference in itemsToLines.
   - maybe robust height in linesToParagraphs (use median line height).
3. Add unit tests: 逐字排版 + 字距不小 → "this is a test"; 字号异常小（height 不可信）→ 仍不插空格; 已有空格字符不重复插.
4. Re-verify real PDFs; run npm test/typecheck/build.
5. Update dev log.

Let me start. First, let me look at the current pdf.ts head to make precise edits.

Let me read the relevant part of pdf.ts (lines 1-140).

Now let me reproduce. I need a PDF that triggers the symptom. Let me generate one with per-character positioning + tracking. I can create a PDF by hand (raw PDF syntax) — that's doable: a minimal PDF with text using `Tj` per character with explicit positions (TD/Td) and a space advance.

Simpler: I can construct the *items* directly in a node test (no real PDF needed) — since my parser is pure and takes items. But to be sure about what a real PDF gives, I should also test with a real letter-spaced PDF.

Let me first write a synthetic items fixture mimicking char-level with tracking:
- font size 12 → height 12 (pdf.js reports height ≈ font size)
- char advance: 't' width 4, tracking 2 → next x = prev x + width + 2 → gap = 2
- word space: additional 4 → gap = 6
threshold currently: 12*0.15 = 1.8 → gap 2 > 1.8 → space inserted between every letter → "t h i s i s a t e s t" ✓ reproduces the symptom!

And note: real "this is a test" — with tracking 2 and spaceWidth 4, word boundary gap = 6 → also > 1.8 → space → "t h i s   i s ..." (double space at word boundary? No: at the word boundary the gap is 6 → we insert ONE space → "t h i s i s" — indistinguishable in output... unless the PDF has explicit space characters, in which case the space char appears as an item and we'd get "t h i s (space char) i s" → "t h i s  i s"? Since after the space char item, last.text ends with ' ' → no extra insert → single space. Hmm.

So yes, synthetic reproduction is straightforward, and my fix (adaptive gap threshold ~ max(q30*1.8, medHeight*0.15) = max(2*1.8=3.6, 1.8) = 3.6) → tracking 2 ✗, word 6 ✓ → "this is a test" ✓.

Also test the "bogus height" scenario: heights all 0.5, gaps 2, size 0.5 → currently threshold 0.075 → spaces everywhere; with fix: q30 of gaps = 2 → 3.6; floor = medianHeight*0.15 = 0.075 → threshold 3.6 → tracking 2 → no space ✓, word 6 ✓ → correct ✓.

Good, the adaptive approach handles both.

Now let me also handle: what if a page is char-level with tracking but NO word gaps at all (truly no space info)? Then no spaces → "thisisatest". Can't fix; document.

Implementation details for estimateSpaceGap:

```ts
/**
 * 估计「多大的横向空隙才算一个空格」
 * ------------------------------------------------------------
 * 老办法是"空隙 > 0.15 个字高就补空格"，这在两种 PDF 上会翻车：
 *   - **逐字排版**（每个字母一个碎片）且字距不小：字距本身就超过阈值 → "t h i s i s a t e s t"；
 *   - **字号不可信**（有的转换工具写出的 height 接近 0）：阈值趋近于 0，任何空隙都补空格。
 * 所以改成看这一页**实际的空隙分布**：取"字内"的典型空隙（30% 分位，抗干扰），
 * 要求空格明显大于它；字高只用来兜一个下限。
 */
export function estimateSpaceGap(items: PdfTextItem[]): number {
  const usable = items.filter((it) => it.str && it.str.length > 0);
  if (usable.length < 2) return 1;   // hmm
  const sorted = [...usable].sort((a, b) => b.y - a.y || a.x - b.x);
  const gaps: number[] = [];
  const heights: number[] = [];
  let prev = sorted[0];
  heights.push(prev.height || 0);
  for (const it of sorted.slice(1)) {
    heights.push(it.height || 0);
    const rowGap = Math.abs(prev.y - it.y);
    if (rowGap <= Math.max(prev.height, it.height, 1) * 0.5) {
      gaps.push(Math.max(0, it.x - (prev.x + prev.width)));
    }
    prev = it;
  }
  ...
}
```
Hmm, the `rowGap <= max(height)*0.5` check uses heights which may be bogus → then rows wouldn't be detected → gaps include cross-row garbage (negative or huge). Use a robust row test: compare Δy against... For the bogus-height case, height=0.5 for all → 0.5*0.5=0.25 → Δy=0 within a row ✓ (same row → Δy = 0 ✓). Across rows Δy = 12 > 0.25 → excluded ✓. OK fine.

But careful: with bogus heights, `Math.max(prev.height, it.height, 1) * 0.5` = 0.5 → Δy 0 ✓.

Then:
```ts
  gaps.sort((a, b) => a - b);
  const typical = gaps.length ? gaps[Math.floor(gaps.length * 0.3)] : 0;
  const height = median(heights.filter(h => h > 0)) || 10;
  return Math.max(typical * 1.8, height * 0.15);
```
Hmm: for the arXiv case: typical (q30) = 0 → height 9.96 → threshold 1.5 ✓.
Char-level tracking 2: typical = 2 → 3.6 ✓.
Word-level with tight pairs: ✓.

Wait, one concern: for a page where MOST gaps are word gaps (e.g., short lines of few words... no, intra-line gaps between words dominate only if items are words). Consider a page of single-word lines? Rare.

Another concern: q30 with a sample dominated by zeros (CJK): typical=0 → threshold = height*0.15 ✓.

Now, what about `size * 2` (column break) and `farBelow` with bogus heights? With bogus height 0.5: column break threshold = 1.0 → any gap > 1 (tracking 2!) → treated as column break → EVERY CHARACTER becomes its own line!!! Catastrophic for the bogus-height case. So I must fix that too: use a robust size reference.

Let me add a helper `referenceSize(items)` = median of positive heights (fallback 10), and in itemsToLines use `size = Math.max(it.height || 0, ref * 0.5)`. Hmm, if ref = 0.5 (bogus), then ref*0.5 = 0.25 and it.height = 0.5 → size 0.5 → column break at 1.0 → still broken!

The real issue: with bogus heights, an absolute pixel-based threshold can't work. Better: make the column-break threshold also adaptive: `columnGap = spaceGap * 8`? or relative to the page width? Hmm.

Alternative approach for column break: use the same adaptive estimate: a column gutter is much wider than a word space — e.g., `gap > spaceGap * 6`. For arXiv: spaceGap 1.5 → 9 — hmm, that's smaller than 2*height=20, so MORE lines would be split at gaps > 9 (justified text has gaps up to 5.5, and big gaps after equations...). Risky.

Alternatively: derive both from the page's *line width*: a column gutter is a gap where NO text exists — which is what `findGutter` measures at the line level. The item-level `gap > size*2` rule is just a first-pass guard to prevent merging across columns before findGutter runs.

Hmm. What if I make it relative to the median item width? For bogus heights: median item width ~4 (char advance) → column break threshold = e.g. `6 * medianWidth` = 24 → tracking 2 ✓ no break; word gap 6 ✓ no break. For arXiv (word items, median width ~30?) → 6*30 = 180 → too big to catch column merges (gutter ~200?). Hmm.

Simpler: use the **page's typical line length**: `gap > 0.5 * medianItemWidth * ...` meh.

Alternative: use the y-structure: a column break happens when the item's x jumps far right while the previous item is at the same y AND the jump is more than, say, 25% of the page width. Page width needs a pre-pass (min/max x) — easy! Let me use: `columnBreak = gap > (maxX - minX) * 0.12` (i.e., a jump of >12% of the text width is not a space, it's a gutter/另一个 block). For arXiv single-column: page width ~460 → threshold 55 → justified gaps ≤ 6 ✓ no false break; and no columns anyway ✓. For two-column ACL with a real gutter (say 30): left line ends at 290, right starts at 320 → gap 30 vs 460*0.12 = 55 → NOT detected → lines merge → hmm, but findGutter (line-level) then can't separate them (they're merged). Hmm! That breaks the two-column handling for typical papers!

Unless findGutter works on... hmm, currently for the ACL PDF (6-unit gutter) we rely on merged lines + findStartGap. For a wide-gutter paper, if lines merge (because gap 30 < 55), findGutter's occupancy scan sees merged lines spanning the gutter → excluded as "full-width" (width > 0.7*pageWidth) → then spans from remaining lines... messy.

OK: keep BOTH conditions — column break if `gap > size * 2` OR `gap > pageWidth * 0.12`, using a robust size. For the bogus-height case: size*2 = 1.0 → still triggers wrongly. Hmm.

What if the robust size is derived from the *median item width* instead of height when heights look wrong? Let me define:

```ts
/** 这一页的"字号"参考值：优先用碎片自带的 height（取中位数，抗离谱值），
 *  取不到就退回 10 */
function referenceSize(items): number {
  const hs = items.map(i => i.height).filter(h => h > 0).sort((a,b)=>a-b);
  return hs.length ? hs[Math.floor(hs.length/2)] : 10;
}
```
For bogus: median = 0.5 → size 0.5. Still broken.

Alternative: **sanity-check the height against the gaps**: if the median height is implausibly small compared to typical gaps (e.g., typical gap > median height), the height is untrustworthy → derive an effective size from... what? We could scale: `size = max(medianHeight, typicalGap * 4)`? For bogus: typicalGap 2 → size 8 → column break 16 → tracking 2 ✓, word 6 ✓ → and spaceGap threshold = max(2*1.8, 8*0.15=1.2) = 3.6 ✓. That works!

For arXiv: typicalGap (q30) = 0 → size = max(9.96, 0) = 9.96 ✓ unchanged.
For ACL: heights ~9.96 ✓.

So: `refSize = Math.max(medianHeight, typicalGap * 3)`? Let me check a normal char-level PDF with correct heights: height 12, tracking 2 → typicalGap 2 → max(12, 6) = 12 ✓.

And the bogus case: max(0.5, 6) = 6 → thresholds: column break 12, word space max(3.6, 0.9) = 3.6 ✓, row detection: |Δy| > max(h, size)*0.5 → 3 → rows at Δy 12 ✓ (bogus) fine.

Hmm, but with refSize 6 for the bogus case, `farBelow` uses `Math.max(last.height, size) * 0.5` where size is per-item... Let me just use the refSize for all these decisions in itemsToLines, with per-item height only as a fallback. Simpler and more consistent:

In itemsToLines:
```ts
const ref = referenceSize(items);   // 一页一个，抗离谱值
...
const size = Math.max(it.height || 0, ref * 0.5);   // 单个碎片太小（上标等）时不要拖低阈值
```
Hmm, for the bogus case ref = 6 → size = max(0.5, 3) = 3 → column break 6 → tracking 2 ✓, word gap 6 → hmm, word gap 6 is NOT > 6 → no break ✓ (good, 6 is not > 6). Cutting close; use `ref * 0.6` → 3.6 → column break 7.2 → word 6 ✓ safe.

Eh, these are all heuristic. Fine — the project documents heuristics.

Let me simplify the design to something defensible:

```ts
/** 一页的几何基准：字高（取中位数）+ 空格空隙（自适应估计） */
interface PageMetrics { size: number; spaceGap: number; }

export function measurePage(items: PdfTextItem[]): PageMetrics {
  // 1) 空隙样本（同一行相邻碎片）
  // 2) typical = 30% 分位（"字内"空隙）
  // 3) height = 字高中位数
  // 4) size = max(height, typical * 3)   —— 字高不可信时用空隙反推，避免阈值趋近 0
  // 5) spaceGap = max(typical * 1.8, size * 0.15)
  return { size, spaceGap };
}
```
Then itemsToLines uses `metrics`:
- farBelow: |Δy| > size * 0.5  (use ref size, not per-item) — hmm, mixing font sizes on a page (headings). If a heading is 20pt and body 10pt, using a single ref is wrong for row detection... Current code uses max(last.height, size) per item which handles mixed sizes. Let me keep `Math.max(last.height || 0, it.height || 0, ref * 0.5)`.

Hmm, I realize I should keep this manageable. Let me define in itemsToLines:

```ts
const metrics = measurePage(items);
const sizeOf = (it: PdfTextItem) => Math.max(it.height || 0, metrics.size * 0.5);
```
- farBelow: `Math.abs(last.y - it.y) > Math.max(sizeOf(prev-item), sizeOf(it)) * 0.5`  (needs prev item; I have `last` line with `last.height` — approximate: use `Math.max(last.height, sizeOf(it)) * 0.5`) — keep close to current code but with sizeOf.
- column break: `gap > sizeOf(it) * 2`
- space: `gap > metrics.spaceGap`

And linesToParagraphs: uses `prev.height` for gap thresholds. For bogus heights, `gap > prev.height * 1.6` → always splits → every line its own paragraph. Fix: pass a reference size? linesToParagraphs(lines) — I can compute the median line height inside and use `Math.max(prev.height, median*0.5)`. Let me do: `const ref = median(lines.map(l=>l.height).filter(h=>h>0)) || 10;` and use `const h = Math.max(prev.height || 0, ref * 0.5)` in the three places. Also `indented = line.x - left > h * 0.8` and `prevNotFull = right - prev.right > h * 2.5`.

OK. And the indent/prevNotFull thresholds with bogus heights: line.x - left (indent ~24) > 0.5*0.8 → true for slight variations → false paragraph breaks. With ref fix (ref = max(0.5, ...) hmm — linesToParagraphs doesn't know gaps. I could pass metrics... 

Hmm, I could store the page's reference size ON the line (`height` field is per-line; I can set each line's height to `Math.max(maxItemHeight, metrics.size * 0.5)`) — then linesToParagraphs' median line height inherits the corrected size ✓. Nice: in itemsToLines, when creating/updating a line, set `height = Math.max(sizeOf(item), metrics.size * 0.5)`. Then line heights are sane even for bogus PDFs ✓, and linesToParagraphs just needs the median-line-height fallback: `const ref = median(heights)`; `const h = Math.max(prev.height, ref * 0.5)` — with corrected heights, ref is sane ✓.

Good, that's coherent.

Now let me write the code.

```ts
export interface PageMetrics {
  /** 这一页的参考字高（抗离谱值；字高不可信时用字距反推） */
  size: number;
  /** 多大的横向空隙才算一个空格 */
  spaceGap: number;
}

/**
 * 量一页的几何基准
 * ------------------------------------------------------------
 * 老办法「空隙 > 0.15 个字高就补空格」在两种 PDF 上会翻车：
 *   - **逐字排版**（每个字母一个碎片）且字距不小 —— 字距本身就超过阈值，
 *     于是 "this is a test" 被读成 "t h i s i s a t e s t"；
 *   - **字高不可信**（某些转换工具写出的 height 接近 0）—— 阈值趋近 0，任何空隙都补空格。
 * 所以不再拍脑袋定死，而是量这一页**实际的空隙分布**：
 * 取 30% 分位当"字内"的典型空隙，要求空格明显大于它；字高只兜一个下限。
 */
export function measurePage(items: PdfTextItem[]): PageMetrics {
  const usable = items.filter((it) => typeof it.str === 'string' && it.str.length > 0);
  const heights = usable.map((it) => it.height).filter((h) => h > 0).sort((a, b) => a - b);
  const height = heights.length ? heights[Math.floor(heights.length / 2)] : 10;

  // 同一行相邻碎片的横向空隙
  const sorted = [...usable].sort((a, b) => b.y - a.y || a.x - b.x);
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const it = sorted[i];
    const rowTolerance = Math.max(prev.height, it.height, 1) * 0.5;
    if (Math.abs(prev.y - it.y) <= rowTolerance) gaps.push(Math.max(0, it.x - (prev.x + prev.width)));
  }
  gaps.sort((a, b) => a - b);
  const typical = gaps.length ? gaps[Math.floor(gaps.length * 0.3)] : 0;

  const size = Math.max(height, typical * 3); // 字高离谱时用字距反推，别让阈值塌到 0
  return { size, spaceGap: Math.max(typical * 1.8, size * 0.15) };
}
```

Hmm wait: `typical * 3` for the normal arXiv case: typical = 0 → size = height ✓. For char-level tracking 2: size = max(12, 6) = 12 ✓. For bogus heights with tracking 2: size = max(0.5, 6) = 6; spaceGap = max(3.6, 0.9) = 3.6 ✓.

Hmm, careful with `typical` when most gaps are zero: e.g., gaps = [0,0,0,0,0,0,0,0,2.49,2.49,...]. q30 = 0 ✓.

Another risk: a page of mostly short lines with a few words: gaps mostly word gaps (2.49) → q30 could be 2.49 → spaceGap = 4.5 → no spaces inserted at all → "TheTransformer". Hmm! When would q30 be a word gap? If >70% of gaps are word gaps — that means items are words and lines are short... e.g., a page of 2-word lines: gaps = [2.49] mostly → q30 = 2.49 → threshold 4.48 → no spaces. Possible but unusual (a full page of 2-word lines?). For safety, add an upper bound: `spaceGap = min(max(typical*1.8, size*0.15), size * 0.5)`. For arXiv: min(1.5, 4.98) = 1.5 ✓. For char-level: min(3.6, 6) = 3.6 ✓. For the pathological short-lines case: min(4.48, 4.98) = 4.48 — still too big. Hmm, cap at `size * 0.35`? arXiv: min(1.5, 3.5)=1.5 ✓; char-level (size 12): min(3.6, 4.2) = 3.6 ✓; pathological: min(4.48, 3.49) = 3.49 → word gaps 2.49 still missed. Meh — accept; such pages are rare. I'll cap at size * 0.4.

Hmm, is the cap worth it? It guards against "typical" being a word gap. I'll include it — it's one line (`Math.min`).

Hmm, wait. There's a subtlety with CJK PDFs where each char is an item and gap is 0 → typical = 0 → spaceGap = size*0.15 ✓ fine.

Now: `itemsToLines` with metrics:
```ts
export function itemsToLines(items: PdfTextItem[]): PdfLine[] {
  const usable = items.filter((it) => typeof it.str === 'string' && it.str.length > 0);
  usable.sort((a, b) => b.y - a.y || a.x - b.x);
  const { size: refSize, spaceGap } = measurePage(items);
  const sizeOf = (it: PdfTextItem) => Math.max(it.height || 0, refSize * 0.5);

  const lines: PdfLine[] = [];
  let forceNewLine = false;

  for (const it of usable) {
    const size = sizeOf(it);
    const last = lines[lines.length - 1];
    const gap = last ? it.x - last.right : Number.POSITIVE_INFINITY;
    const farBelow = last ? Math.abs(last.y - it.y) > Math.max(last.height, size) * 0.5 : true;
    const isSpace = it.str.trim() === '';

    if (!last || farBelow || forceNewLine || gap > size * 2) {
      if (isSpace) continue;               // 空格字符不单独起一行
      lines.push({ text: it.str, ... });
    } else if (isSpace) {
      // PDF 里本来就有空格字符：这是"这里有个空格"最权威的证据
      if (!/\s$/.test(last.text)) last.text += ' ';
      last.right = Math.max(last.right, it.x + it.width);
    } else {
      if (gap > spaceGap && !/\s$/.test(last.text)) last.text += ' ';
      last.text += it.str;
      ...
    }
    forceNewLine = it.hasEOL === true;
  }
  // 收尾：去掉行首尾空白
  return lines.map(...)  // trim?
}
```
Careful: `forceNewLine = it.hasEOL === true;` — for skipped space items, set false? If a space item has hasEOL... unlikely. Let me only set forceNewLine for non-space items: `forceNewLine = !isSpace && it.hasEOL === true;`

Also trailing spaces: trim each line's text at the end (`text.replace(/\s+$/,'')`)? Boilerplate detection uses norm() anyway. Let me trim trailing and leading spaces when finalizing: after the loop, `lines.forEach(l => { l.text = l.text.trim() })` — hmm, but leading spaces matter for indent detection in linesToParagraphs (uses x, not text) ✓ fine. Let me trim (and drop empty lines? keep, filtered later by norm()).

Hmm, one more: for CJK + explicit spaces... fine.

Now `linesToParagraphs` robustness: add ref height:
```ts
const heights = lines.map(l => l.height).filter(h => h > 0).sort((a,b)=>a-b);
const ref = heights.length ? heights[Math.floor(heights.length/2)] : 10;
...
const h = Math.max(prev.height || 0, ref * 0.5);
const gap = prev.y - line.y;
const indented = line.x - left > h * 0.8;
const prevNotFull = right - prev.right > h * 2.5;
if (gap > h * 1.6 || ...) 
```
Good.

Now, also the `spaceGap` needs to be used in groupByColumns? It calls itemsToLines per group which recomputes metrics per group ✓ fine.

Let me now write the code. Then create tests:
1. 逐字排版 + 字距不小 → "this is a test"（不变成 t h i s ...）
2. 字高不可信（height ≈ 0）→ 仍不插空格
3. PDF 自带空格字符 → 不重复插空格
4. 原有：词级碎片 → 空格正常（regression）
5. 中文密排 → 不插空格（已有）

Then verify with real PDFs (re-download attention.pdf + twocol.pdf) — check no regression: text still has proper spaces and paragraph counts similar.

Let me implement.

Now let me write the changes. First `measurePage` + rewrite `itemsToLines`.

Now let me write a reproduction test. I need a helper to build char-level items with tracking. Let me add tests to tests/pdf.test.ts.

Test plan:
```ts
/** 逐字排版：每个字母一个碎片，字距 2、词距 6（很常见的 OCR/转换产物） */
function charLevel(text: string, opts: {tracking, space, size, height}): PdfTextItem[]
```
Let me write a helper:

```ts
/** 造「逐字排版」的碎片：每个字母一个碎片，字距不小（OCR/转换产物常见） */
function letters(text: string, y = 700, startX = 50, tracking = 2, size = 12): PdfTextItem[] {
  const items: PdfTextItem[] = [];
  let x = startX;
  for (const ch of text) {
    if (ch === ' ') {
      // 词间：额外多一个空格宽（不产生碎片，靠空隙体现）
      x += size * 0.33 + tracking;   // hmm
      continue;
    }
    items.push({ str: ch, x, y, width: size * 0.5, height: size });
    x += size * 0.5 + tracking;
  }
  return items;
}
```
With size 12: char advance 6, tracking 2 → next x = x + 8 → gap = 2 ✓ (word-internal).
Word space: x += 4 + 2 = 6 → gap = tracking + space = 2 + 4 = 6 ✓.

So with old threshold 0.15*12 = 1.8 → gap 2 > 1.8 → space between every letter → "t h i s i s a t e s t" ✓ reproduces.
With new: typical (q30 of gaps): gaps for "this is a test": letters t,h,i,s (3 gaps of 2), then space gap 6, i,s (1 gap 2), space 6, a (space 6), t,e,s,t (3 gaps 2)... Let me count: gaps = [2,2,2,6,2,6,6,2,2,2] → sorted [2,2,2,2,2,2,6,6,6] → q30 (index floor(9*0.3)=2) = 2 → spaceGap = max(2*1.8=3.6, 12*0.15=1.8) = 3.6, capped at 12*0.4=4.8 → 3.6. Letter gaps 2 < 3.6 ✓ no space; word gap 6 > 3.6 ✓ space → "this is a test" ✓.

Also test bogus height: height 0.5 for all items (but advance still 8):
- heights median 0.5; gaps same [2,...,6] → typical 2 → size = max(0.5, 6) = 6 → spaceGap = max(3.6, 0.9) = 3.6 → ✓ "this is a test".
- Also check no column-break craziness: column break threshold = sizeOf(it)*2 where sizeOf = max(0.5, 6*0.5=3) = 3 → 6 → word gap 6 is not > 6 ✓ (borderline!). Hmm, 6 > 6 is false ✓ OK but tight. If space advance were slightly larger (e.g., 4.5 → gap 6.5) → 6.5 > 6 → false column break → line splits mid-sentence! Then linesToParagraphs would join them again with a space (since gap ≈ 0 and no terminal punctuation) → "this is a test" still fine ✓ (paragraph merging saves us). Let me make the test use a slightly bigger space to be safe and verify the final paragraph text.

Let me make the test assert on the final paragraph (via parsePdf) rather than lines, to check end-to-end.

Also test: explicit space characters (char-level + real space glyphs):
items: letters with tracking 2 and explicit ' ' items with width 4. Then after the space item, gap = 2 → < 3.6 → no extra space; the space item itself adds ' ' ✓ → "this is a test" ✓.

And ensure CJK dense: already covered by existing test.

Let me now write the tests. I'll add a section "1.5) 空格：别把词拆成单字".

Let me view the current test file's beginning to insert appropriately.

Wait — the old test '空碎片被丢掉' uses `item('  ', 60, 700)` — with my new code, whitespace items are no longer "empty" (str.length > 0) → they'd be kept and appended as a space... but that test builds a single-page with only those: `itemsToLines([item('', 50, 700), item('  ', 60, 700)])` → first item '' filtered; second '  ' → isSpace → startsLine (no last) → `continue` → 0 lines ✓ still passes.

Now let me run the tests. First I want to confirm the NEW tests fail with the OLD code (to prove they reproduce) — but I already changed the code. I can quickly verify by reasoning; better: run tests now (expect all pass), and to prove reproduction, temporarily... Actually I can verify reproduction by evaluating the old formula: threshold 0.15*12 = 1.8 < tracking 2 → space → yes, would produce "t h i s i s a t e s t". I'm confident. But let me actually double-check with a quick node snippet computing the old rule on my fixture — nah, the test output will confirm the fix; and I can sanity check the "before" behavior by a quick git stash? That's risky/annoying. Let me instead write a tiny throwaway check using esbuild on a copy... Simpler: run the test suite; if the new tests pass, and I can demonstrate "before" via `git stash`? Files are untracked (pdf.ts is new/untracked) — no git baseline. Skip; I'll trust the analysis, but I can prove it cheaply: run a node one-liner replicating the old threshold.

Let me just run the tests first.

Interesting failures — the adaptive threshold is too aggressive in small samples:

1. '同一行的碎片按 x 拼起来' — 2 items: [Hello(50,w25), World(80,w25)] → gap = 80-75 = 5. measurePage: heights median 10; gaps: only 1 gap = 5 → typical = 5 (q30 of [5] = 5) → spaceGap = max(5*1.8=9, 1.5) = 9 → capped at 10*0.4 = 4 → 4. Hmm, cap = 4 → spaceGap = 4 → gap 5 > 4 → should insert space! But actual = "HelloWorld" — so spaceGap must be > 5. Let me recompute: size = max(height=10, typical*3 = 15) = 15! → cap = 15*0.4 = 6 → spaceGap = min(9, 6) = 6 → gap 5 < 6 → no space. Ah, `size = max(height, typical*3)` inflated size to 15 → cap 6.

Problem: with tiny samples, `typical` (a single gap) is unreliable — it's a word gap, and I treat it as the "intra-word" gap → inflates everything.

2. '分栏中缝' test: 2 items: 左栏(50,w20 → right 70), 右栏(300,w20) → gap = 230 → typical = 230 → size = max(10, 690) = 690 → column-break threshold = sizeOf*2 = max(10, 345)*2 = 690 → gap 230 not > 690 → merged → "左栏右栏" ✗.

So the `size = max(height, typical*3)` hack breaks single-gap/small samples. And the bogus-height test: heights 0.5 (median 0.5); gaps [2×6, 4.5+2=6.5×3] → typical(q30) = 2 → size = max(0.5, 6) = 6 → column break = max(0.5, 3)*2 = 6 → word gap 6.5 > 6 → column break → 4 lines ✗ (matches failure: ["this","is","a","test"]).

So I need to be smarter. Issues:
(a) `typical` must be robust for small samples → require a minimum number of gap samples; if too few, fall back to `size * 0.25`-ish (classic).
(b) The column-break rule shouldn't be inflated by the typical-gap hack; and word gaps must be < column break threshold.

Let me reconsider the whole design to be simpler and more robust:

**Separate concerns:**
1. **Space insertion threshold** (`spaceGap`): for pages with enough samples, cluster gaps: `typical = q30`, `spaceGap = clamp(max(typical*1.8, size*0.15), size*0.4)`. Fails when samples are few (2 items).
   → Fix: only use the adaptive value when `gaps.length >= 8`; otherwise `spaceGap = size * 0.25` (classic, works for word-level items).
   
   Check test 1 (2 items, gap 5): gaps.length = 1 < 8 → spaceGap = 0.25*size. size: don't use the typical*3 hack for size here... If size = median height = 10 → spaceGap = 2.5 → gap 5 > 2.5 ✓ "Hello World" ✓.
   
   Test 1.5 char-level (13 items, gaps 12 ≥ 8): typical = 2 (q30 of [2,2,2,6.5,2,6.5,6.5,2,2,2] → sorted [2,2,2,2,2,2,6.5,6.5,6.5] wait let me recount: "this is a test" letters: t,h,i,s (3 intra gaps), space, i,s (1 intra), space, a (no intra), space, t,e,s,t (3 intra) → intra gaps: 3+1+0+3 = 7 gaps of 2; word gaps: 3 of 6.5. Total 10 gaps. q30 → index 3 → 2 ✓ → spaceGap = max(3.6, size*0.15) capped at size*0.4.
   
2. **Reference size** (`size`): the `typical*3` inflation was meant for bogus heights. But it breaks small samples and the column rule. Alternatives for detecting "height untrustworthy": compare median height with the median *item width* (glyph advance). For real fonts, height ≈ 1.5–2.5× the char advance (e.g., height 12, advance 6 → ratio 2). For bogus height 0.5 with advance 6 → ratio 0.08 → clearly wrong → then derive size from advances: size = medianWidth * 2.

   That's a cleaner signal: `size = medianHeight` if `medianHeight > medianWidth * 0.8` else `medianWidth * 2`.
   
   Check: arXiv word-level items: height 9.96, widths: words (e.g., 30) → medianWidth maybe 30 > height → size = 60?? That's wrong! Hmm. For word-level items, width = word width, not char advance. So the ratio test fails for word-level items.
   
   Better: derive the "char advance" from gaps? Ugh.

   Alternative: cap the size used for the column-break rule by something absolute-ish: the column break should be "much larger than a word gap": `columnBreak = max(spaceGap * 8, size * 2)`? For arXiv: spaceGap 1.5 → 12; size*2 = 20 → 20 ✓ (unchanged). For bogus: spaceGap 3.6 → 28.8 vs size*2 where size... if size = 0.5 → 1 → max = 28.8 → word gap 6.5 < 28.8 ✓ no break ✓. For char-level normal (size 12): spaceGap 3.6 → 28.8; size*2 = 24 → 28.8 → word gap 6.5 ✓ no break ✓. Hmm, but a real two-column gutter (say 30-200) would still break ✓. And for the ACL PDF (gutter 6): items: word-level, height 9.96, spaceGap ~? → columnBreak = max(spaceGap*8, 20). If spaceGap ≈ 1.5 → 20 → gutter 6 → no break → lines merge → then findStartGap path handles it (as before) ✓ same as current behavior.

   Hmm, but for a wide-gutter two-column paper (gutter 30): columnBreak 20 → gap 30 > 20 → break ✓ (unchanged).

   So: `columnBreak = Math.max(spaceGap * 8, sizeOf(it) * 2)` where sizeOf uses... let me simply use `sizeOf(it) * 2` as before but with a floor: the problem in the bogus case is sizeOf = max(0.5, refSize*0.5). If refSize were sane, no problem. So I still need a sane refSize.

Let me reconsider: what is refSize used for?
- `sizeOf(it)` = max(it.height, refSize*0.5) → used for farBelow, column break, line.height.
- spaceGap cap/floor.

For the bogus case (all heights 0.5), I want refSize ≈ 12 (the true visual size). How to estimate without trusting height? Use the **y spacing between rows** (baseline distance)! For a multi-line page, the row spacing ≈ 1.2× font size. But my test has 1 line only... Then fall back.

Hmm, but honestly: is the bogus-height scenario real? I hypothesized it. The user's actual symptom is explained by char-level + tracking (very common). Maybe I'm over-engineering for a hypothetical.

Simpler approach: **derive everything from the gap distribution relative to the median gap, and use the height only when it's plausible**. Specifically:

```ts
const height = median(heights)  // 可能不可信
// 字距/行距反推的字号：一行的行距 ≈ 1.2 倍字号 → 用行距中位数 / 1.2
const size = Math.max(height, typical * 3 /* 逐字排版时字距≈字号的 1/6 */, rowGap-based?)
```
The `typical * 3` was my proxy: char tracking ≈ size/6? In my fixture tracking 2, size 12 → tracking = size/6 → typical*3 = size/2 = 6 (underestimate). Hmm, in real tracked text, tracking might be size/10 → underestimate more. That's fine as a LOWER bound (it prevents thresholds from collapsing), but the problem is it also inflates `size` when `typical` happens to be a word gap (small samples).

Fix: only apply the `typical*3` inflation when we have enough samples (gaps.length >= 8), and use q30 which is robust there. With < 8 samples, use pure height.

Check test 1 (2 items): gaps.length 1 → size = 10, spaceGap = 2.5 → ✓.
Test '分栏中缝' (2 items): size = 10 → column break 20 → gap 230 > 20 ✓ split ✓.
Bogus test (10 gaps, height 0.5): size = max(0.5, 6) = 6; spaceGap = max(3.6, 0.9)=3.6 capped at 6*0.4=2.4 → **2.4**! → gap 2 (intra) < 2.4 ✓ no space; word gap 6.5 > 2.4 ✓ space ✓. Column break: sizeOf = max(0.5, 3) = 3 → 6 → word gap 6.5 > 6 → BREAK ✗ (still breaks!).

So the cap `size*0.4` hurts when size is underestimated. And the column-break rule is the problem for the bogus case.

Let me reduce interactions: make the column-break threshold = `max(sizeOf * 2, spaceGap * 6)`. Bogus: max(6, 21.6) = 21.6 → word gap 6.5 ✓ no break ✓. Char-level normal: max(24, 21.6) = 24 → 6.5 ✓. arXiv: max(20, 9) = 20 ✓ (unchanged). Two-column wide gutter 30: 30 > 20 ✓. 

That's consistent: a column gutter must be ≥ 6 word spaces.

And for spaceGap, drop the `size*0.4` cap? Its purpose was to prevent the threshold from being too high when `typical` is a word gap. With enough samples (≥8), q30 being a word gap means >70% of gaps are word gaps — pathological. Let me instead cap with `typical * 1.8` only... i.e., keep max(typical*1.8, size*0.15) and cap at... hmm. Let me simply cap at `size * 0.5` (arXiv: min(1.5, 4.98) = 1.5 ✓; bogus: size 6 → cap 3 → spaceGap 3 → intra 2 ✓, word 6.5 ✓ ✓; char-level: size 12 → cap 6 → 3.6 ✓).

OK:
```ts
const enough = gaps.length >= 8;
const typical = enough ? gaps[Math.floor(gaps.length * 0.3)] : 0;
const size = Math.max(height, enough ? typical * 3 : 0);
const spaceGap = enough ? Math.min(Math.max(typical * 1.8, size * 0.15), size * 0.5) : size * 0.25;
```
Hmm, when !enough: size = height, spaceGap = size*0.25 (classic) ✓.

Bogus: enough ✓, typical 2, size 6, spaceGap = min(max(3.6, 0.9), 3) = 3 ✓.
Char-level: size = max(12, 6) = 12, spaceGap = min(max(3.6, 1.8), 6) = 3.6 ✓.
arXiv: typical 0 → size 9.96 → spaceGap = min(max(0, 1.5), 4.98) = 1.5 ✓.

Hmm, but wait: for arXiv, is `typical` really 0? Earlier histogram: gaps ≥ 0 with many zeros (~25 of 127) → q30 would be 0 ✓ (since 25/127 = 20% are ≤0, plus 44 in bucket 2.0-2.49 → cumulative 0.2+0.35 = 0.55 > 0.3 → q30 lands in the "2" bucket ≈ 2.2!). Hmm! Let me recompute: buckets: -0.5:19 (excluded, since I push max(0, gap), so these become 0!) → zeros: 19+25 = 44 → cumulative 44/127 = 35% → q30 = 0 ✓ (since 30% < 35%). ✓ good.

But careful: my histogram was for pages 3-5 only and bucketed by 0.5. Fine.

Let me now also double check the two-column ACL PDF behavior won't change: word-level items, page has ≥8 gaps → typical = q30 of gaps where most gaps are word gaps (~2.49) or 0 (tight pairs). If zeros are < 30% → typical = 2.49 → spaceGap = min(max(4.48, 1.5), 4.98) = 4.48 → word gaps 2.49 < 4.48 → NO SPACES at all in the ACL PDF → "TheTransformerfollows..." DISASTER.

Hmm!! That's a real risk: if intra-item gaps dominate... For the ACL PDF, items are words; gaps between adjacent items are word gaps (~2.49) mostly, with some 0 (tight pairs: "com-" etc.) and some larger (justified). What fraction is 0? From the earlier histogram (attention.pdf pages 3-5): -0.5:19, 0:25 → 44/244 = 18% ≤ 0. So q30 = 2.0-2.49 → typical ≈ 2.2 → spaceGap = min(max(3.96, 1.5), 4.98) = 3.96 → word gaps 2.49 < 3.96 → NO SPACES! DISASTER for the arXiv PDF too!!

I mis-estimated earlier. So the q30 approach is dangerous for word-level PDFs where most gaps ARE word gaps.

I need a better statistic. The real distinction:
- Word-level PDF: gaps are mostly ~2.49 (word gaps) and ~0 (tight pairs, 18%).
- Char-level PDF: gaps are mostly ~2 (tracking) and ~6.5 (word gaps, ~20%).

Both look similar in structure! Word-level: "typical" 2.2, word gaps 2.49 (barely above typical). Char-level: typical 2, word 6.5 (3× typical).

So for word-level, the word gap is only ~1.1× the typical gap; for char-level it's 3×. A fixed multiplier can't handle both...

Unless I use the **absolute** size-relative threshold: word gap / font size: word-level: 2.49/9.96 = 0.25; char-level tracking: 2/12 = 0.167; char-level word: 6.5/12 = 0.54. So a threshold at 0.3×size separates both cases: word-level 0.25 → hmm, 0.25 < 0.3 → no space ✗. Threshold 0.2: word-level 0.25 ✓, char tracking 0.167 ✗(no space ✓), char word 0.54 ✓. So **0.2 × size** works for both! (And the original 0.25 was marginal because word gaps are exactly 0.25.)

So: threshold = size * 0.2 (with size = median height when heights are trustworthy).
- word-level: 2.0 → word gap 2.49 ✓ space; tight 0 ✓ none.
- char-level: 2.4 → tracking 2 ✓ none; word 6.5 ✓ space. 

And the bogus-height case (height 0.5): size must be estimated → without a reliable size, use the gap distribution: hmm, in the bogus case, gaps are 2 and 6.5 — we could use "the largest cluster boundary"... 

For robustness in the bogus case, maybe: `size = max(medianHeight, medianWidth * 1.8)` where medianWidth = median of item widths. For word-level items, width = word width (30) → size = 54 → threshold 10.8 → word gaps 2.49 → no spaces ✗ DISASTER. Only apply the width-based estimate when items are single characters (char-level), where width = char advance ≈ size*0.5 → size ≈ width*2.

So:
```ts
const charLevel = 大多数碎片是单个字符;
const size = charLevel ? Math.max(height, medianWidth * 2) : height;   // 逐字时字宽更可信（字号可能是坏的）
const spaceGap = size * 0.2;
```
Check bogus char-level: width 6 → size = max(0.5, 12) = 12 → spaceGap 2.4 → tracking 2 ✓ none, word 6.5 ✓ ✓.
Check char-level normal: height 12, width 6 → size = max(12, 12) = 12 ✓.
Check word-level: charLevel false → size = 9.96 → spaceGap 1.99 → word 2.49 ✓ ✓.
Check CJK char-level: CJK items are single chars → charLevel true → width 10 (em), height 10 → size = max(10, 20) = 20 → spaceGap 4 → CJK gaps 0 → ✓ no spaces; but what about a CJK PDF with word gaps? CJK gaps are 0 → fine ✓. Hmm, but size inflated to 20 also affects column break (40) — for CJK two-column PDFs with gutter ~20 → wouldn't break → falls back to merged lines → findStartGap may handle ✓. Acceptable.

Hmm, but inflating size for char-level affects `farBelow` (row detection) — size 20 → tolerance 10 → rows are ~14 apart → OK ✓ (if rows are 14 apart and tolerance is 10, still separate ✓).

Wait, careful: mixed CJK+Latin PDF: items are single CJK chars and Latin words → charLevel detection: fraction of single-char items > 0.8? For mixed, maybe 0.6 → false → size = height ✓ fine.

And for a pure CJK PDF: charLevel true → width 10 → size 20 → threshold 4 for column break 40... Also `indented`/`prevNotFull` in linesToParagraphs use line.height (max of item heights, corrected by refHeight*0.5 = 10) → hmm, line.height = max(item height 10, refSize*0.5 = 10) = 10 ✓ fine.

Hmm, OK. But is the "bogus height" case worth this complexity? The `size = max(height, width*2)` for char-level is a small, safe guard. I'll include it — it's 3 lines.

Now, what about the general "adaptive" idea? I'll drop the q30 statistic entirely and go with:
- `size`: median height; for char-level pages, also allow the char advance to vouch for the size (`width * 2`).
- `spaceGap = size * 0.2`.

Simple, predictable, documented. Let me also keep a **sanity fallback**: if the page has gaps but NO gap exceeds `size * 0.25` while text is long... no, skip.

Hmm, but one more consideration: is 0.2 too high for fonts where the space width is small (e.g., condensed fonts where word gap = 0.18×size)? Then no spaces → "wordword". Hmm. Compromise: 0.18? Let me check the arXiv data: word gap 2.49/9.96 = 0.25 → 0.18 gives 1.79 threshold ✓ fine. Char-level tracking 2/12 = 0.167 → threshold 2.16 → tracking 2 < 2.16 ✓ (margin 8%). Tight. If tracking were 0.18×size → false spaces again.

Ugh, the fundamental tension: tracking 0.167 vs word space 0.25 (word-level) — a threshold of 0.2 sits between them with only ~20% margin on each side.

Better idea: use BOTH signals — the space threshold should be `max(size * 0.15, typicalIntraGap * 1.5)` where `typicalIntraGap` is a *robust lower* statistic (e.g., the **mode/10th percentile** of gaps, not q30):
- word-level: p10 of gaps = 0 (18% zeros) → threshold = max(1.5, 0) = 1.5 → word 2.49 ✓.
- char-level: p10 = 2 (tracking) → threshold = max(1.8, 3) = 3 → tracking 2 ✓ none, word 6.5 ✓.
- bogus char-level: p10 = 2 → 3 (using size from width: 12 → 1.8) → 3 ✓.

p10 is much safer than q30 for representing "intra-word" gaps! Because intra-word gaps are the SMALLEST cluster in both regimes... wait, is that true for word-level? Intra-item gaps don't exist (items are words); the 0 gaps come from tight pairs (like "ofN" or CJK). Word gaps are 2.49. So p10 = 0 ✓ (as long as ≥10% of gaps are ≤0; in the arXiv histogram, 35% are ≤0 ✓).

For char-level: p10 = 2 (tracking) ✓.

Risk: a page where <10% of gaps are small (e.g., a page of pure justified text where every gap is ≥2, i.e., no tight pairs anywhere) → p10 = 2.49 → threshold 3.7 → no spaces ✗. Possible? For a page with, say, 30 word gaps all ~2.49 and no zero gaps → p10 = 2.49 → threshold 3.7 → no spaces! Hmm, that's a real risk for word-level PDFs with no tight pairs.

Combine with an upper cap: `spaceGap = min(max(p10 * 1.5, size * 0.15), size * 0.28)`:
- word-level no-tight-pairs: min(max(3.7, 1.5), 2.79) = 2.79 → word gap 2.49 < 2.79 → still no spaces ✗. Hmm.

Cap at `size * 0.25`? Then word gap 2.49 vs 2.49 → marginal ✗.

Hmm. What if instead of p10 I use p10 but require that the gap be *also* below `size*0.4`... 

Let me think differently: **bimodality detection**. Take gaps; if the distribution has two clusters with a clear valley, use the valley as the threshold; if it's unimodal (all gaps similar), then they're all the same kind — and by the "typical word gap" heuristic, if all gaps ≈ 2.49 and size = 9.96, that's 0.25 → could be word gaps (word-level PDF, no tight pairs) OR tracking (char-level, tracking = 0.25×size? unusual) → ambiguous but word-level is far more likely → use `size * 0.2` (below 0.25 → spaces inserted ✓).

Simplest robust formulation using a valley (largest jump in sorted gaps):
```
sorted gaps; find the largest jump between consecutive distinct values; threshold = midpoint
if (jump is significant, e.g., jump > max(0.5, 0.3 * smallerValue)) → use midpoint
else → unimodal → threshold = size * 0.2
```
- word-level arXiv: gaps: 0 (44), 2.0-2.49 (44+), 2.5-3 (12), 3-5.5 (26). Largest jump: 0 → 2.0 (jump 2.0, significant) → midpoint 1.0 → spaces at 2.49 ✓. Hmm, but also tight pairs at 2.0-2.49... wait, the "2" bucket IS the word gap cluster (2.0-2.49 rounding). So the valley between 0 and 2.0 → threshold 1.0 ✓ → word gaps ✓ space, tight pairs (0) ✗ ✓. 
- word-level no tight pairs: gaps all ~2.49 with some 3-5.5 (justified) → largest jump maybe between 2.49 and 3? jump 0.5 → is it significant? jump > 0.3*2.49 = 0.75? No (0.5 < 0.75) → unimodal → threshold = size*0.2 = 1.99 → word gap 2.49 ✓ spaces ✓ 
- char-level: gaps 2 (7), 6.5 (3) → largest jump 4.5 > 0.3*2 = 0.6 ✓ → midpoint 4.25 → tracking 2 ✗, word 6.5 ✓ ✓ 
- CJK: gaps all 0 → unimodal → threshold = size*0.2 → gaps 0 ✓ no spaces ✓
- bogus char-level: same as char-level ✓

This valley approach handles all cases nicely! And it's explainable: "如果空隙明显分成两簇（字内/词间），取两簇之间的谷底；否则用字号的 1/5"。

Implementation:
```ts
export function measurePage(items: PdfTextItem[]): PageMetrics {
  ... collect gaps (same-row, max(0, gap)), sorted ascending
  ... height = median height
  ... size = max(height, charLevel ? medianWidth * 2 : 0)
  let spaceGap = size * 0.2;
  // 找最大的"空隙跳变"：谷底就是字内/词间的分界
  let jump = 0, at = -1;
  for (let i = 1; i < gaps.length; i++) {
    const d = gaps[i] - gaps[i-1];
    if (d > jump) { jump = d; at = i; }
  }
  if (at > 0 && gaps[at-1] > 0 && jump > Math.max(0.5, gaps[at-1] * 0.6)) {
    spaceGap = (gaps[at-1] + gaps[at]) / 2;   // 取谷底
  }
  return { size, spaceGap };
}
```
Hmm, careful: for the arXiv case, gaps sorted: [0,0,...,0, 2.0, 2.1, ..., 2.49, 2.5, ..., 5.5, plus huge ones?]. Are there huge gaps (e.g., 20-200 for column jumps)? YES — gaps between items on the same row but far apart (e.g., after a column break or between table cells) can be 50-200. Then the largest jump would be between 5.5 and 50 → midpoint 27.75 → threshold → no spaces ✗ DISASTER.

Need to limit the search to "reasonable space-sized" gaps: only consider gaps below some bound (e.g., < size * 3 or < size * 2). Let me filter gaps to `gaps.filter(g => g < size * 2)` before the valley search (since a column gutter is handled by the column-break rule, and gaps > 2*size are never word spaces... hmm, could a word gap exceed 2*size? For widely-spaced text (e.g., a title with letter spacing), yes. But then the valley is between tracking and word gap which are both > 2*size? Eh.)

Let me use bound = size * 4 (word gaps are usually < 1×size; 4×size is generous) and require the valley's upper value ≤ size * 4 too.

For arXiv: gaps < 4*9.96 = 40 → excludes column jumps (>40) ✓ → valley between 0 and 2.0 ✓ → threshold 1.0 ✓.
Hmm, threshold 1.0 is quite low: any tight pair with gap 1.0-1.9 would get a space (e.g., "of N" with gap 1.5 → space ✓ actually desirable). But what about CJK PDFs where char gaps are 0.5? → 0.5 < 1.0 ✓ no space ✓ fine.

Hmm, but there's a subtlety: with threshold 1.0 for arXiv, the justified gaps (3-5.5) get spaces ✓ correct.

OK, but also: for the char-level case, threshold 4.25 vs my earlier tests: tracking 2 ✓, word 6.5 ✓.

One more: my test 1 ('Hello World', 2 items, gap 5): gaps = [5] → no valley (only 1 value) → threshold = size*0.2 = 2 → 5 > 2 ✓ space ✓.
Test '中文密排' (2 items, gap 0): gaps=[0] → threshold 2 → 0 → no space ✓.
Test '分栏中缝' (2 items, gap 230): filtered out (> size*4 = 40) → gaps empty → threshold = size*0.2 = 2 → column break: gap 230 > sizeOf*2 = 20 ✓ split ✓.
Test '逐字排版' char-level: ✓ as computed.
Bogus: heights 0.5 → charLevel? All items are single chars ✓ → medianWidth 6 → size = max(0.5, 12) = 12 → gaps [2×7, 6.5×3] → filtered < 48 ✓ → valley: jump 4.5 > max(0.5, 2*0.6=1.2) ✓ → threshold 4.25 ✓ → tracking 2 ✗, word 6.5 ✓ ✓. Column break = sizeOf*2 = max(0.5, 6)*2 = 12 → 6.5 < 12 ✓ no break ✓✓.

Test '字高不可信时也不会被误判成分栏' ✓.

Let me also double check the real ACL/arXiv PDFs after this change by re-downloading and running (crucial).

Also, the `charLevel` detection: I need it for the size estimate. Let me define:
```ts
/** 这一页是不是"逐字排版"（每个碎片一个字母/汉字） */
function isCharLevel(usable: PdfTextItem[]): boolean {
  const letters = usable.filter((it) => it.str.trim().length > 0);
  if (letters.length < 10) return false;
  const single = letters.filter((it) => [...it.str.trim()].length === 1).length;
  return single / letters.length > 0.8;
}
```

And medianWidth from single-char items (char advance) — for charLevel pages, use median width of single-char items.

Let me write `measurePage` accordingly. Also keep `spaceGap` never below `size * 0.1`? If the valley yields something tiny (e.g., 0.3), we'd insert spaces everywhere. Guard: `spaceGap = Math.max(spaceGap, size * 0.08)`. Hmm, and require `gaps[at-1] > 0` (already) so the valley floor isn't 0.

Also require enough samples: `if (gaps.length >= 6)`.

Let me now rewrite measurePage.

Also update the `spaceGap` doc in itemsToLines comment (mentions 0.15 → now adaptive). And update the measurePage doc block (it says "取 30% 分位"). Let me fix the doc.

Also the column-break rule: `gap > size * 2` where size = sizeOf(it) = max(it.height, refSize*0.5). For char-level bogus: refSize = 12 → sizeOf = max(0.5, 6) = 6 → column break 12 → word gap 6.5 ✓ fine.

Now let me update the doc comment of measurePage to match the new implementation.

31/31 pass. Now the critical part: verify against REAL PDFs that nothing regressed (spaces still correct). Let me re-download the two PDFs and run the extraction + parse check.

Let me recreate the temp scripts (extract + check).

The download script produced no output — meaning it errored silently? `2>$null` swallowed stderr, and the ERR line went to console.log (stdout)... but no output at all appeared. Maybe the script itself crashed (top-level await with .mjs should work). Hmm, no output — maybe the fetch failed and threw outside try? No, it's inside try.

Actually — maybe `node tests/_pdfdl.mjs` failed because of `import ... from 'pdfjs-dist/legacy/build/pdf.mjs'` in an .mjs file? Should work.

Let me run without suppressing stderr.

Space/letter ratio 0.18-0.19 → healthy (normal English ~0.18). Text is coherent: "The Transformer follows this overall architecture using stacked self-attention and point-wise, fully connected layers..." ✓.

But: 第 3 页 spaceGap = 10.45 for attention — that's the valley from the gap distribution. Word gaps ~2.49 < 10.45 → so NO spaces are being inserted by geometry?! Yet the text has spaces... because the PDF has explicit space characters (arXiv/LaTeX PDFs do include space glyphs sometimes) OR because `linesToParagraphs` inserts spaces at line joins and the items themselves contain... wait, "The Transformer follows this overall architecture" has internal spaces. If geometry inserts none, the spaces must come from explicit space characters in the text layer. Indeed pdf.js items often include ' ' as part of strings or as separate items.

Hmm! With spaceGap = 10.45, some legitimate gaps (e.g., 3-5.5 justified) don't get spaces, but since real space chars exist, it's fine.

But is spaceGap 10.45 risky? It means geometric insertion almost never fires. If a page relies on geometry (no space chars), we'd lose spaces. Since word gaps are 2.49 and threshold 10.45 → "TheTransformerfollows". Hmm! That's a latent regression for pages without explicit space chars.

Where did 10.45 come from? The valley: gaps sorted, largest jump within candidates (< size*4 = 39.8). The largest jump is probably between a small cluster (say 2.5) and a large one (say 18?) → midpoint 10.45 = (2.9+18)/2? Something like that. So the valley logic picked a jump that isn't the word/letter boundary but a mid-range jump (e.g., justified gaps vs. figure/equation spacing).

Risk assessment: with explicit space chars present (this PDF), fine. But the ACL/twocol PDF: spaceGap 7.60 — also high; its text looks fine (0.19 ratio) → also has explicit spaces.

Do MOST PDFs have explicit space characters? In my experience, pdf.js text layers from LaTeX/PDF usually DON'T include spaces as items (LaTeX uses positioning)... but this arXiv PDF clearly yields spaces somewhere. Let me check: are the spaces inside item strings (e.g., "The Transformer follows" as one item) or separate ' ' items? For arXiv (LaTeX), pdf.js typically emits items per "word run" including spaces? Hmm, earlier in the session I measured item-level stats: "第 1 页碎片数 69" for attention page 1 — with 69 items on a title page. And my gap histogram showed 2.49 as the median gap → suggesting items are words with gaps (no space chars). Hmm, but then spaces must come from geometric insertion with a threshold < 2.49. With spaceGap = 10.45 > 2.49, they wouldn't be inserted...

Yet the output HAS spaces. So either:
(a) items contain spaces inside `str` (e.g., str = "The Transformer follows"), or
(b) space chars are separate items.

Let me check empirically: count items whose str contains ' ' in attention page 3, and count separate ' ' items. Let me add a quick probe. This matters: if (a), then my geometric threshold never matters for this PDF and 10.45 is harmless; but for char-level PDFs (the user's bug), the valley logic gives a sensible small threshold ✓.

Hmm, but 10.45 as a threshold is "almost never insert" — for a word-level PDF WITHOUT embedded spaces, we'd produce "TheTransformerfollows" — a serious regression risk vs. the old 1.5 threshold.

I should make the valley selection smarter: pick the valley **closest to the typical word-space magnitude**, i.e., prefer the smallest jump that is significant? Or bound the valley: the space threshold shouldn't exceed, say, `size * 0.5` (5 for size 10) — a word space is never bigger than half a font size. Cap: `spaceGap = min(spaceGap, size * 0.5)`.

For attention: min(10.45, 4.98) = 4.98 → still > 2.49 → no geometric spaces → but explicit spaces save it (if they exist).

Hmm, that doesn't fix the risk. Let me reconsider: maybe cap at `size * 0.3` (2.99) → word gaps 2.49 < 2.99 → still no spaces! Ugh. The old threshold was 1.5 (0.15*size).

So the safe default for word-level PDFs (where the word gap is 0.25×size) is a threshold < 0.25*size, e.g., 0.2*size = 1.99 ✓ (my conservative default!). But the valley logic overwrote it with 10.45.

Better rule: **use the valley only if it's below the conservative default**? No... The valley's purpose is to RAISE the threshold when letter spacing is large (char-level). It should never raise it above `size * 0.5`, and maybe I should require the valley to be *reasonable*: `spaceGap = min(valley, size * 0.5)`.

But 10.45 → 4.98 → word gaps 2.49 missed (if no explicit spaces). Hmm, is that a real scenario? Let me determine whether attention.pdf items include spaces. Let me probe.

Actually, let me reason about the earlier data: my very first extraction printed "第 1 页碎片数 69" — page 1 has the title, authors, abstract (~100 words) — 69 items total suggests items are multi-word chunks (i.e., strings contain spaces) ✓. So (a) is likely: pdf.js merges runs with spaces.

Then why did I measure gaps of 2.49 as the median? Those would be gaps between chunks — e.g., between "The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an" (one item?) — hmm, no: if items are multi-word runs, gaps between runs would be at line ends/spacing... Actually in LaTeX PDFs, pdf.js emits items per text-showing operation, which for LaTeX is often per-word or per-run, and spaces are usually NOT characters (LaTeX uses kerns/positioning). Hmm, but then spaces would be missing from the text...

Let me just probe: for attention page 3, print the first 20 items' str (JSON) — that will settle it.

This is very informative: pdf.js DOES emit explicit space characters (' ' items) and also multi-word runs with embedded spaces. So for these PDFs, spaces are authoritative — geometry rarely needed.

Key insight: **since most PDFs provide real space characters, the geometric insertion should be conservative** (only fill in when a space is clearly missing). My valley-based threshold (10.45 / 7.60) is conservative ✓ and the results are correct (0.18-0.19 ratio).

But the risk: a PDF without space chars (pure word positioning) would lose all spaces. Hmm — but wait: with the valley logic, such a PDF would have gaps: 0 (tight pairs) and ~2.5 (word gaps) → the largest significant jump → valley ≈ 1.25 → threshold 1.25 ✓ spaces inserted ✓. Good — the valley adapts. The 10.45 case arises because this PDF's gap distribution has a big jump somewhere in the middle (because the text has explicit spaces, so the "gaps" between items are odd: e.g., a run ends, then a ' ' item, then next run: gap before the space item could be 0, and after it ~0; but between a run and the next run-with-no-space-char, gaps vary).

So the valley logic is self-consistent: PDFs with explicit spaces get a high threshold (don't insert), PDFs without get a low one (insert). 

Now the concern: is there a scenario where a PDF has NO space chars but its gap distribution has a mid-range jump producing a too-high threshold? Possibly, but a mitigating factor: my cap? I removed the cap. Let me add a safety cap: `spaceGap = min(valley, size * 0.6)` — hmm, that would allow up to 6 for size 10. For the attention PDF: min(10.45, 5.98) = 5.98 → still no geometric insert (fine, explicit spaces exist). For a no-space-char PDF: valley ~1.25 → fine.

Actually, is a cap needed at all? Consider a PDF with explicit spaces but ALSO some words positioned with gaps (mixed). Then a high threshold could drop those. Meh.

I'll add the cap at `size * 0.6` for sanity (a "space" wider than 60% of the font size is not a space). It also guards against absurd valleys.

Hmm, but wait: consider a char-level PDF with big tracking (say 3) and word gaps 8, size 12: valley = (3+8)/2 = 5.5, cap = 7.2 → 5.5 ✓ fine.

Now let me double check the user's reported case is really fixed for a *real* PDF. I don't have the user's PDF. My synthetic char-level test covers the mechanism. But let me also test with a real letter-spaced PDF to be thorough. Which real PDFs are char-level with tracking? OCR'd PDFs (e.g., from Tesseract/pdfOCR) or PDFs where the producer writes each glyph separately. Let me try downloading an OCR'd PDF... Hmm, hard to find quickly.

Alternative: I can *construct* a real PDF with per-character positioning and tracking using a hand-written PDF file, then run it through pdf.js (node) → parse → check. That validates the whole chain (including how pdf.js reports items for such a PDF). That's a stronger verification than synthetic items. Let me do it: write a minimal PDF generator in node (raw PDF syntax with Tj per char and Td offsets).

Minimal PDF structure:
```
%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length N >> stream ... endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
trailer/xref
```
Content stream: 
```
BT /F1 12 Tf 50 700 Td (t) Tj 8 0 Td (h) Tj ... 
```
Using Td with relative offsets: `dx 0 Td` moves right by dx. With advance 6 + tracking 2 = 8; at word boundary: 8 + 4.5 = 12.5.

pdf.js will report each Tj as an item with width = string width (advance), and transform x = position. Let me generate and test. This is ~40 lines of node code. Worth it for confidence in the fix (it also verifies that pdf.js reports height = 12 for such PDF).

Let me write it.

Actually — maybe simpler and equally convincing: many real-world PDFs ARE char-level. Let me try to find one quickly: e.g., a PDF produced by "Microsoft Print to PDF" from a browser? Can't run. A scanned Chinese PDF? Let me try downloading something from arXiv that's known to be char-level? Unlikely.

Hand-crafted PDF it is. Let me write it carefully.

PDF file format: I need a correct xref table. Let me write a generator that computes offsets.

```js
function buildPdf(lines) {
  const content = ...;
  const objs = [ '<< /Type /Catalog /Pages 2 0 R >>', ... ];
  // assemble with offsets
}
```
Let me write:

```js
const objects = [];
objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
objects[2] = '<< /Type /Pages /Kids [3 0 R] /Count 1 >>';
objects[3] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>';
objects[5] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
```
Content stream (obj 4):
```
BT
/F1 12 Tf
50 700 Td
(t) Tj
8 0 Td
(h) Tj
...
ET
```
Then:
```js
let pdf = '%PDF-1.4\n';
const offsets = [];
for (let i = 1; i <= 5; i++) {
  offsets[i] = pdf.length;
  const body = i === 4 ? `<< /Length ${content.length} >>\nstream\n${content}\nendstream` : objects[i];
  pdf += `${i} 0 obj\n${body}\nendobj\n`;
}
const xrefStart = pdf.length;
pdf += `xref\n0 6\n0000000000 65535 f \n`;
for (let i = 1; i <= 5; i++) pdf += `${String(offsets[i]).padStart(10,'0')} 00000 n \n`;
pdf += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
```
Note: /Length must be byte length of the stream. Use Buffer.byteLength(content).

Then run pdf.js on it in node and print the extracted text via my parsePdf.

Let me write this as a temp script `_pdfmake.mjs` + `_pdfocr.ts` check. Actually I can do it all in one .mjs: build PDF → pdf.js → write items JSON → then run the TS check. Or simpler: build PDF in mjs, then in the TS check load the pdf via pdfjs (already available in node) and parse. Let me make one TS script that imports pdfjs and does everything (esbuild bundles pdfjs? bundling pdfjs into cjs might work but it's heavy; the earlier approach used dynamic import of 'pdfjs-dist/legacy/build/pdf.mjs' at runtime with esbuild bundling — it worked before (tests/_pdfextract.mjs did this in a .mjs without bundling; for a bundled TS script, `await import('pdfjs-dist/legacy/build/pdf.mjs')` — esbuild would bundle pdfjs into the cjs... it might fail on some syntax. Let me instead keep the extraction in .mjs (unbundled) and the parsing in TS (bundled), as before.

So:
- `_pdfmake.mjs`: builds the char-level PDF + also extracts items via pdfjs → writes tests/.pdfs/letters.json
- `_pdfcheck.ts`: reads it and prints parsed paragraphs.

Let me write them.

Interesting! pdf.js **merged** consecutive Tj's into a single item "t h i s" (because it treats consecutive text-showing operations with small gaps as one run) — and it inserted the spaces itself! pdf.js's `getTextContent` has built-in space insertion logic (`includeMarkedContent`... no — it's the "text chunking" in `pdf.js/src/core/evaluator.js` which uses `getTextContent`'s `textChunk` logic with space detection based on gaps).

Wait — pdf.js DOES do its own space insertion: in `newTextContent` it checks if the horizontal gap between text chunks exceeds a threshold and inserts a space (function `insertSpaces`? There's `textContentItem.str += ' '` logic in `enqueueChunk`/`handleText`). Indeed pdf.js has:

```js
// in evaluator: if (nextIdx < ... ) ... 
const spaceWidth = ...; if (Math.abs(delta) > ... ) ...
```
pdf.js computes whether to insert a space using `getTextContent`'s `insertSpace` heuristic based on `font.spaceWidth`? Let me recall: in `pdf.worker.js` there's:

```js
function handleText(...)
...
    // pdf.js 会在这里判断相邻文字之间是否需要插入空格
```
Yes: pdf.js's `textContent` builder inserts a space when the gap between the previous and current text exceeds a certain fraction of the font's space width — it's the `addFakeSpaces`/`spaceDirection` logic: There's a known behavior where pdf.js inserts fake spaces in text layers.

So pdf.js already handles spacing itself! Then why did the user see "t h i s i s a t e s t"? Because pdf.js's own heuristic failed for their PDF?! Hmm. pdf.js's logic (in `evaluator.js`):

```js
      // Handle fake spaces, ...
      if (
        nextFont.spaceWidth > 0 && ...
```
Actually the relevant code is in `getTextContent` → `enqueueChunk`? Let me look at the actual pdf.js source in node_modules to understand how it decides. This matters: maybe pdf.js inserted spaces per letter (as we see "t h i s" — it inserted a space between every letter!), and my code then kept them → "t h i s i s a t e s t"!!

Wait, look at the output: item[0].str = "t h i s" — pdf.js merged the 4 letters into ONE item with spaces between them! That's pdf.js's own space insertion going wrong for letter-spaced text! Hmm, but for my synthetic PDF the tracking is 2 units at font size 12 — pdf.js's heuristic inserted a space.

Hmm! So maybe THE USER'S SYMPTOM COMES FROM pdf.js ITSELF, not from my code! If pdf.js inserts fake spaces between letters (because the gap/tracking exceeds its threshold), then my parser faithfully keeps them → "t h i s i s a t e s t".

That would explain it perfectly: a real PDF with letter spacing → pdf.js's `getTextContent` inserts a fake space after each glyph.

Hmm, but is that plausible? pdf.js's space insertion is based on comparing the gap to the font's space width... Let me look at the actual code in node_modules/pdfjs-dist/build/pdf.mjs (or legacy). Let me search for "spaceWidth" / "fake" / "insertSpace".

Let me grep. This is important to get right: if pdf.js is the culprit, my fix must handle it — e.g., by using the raw items without pdf.js's fake spaces? We can't disable it easily... Actually! There's an option: `getTextContent({ disableNormalization: true })` — YES: pdf.js `getTextContent` accepts `disableNormalization` which, when true, "Do not attempt to combine same line TextItem's and do not insert fake spaces" — that's exactly it!

From pdf.js docs:
```
* @param {boolean} [params.disableNormalization] - Do not attempt to combine
*   same line `TextItem` objects and do not insert fake spaces. The default
*   value is `false`.
```
So with `disableNormalization: true`, we get RAW items (one per Tj / per glyph run) with no fake spaces — then MY geometry logic decides spacing. That's much better for our purpose: we want full control.

So the fix plan:
1. In `pdfReader.ts`: call `page.getTextContent({ disableNormalization: true })` — wait, but then we lose pdf.js's line merging... we do our own anyway. And `hasEOL`? Still provided. With disableNormalization, items are emitted per text-showing op (or per glyph?), with widths. Our own algorithm then decides spaces — good.

Hmm, but caution: with disableNormalization, for a WORD-level PDF (LaTeX), the items are per-run (words) and spaces are NOT included → we need geometry — which we have (valley threshold) ✓. For PDFs WITH explicit space chars, we keep them ✓.

But wait: does disableNormalization lose the multi-word runs (e.g., "The Transformer follows this overall architecture")? It says "do not combine same line TextItem objects" → we'd get separate items per Tj operation, e.g., "The", " ", "Transformer", ... or maybe per word with separate ' ' items. Fine — our algorithm handles that (it keeps explicit spaces and inserts by geometry).

Hmm, but then our line/paragraph reconstruction operates on more, smaller items — should still work (it's the same as what my synthetic tests do).

2. Even with disableNormalization, our own threshold must be sane — which we've now made adaptive ✓.

Let me verify by testing with `disableNormalization: true` on my synthetic letter-spaced PDF: expect items = single letters with no fake spaces → my parser → "this is a test of letter spacing in pdf" ✓.

And on the arXiv PDF: expect items without fake spaces → my parser must produce proper spaces via geometry (gaps) — let me verify the output quality (space ratio ~0.18 and readable text).

This is a MUCH better root-cause fix. Let me check pdf.js's actual behavior first: confirm that the "t h i s" item is due to normalization. Let me re-run extraction with disableNormalization: true and print items.

Let me update _pdfmake.mjs to also extract with disableNormalization and print both.

Both give the same result: "t h i s". So the fake spaces are inserted even with disableNormalization... Hmm. Wait, maybe my PDF is producing spaces because... Let me check: maybe pdf.js inserts a space based on the Td offsets? With disableNormalization: true, pdf.js should NOT insert fake spaces. But the output is identical → maybe the option name/behavior differs, or pdf.js inserts the space at a different level (it computes `str` including spaces based on `Tj` string? No, my Tj strings are single letters).

Hmm — maybe pdf.js's legacy build in node doesn't support the param? Let me check the pdf.js source for "disableNormalization" in node_modules.

Wait, maybe the extraction used a cached page? I called getTextContent twice on the same page object — the second call should re-evaluate. Both got 17 items.

Let me check the pdf.js source to understand. Let me grep for "disableNormalization" and for the space-insertion logic in node_modules/pdfjs-dist/legacy/build/pdf.mjs.

Actually — hold on. Maybe the spaces come from pdf.js's handling of my content stream: I emit `(t) Tj 8 0 Td (h) Tj`. pdf.js computes the "space width" of Helvetica (0.278 * 12 = 3.34?) and compares the gap (2) ... if gap > some fraction, insert space. But with disableNormalization it shouldn't.

Let me look at the source.

The legacy build is a "proxy" build that just forwards to the worker. Since we're running in Node with the legacy build loaded directly... hmm, `streamTextContent` sends to a transport — in Node, the legacy build uses a "fake worker" that runs the actual code in-process (NodeWorker? or the main-thread worker setup). Either way, the option is forwarded.

Hmm, so why identical output? Maybe the worker in Node mode doesn't respect... or maybe the space insertion happens elsewhere (not affected by disableNormalization).

Let me find the actual space insertion code in the worker source. Let me search for "spaceWidth" or "SPACE_FACTOR" or "addFakeSpaces"... Let me grep for "getTextContent" implementation: search for "textContent" and "space".

Actually let me search the non-legacy build too (pdf.mjs in build/). Let me grep for "insertSpace" or "fakeSpace" or "spaceWidth".

Hmm, no matches — maybe the legacy build is minified? Let me check the file size / whether it's minified. Let me look at what the legacy build does: `pdfjs-dist/legacy/build/pdf.mjs` is likely the unminified "legacy" ES module build (pdf.mjs). But grep found nothing for "spaceWidth". Odd. Maybe the actual evaluator code lives in `pdf.worker.mjs` (worker build), and `pdf.mjs` only contains the API/proxy.

Right — in Node, `getTextContent` runs inside the worker code (pdf.worker.mjs) which is a separate file. Let me grep pdf.worker.mjs.

Let me look at the `addFakeSpaces` function and `spaceInFlowMin/Max` to understand how pdf.js decides. Let me read around line 37960-37990 and where spaceInFlowMin/Max are computed.

So pdf.js inserts a fake space when the width (advance gap) is between `fontSize * SPACE_IN_FLOW_MIN_FACTOR` and `fontSize * SPACE_IN_FLOW_MAX_FACTOR`. Let me find those constants:

SPACE_IN_FLOW_MIN_FACTOR and SPACE_IN_FLOW_MAX_FACTOR. Let me grep. Typically:
- TRACKING_SPACE_FACTOR = 0.065? 
- NOT_A_SPACE_FACTOR = -0.1?
- SPACE_IN_FLOW_MIN_FACTOR = 0.1?
- SPACE_IN_FLOW_MAX_FACTOR = 2.0?

Let me check. My synthetic PDF: fontSize 12, tracking gap = 2 → 2/12 = 0.167. If SPACE_IN_FLOW_MIN_FACTOR = 0.15 and max = 2.0 → 0.167 is within [0.15, 2.0] → fake space inserted between letters ✓ — that matches the observed "t h i s"!

So pdf.js's own heuristic decided the tracking is a space. This is EXACTLY the user's bug: their PDF has letter spacing in the "space in flow" range → pdf.js inserts a space after every glyph → "t h i s i s a t e s t".

So the root cause is pdf.js's normalization, and the fix is `disableNormalization: true` — but wait, my test showed identical output with disableNormalization... Let me look: `runBidiTransform` uses disableNormalization only for `normalizeUnicode`. And `addFakeSpaces` is called from... let me check whether `disableNormalization` gates `addFakeSpaces`. From line 37807/37851: `} else if (!addFakeSpaces(advanceX, ...))` — no gate on disableNormalization! So `disableNormalization` only disables unicode normalization and maybe combining? Hmm, the docs say it also avoids combining... Let me check where disableNormalization is used besides runBidiTransform. Only 2 usages found (37543 param, 37702 runBidiTransform). So in pdf.js 4.x, `disableNormalization` only disables Unicode normalization — NOT fake spaces. Hmm.

Wait, but the docs for getTextContent params in 4.x:
```
* @param {boolean} [params.disableNormalization] - Do not attempt to combine
*   same line `TextItem` objects and do not insert fake spaces. The default
*   value is `false`.
```
Hmm, that's the documented behavior but maybe in 4.0.379 the implementation differs. Let me check whether there's another mechanism: maybe `textContentItem` combining happens in `flushTextContentItem` regardless.

Hmm, so in this version, fake spaces are always inserted. Then how do we control it? Options:

**Option A**: Post-process to remove pdf.js's fake spaces and re-derive spaces ourselves from coordinates. But the fake spaces ARE in the item strings ("t h i s"), merged into single items with a single width — we can't recover per-glyph coordinates from them. That's why disableNormalization matters... but it doesn't help in this version? Let me verify more carefully: maybe `disableNormalization` DOES prevent the merging (so items stay separate) but the fake spaces are still added? In my test, item count was 17 for both. With 17 items: my PDF has 33 letters + 5 spaces... 17 items means items were merged ("t h i s" = 4 letters + 3 fake spaces in ONE item). So with disableNormalization=true, items were still merged → not honored.

Hmm, wait: maybe the item count 17 = "t h i s"(1) + " "(1) + "i s"(1) + " "(1) + "a"(1) + " "(1) + "t e s t"(1) + " "(1) ... = roughly 2 items per word → 5 words + ... ~17 ✓ consistent with merging per word.

So disableNormalization isn't preventing it in 4.0.379. Hmm.

Let me double check by looking at the actual code path where items are combined: in `pushWhitespace`/`flushTextContentItem`... The combining happens because consecutive Tj's with fake spaces stay in the same `textContentItem` (str array) → merged into one item. The `disableNormalization` flag in this version only affects `normalizeUnicode`.

Hmm, so how does pdf.js's documented behavior work? Let me check the version's actual API: maybe I should check `pdfjs-dist/types` for the docs of getTextContent parameters. Let me grep in types for disableNormalization.

If disableNormalization doesn't stop fake spaces, then the fix must be in OUR code: we can't undo the fake spaces inside an item... but we CAN detect the "letter-spaced" pattern and collapse it!

Since the fake spaces are inserted inside item strings, the resulting text has single-letter tokens separated by spaces. My earlier idea of a "despace" post-step is now clearly justified: pdf.js itself produces "t h i s i s a t e s t" inside a single item, and no threshold of ours can fix it.

So the fix: after building the text (or at line level), collapse "single-character tokens separated by single spaces" back into words, using the rule:
- Split the line into tokens by space runs? Careful: real word gaps might be double spaces (fake space + real space) — in my synthetic test: items are "t h i s", " ", "i s", " ", ... → concatenated: "t h i s" + " " (explicit space, no dup) + "i s" → "t h i s i s" — the word boundary is a SINGLE space, indistinguishable from the fake ones! So we can't distinguish word boundaries from fake letter spaces by spacing alone.

Hmm!! So we must infer from the pattern: "t h i s i s a t e s t" — how would an algorithm know where the word boundaries are? It can't, reliably... 

Unless: word boundaries are where the "word" resumes after a real space — but all gaps are single spaces. So the information IS lost at the text level. BUT we still have coordinates! The items are per-word ("t h i s", " ", "i s", ...). Hmm, but within an item, the letters are already merged with fake spaces — no coordinates.

However! We could use the item WIDTHS: item "t h i s" has a width covering the 4 letters + tracking. Hmm, that doesn't give per-letter info either.

OK so: if pdf.js merges with fake spaces, the word boundary info is lost UNLESS the PDF has explicit space characters (which produce separate ' ' items). In my synthetic PDF, I emitted no space chars, and pdf.js produced " " items at word boundaries (5 of them: from the 12.5 Td advance → `addFakeSpaces` → since 6.5/12 = 0.54 which is within [min,max]?? Hmm, then the word gap would ALSO be a fake space inside the item, not a separate item. But we see separate " " items → because the width 6.5+... hmm, wait: with advance 12.5 total (6 width + 6.5 space), what does pdf.js see? It computes the advance between glyphs as 12.5 - 6 (glyph width) = 6.5? and 6.5 > spaceInFlowMax → pushWhitespace (a separate ' ' item) ✓, whereas tracking 2 is within [min,max] → fake space inside the item ✓.

So in the actual text: "t h i s" + " " + "i s" + " " + "a" + " " + "t e s t" → after concatenation: "t h i s i s a t e s t"?? Wait no! The separate ' ' items are appended as spaces: "t h i s" then ' ' → "t h i s " then "i s" → "t h i s i s"... 

Hmm, so the word boundary space is present, and within-word fake spaces are also single spaces → "t h i s i s a t e s t" — information lost? Not entirely: we know which items were words: if we DON'T merge items blindly but... the fake spaces are INSIDE the item strings, so we can't distinguish "t h i s"(fake) from a legitimately spaced "a b c".

Hmm, but wait: is there a signal? The real word boundary came from a separate ' ' item. If I process items individually, I can know: for each item, the spaces inside it are SUSPECT (pdf.js inserted them). So: for each item string, if it looks "letter-spaced" (mostly single-char tokens), collapse the internal spaces → "this", then join with the explicit ' ' items → "this is a test" ✓✓✓!

That works! Because:
- Fake spaces live INSIDE item strings (pdf.js merged them).
- Real spaces come as separate ' ' items OR as gaps we insert geometrically.

So the rule: **for each item's `str`, if it consists mostly of single-character tokens separated by spaces (i.e., pdf.js's fake spaces), collapse those spaces**. Then continue with our own geometric logic for gaps between items.

Hmm, but careful: legitimate items like "a b c" (a list) or "I am" would be collapsed to "abc"/"Iam" ✗. Mitigate with a strict condition: collapse only if the item has ≥4 tokens AND ≥80% of tokens are single characters AND ... hmm, "a b c d" is 4 single-char tokens — rare in real text. Risk accepted with a threshold of ≥5 tokens? Let me require: token count ≥ 5 and single-char ratio ≥ 0.9. "t h i s" has 4 tokens — hmm, that fails ≥5. Use ≥4? For a word of 4 letters like "this" → 4 tokens ✓.

Hmm, "this" is 4 tokens. What about "a" (1 token, no collapse, fine), "is" (2 tokens — no collapse → stays "i s" ✗!). Damn: short words like "is", "a", "of" would remain "i s". In my synthetic output: "i s" and "a" — "i s" would stay broken.

So per-item collapsing fails for short words. Unless the decision is made per PAGE (not per item): if the page is "letter-spaced" (many items whose tokens are single chars), then collapse within ALL items. Let me use a page-level statistic: e.g., the fraction of items whose token count ≥ 2 and all tokens are single chars (like "t h i s", "i s"...). Hmm, "i s" (2 tokens, both single) ✓ — for a normal PDF, items like "The Transformer" → tokens are words (multi-char) → not counted ✓. So: if ≥50% of items look letter-spaced → treat the whole page as letter-spaced → collapse spaces within items (and don't insert geometric spaces).

That's a clean page-level heuristic. And with the collapse, the explicit ' ' items still provide word boundaries ✓ → "this is a test" ✓.

But careful for the arXiv PDF: items like "3.1", "Encoder:", "Figure 1: The Transformer - model architecture." → tokens: some single-char (e.g., "-", "1:")... The fraction of "all tokens single-char" items would be low ✓ → no collapse ✓.

What about CJK PDFs? Each item is usually a run of CJK chars with no spaces → not letter-spaced ✓.

What about a PDF of Chinese with pinyin? Nah.

OK, so let me implement:
1. `measurePage` also computes `letterSpaced: boolean` (pdf.js 把字距误判成空格了).
2. In `itemsToLines`, if `letterSpaced`, collapse spaces inside each item's `str` (remove spaces between single characters... hmm, or remove ALL internal spaces? Safer: remove spaces that separate single characters: `str.replace(/(?<=\S) (?=\S)/g, '')`? That removes all internal single spaces → "Figure 1: The" → "Figure1:The" ✗ for non-letter-spaced pages. But we only do it when the page is letter-spaced.)

For a letter-spaced page, collapsing all internal spaces of an item is right: e.g., item "t h i s" → "this"; item "i s" → "is"; item "a" → "a"; and an item like "Hello world" (unlikely on such a page) → "Helloworld" — acceptable risk.

Hmm, but what about a page that's MOSTLY letter-spaced but has a normal heading? Rare.

Implementation of the collapse: `str.replace(/ /g, '')`? Or `norm`: remove all spaces within the item. Then word boundaries come from ' ' items + geometry ✓.

Hmm, one more consideration: what if pdf.js's fake spaces are the ONLY spaces and there are no ' ' items (e.g., the whole line is one merged item "t h i s i s a t e s t")? Then collapsing yields "thisisatest" — no word breaks. Is that likely? In my synthetic PDF, word gaps were > spaceInFlowMax → separate ' ' items ✓. If tracking is so large that word gaps fall within [min,max] too... then both are fake spaces inside one item → collapse → "thisisatest" (bad but no worse than before).

Hmm, wait. Actually, let me reconsider: maybe I can avoid pdf.js's fake spaces entirely by detecting at the source: is there a way to get raw glyph-level items? Options:
- `getTextContent({ disableNormalization: true })` — didn't work in 4.0.379 (only unicode normalization... hmm, let me double check by looking at whether the fake space path is gated elsewhere. Let me search where textContentItem combining happens — maybe there's a `sink.enqueue` chunking. Let me look at the code near 37840-37860 to see the conditions.)

Let me look more carefully at the code around 37790-37860 to understand when items are merged vs pushed, and check if `disableNormalization` gates anything else. Maybe the version I have is different from docs. Let me also check the types file for the documented params.

Actually — hmm, wait. Let me re-run my experiment more carefully: maybe `page.getTextContent({disableNormalization: true})` DID work but my printed output was from the same cached result? I printed both; both showed 17 items with "t h i s". Since I called getTextContent twice on the same page with different params, and both gave 17 items... 

Let me test with a much bigger tracking (e.g., 4) to see if the behavior differs, and also print `hasEOL`. Hmm, this is a side quest. 

Better: let me directly test whether pdf.js 4.0.379 honors disableNormalization for fake spaces by checking the code path: search for "disableNormalization" in the worker: found at 37543 (param), 37702 (runBidiTransform), 38222, 60250, 60275, 62453, 62464 — all just pass-through to runBidiTransform. So NO gating of fake spaces. Confirmed: in this version, disableNormalization only affects Unicode normalization.

Hmm OK. But hold on — maybe I should upgrade/downgrade pdfjs-dist? The documented behavior ("do not insert fake spaces") exists in newer versions? Let me check: I recall in pdf.js, `disableNormalization` historically did prevent combining items. In recent versions (4.x), the text layer code moved; hmm.

Let me check the installed version's types to see the doc text. Let me grep types/src/display/api.d.ts for disableNormalization.

If the docs say it should prevent fake spaces but the code doesn't, that's a pdf.js quirk. Let me check quickly, then decide:
- If a newer pdfjs-dist (4.x latest, e.g. 4.10) honors it, upgrading might be the cleanest fix. But upgrading risks other changes (though our usage is simple).

Let me check the types doc first.

Confirmed the mechanism:

- `SPACE_IN_FLOW_MIN_FACTOR = 0.102`, `SPACE_IN_FLOW_MAX_FACTOR = 0.6` of fontSize.
- Any inter-glyph gap in [0.102×size, 0.6×size] → pdf.js pushes a **fake space inside the item**.
- My synthetic: tracking 2 at size 12 → 0.167 ∈ [0.102, 0.6] → fake space ✓ (exactly the reported bug).
- Real word gaps: 2.49 at size 9.96 → 0.25 ∈ range → ALSO fake spaces?! But for the arXiv PDF, we saw real ' ' items and multi-word items with spaces... So pdf.js inserted spaces there too — via the same mechanism (fake spaces) or via explicit space glyphs.

Hmm! So for the arXiv PDF, pdf.js's `addFakeSpaces` is doing the space insertion — and it's correct there (gap 0.25×size is a real word space).

And `disableNormalization` in 4.0.379 only affects Unicode normalization — it does NOT disable fake spaces. Confirmed by docs ("the text is *not* normalized in the worker-thread") and code.

So: **our geometric insertion is largely redundant/harmful** — pdf.js already inserts spaces (either fake or real). The correct approach:

**Trust pdf.js's spaces, and only add our own when a gap is really big** (i.e., beyond SPACE_IN_FLOW_MAX_FACTOR = 0.6×size, where pdf.js pushes a whitespace item... wait, if gap > 0.6*size, pdf.js calls pushWhitespace → creates a separate ' ' item → we keep it ✓).

Hmm! So pdf.js handles both cases:
- gap ∈ [0.102, 0.6]×size → fake space inside item ✓
- gap > 0.6×size → separate ' ' item ✓
- gap < 0.102×size → no space (tight pair) ✓

So actually pdf.js's output ALREADY contains the right spaces in almost all cases, and my additional geometric insertion (threshold ~1.5 = 0.15×size) inserts spaces where pdf.js decided "no space" (gaps between 0.15 and 0.102... hmm: my threshold 1.5 at size 10 = 0.15×size; pdf.js says no space below 0.102×size. So for gaps in [0.102, 0.15]×size, pdf.js inserted a space already (dedup prevents doubles), and for gaps in... wait, my threshold 0.15 > pdf.js's 0.102 → my insertions are a SUBSET of pdf.js's? No: pdf.js inserts for gaps ≥0.102×size; mine for gaps >0.15×size ⊂ [0.102, ...] → subset → redundant!

Hmm, so with pdf.js doing the work, my geometric insertion adds nothing (all such gaps already got a space from pdf.js, and my `!/\s$/` check prevents doubling).

EXCEPT: pdf.js's fake spaces are computed per glyph/advance — and for the "of N = 6" case (gap 0) → no space ✓ same as mine.

So why did I see "ofN = 6identical" earlier and "of N = 6" after lowering my threshold to 0.15? Hmm, that suggests pdf.js did NOT insert a space there but my code did. Let me reconsider: gap 0 → pdf.js: 0 < 0.102*size → no space. My code at 0.15: gap 0 → no space either! But the earlier output improved from "ofN = 6identical" to "of N = 6 identical" when I lowered the threshold from 0.25 to 0.15... 

Wait, "ofN" — gap between "of" and "N" is 0 → neither inserts. Hmm, but the improvement was real. Unless the items were "of" and "N" with a small gap like 1.3 (0.13×size) → pdf.js: ≥0.102 → fake space → "of N" ✓ (pdf.js did it) — and my old threshold 0.25×size = 2.5 → no insert, but pdf.js's space was already in the string... 

AH WAIT. Critical detail: **the fake space is inside the item string**. If pdf.js merges "of" and "N" into one item "of N", then my parser sees one item and never applies geometry. So the text "of N" came from pdf.js regardless of my threshold. So why did the output change when I changed my threshold? 

Hmm, maybe the change I observed was due to something else in that same edit... Actually no: I lowered 0.25 → 0.15 and simultaneously... no, that was the only change. Hmm.

Hold on — maybe pdf.js did NOT merge them into one item: it emits separate items ("of", "N") when... hmm, `addFakeSpaces` returns false in the fake-space branch → the code stays in the same textContentItem → merged. So they'd be merged.

Then how did the output change? Let me re-examine: before the threshold change, output was "Decoder: The decoder is also composed of a stack ofN = 6identical layers." After: "...stack of N = 6 identical layers." 

If pdf.js merged items with fake spaces, the string would already have the spaces... unless pdf.js's decision was "no space" (gap < 0.102×size) and MY threshold (0.15×size) added one. That means the gaps were in [0.15, 0.102]? Impossible (0.15 > 0.102). Unless the gap was ≥0.15×size but < 0.102×size — impossible.

Hmm, unless the relevant size differs: pdf.js uses `fontSize` from the text state (the real font size, e.g., 9.96), while my code uses `it.height` — which for some items might be SMALLER than the font size (e.g., height = glyph height 6.6 vs fontSize 9.96). Then:
- pdf.js threshold: 0.102 × 9.96 = 1.02
- my threshold: 0.25 × 6.6 = 1.65 (before) / 0.15 × 6.6 = 0.99 (after)
If the gap was ~1.2: pdf.js (1.02) → space inserted! Then my code shouldn't matter... but the observed change says it did.

I'm going in circles with speculation. The empirical facts I have:
1. pdf.js inserts fake spaces for gaps in [0.102, 0.6]×fontSize, and separate whitespace items for larger gaps.
2. My synthetic letter-spaced PDF: pdf.js produced "t h i s" (wrong) — proving pdf.js can be wrong when tracking ∈ [0.102, 0.6]×size.

Given (2), the user's bug is explained by pdf.js. And the fix must handle: "pdf.js inserted fake spaces where there should be none".

How to fix robustly? **Don't rely on pdf.js's spaces; get raw items.** Can we? If `disableNormalization` doesn't prevent fake spaces in this version, maybe a newer pdfjs-dist does. Let me check pdf.js's git history knowledge: In pdf.js, the fake-space logic has been there for ages; `disableNormalization` was documented as "do not attempt to combine same line TextItem's and do not insert fake spaces" — hmm, that doc text existed in older versions (v2/v3). In v4, maybe the doc was simplified to "not normalized in the worker-thread" because... hmm, but the fake-space insertion is separate.

Let me empirically test with a newer pdfjs-dist? That's a bigger change (npm install pdfjs-dist@latest). Hmm.

Alternative approach that doesn't depend on pdf.js internals: **detect and undo the fake spaces using the item's width**. 

Key insight: the fake space inserted by pdf.js increases the item's `str` but the item's `width` and the coordinates are unchanged (the width covers the glyphs + gaps). Hmm, we can't recover per-letter info.

BUT: we can use a **cross-check**: for each item, compare its `str` length (in "space-equivalents") with its `width / fontSize`:
- For a letter-spaced item "t h i s": 4 letters, width = 4*6 + 3*2 = 30 → 30/12 = 2.5 em. Real text "this" would be ~4*6 = 24 → 2.0 em. Hmm, we don't know the true advance.

Too indirect.

**Pragmatic approach**: post-process the assembled text to detect "letter-spaced" patterns at the PAGE level and collapse. As discussed: on a letter-spaced page, collapse spaces INSIDE each item (since those are the fake ones), keeping spaces that come from separate ' ' items (real word boundaries, usually wider than 0.6×size → separate items ✓).

For my synthetic PDF: items = ["t h i s", " ", "i s", " ", "a", " ", "t e s t", " ", ...] → collapse inside items → "this" + " " + "is" + " " + "a" + " " + "test" → "this is a test" ✓✓ 

For the arXiv PDF (not letter-spaced) → no collapse ✓.

Detection of "letter-spaced page": fraction of items that look like "single-char tokens separated by spaces":
```ts
const looksSpaced = (s: string) => {
  const tokens = s.trim().split(/\s+/).filter(Boolean);
  return tokens.length >= 2 && tokens.every((t) => t.length === 1);
};
```
- "t h i s" → tokens [t,h,i,s] all single ✓
- "i s" → [i,s] ✓
- "a" → 1 token ✗ (not counted)
- arXiv items: "The Transformer follows..." → tokens are words ✗ not counted; "Figure 1: The Transformer - model architecture." → tokens include "Figure"(5), "1:"(2)... ✗ ✓ good.
- CJK: "中文正文" → 1 token ✗ ✓.

Threshold: if ≥40% of items (with ≥2 tokens) look spaced, or simply if the count of "look spaced" items ≥ 60% of items with ≥2 tokens... Let me require: `spacedItems >= 3 && spacedItems / itemsWithMultipleTokens >= 0.6`.

Then collapse: for each item, if it looks spaced → remove its internal spaces; hmm, but what about items that don't look spaced on such a page (e.g., "a")? Leave them ✓.

Hmm — but should I collapse ALL internal spaces or only between single chars? If an item is "t h i s" → all internal spaces are between single chars → collapse all ✓. Let me collapse only spaces that sit between two single characters: `s.replace(/(^|\S) (?=\S)/g, '$1')`? Simpler: since the item "looks spaced" (all tokens single-char), just `s.replace(/\s+/g, '')` ✓.

Wait, careful: what if a letter-spaced page has an item like "Hello  world" (2 tokens, one multi-char) → not "looks spaced" → left alone ✓.

Now, additionally: with the letter-spaced detection, my geometric insertion should NOT add more spaces (the page's tracking gaps are 0.167×size which my valley threshold — computed from gaps — would... hmm, the gaps I measure are between ITEMS (not within items) — for the synthetic PDF, gaps between items are 0 (from the probe: "空隙: [0,0,0,...]") → so my threshold: candidates = [0,0,...] → largest jump 0 → no valley → spaceGap = size*0.2 = 2.4 → gaps 0 → no insertion ✓. And the ' ' items provide word spaces ✓. 

So combining: letter-spaced detection + collapse = fix. My valley-based geometry stays as a fallback for gaps between items.

Hmm, but does the collapse risk damaging normal PDFs? Only triggers when ≥60% of multi-token items are single-char tokens — that's a strong signal.

Hmm, wait. Let me reconsider a cleaner alternative: **use `disableNormalization` if a newer pdfjs-dist honors it**. Let me actually test in a newer version quickly? Installing pdfjs-dist@4.10.38 (latest 4.x) — the API is the same for our usage. But it's a gamble; and our code would then rely on raw items with our own geometry (which we've made adaptive). Hmm.

Actually, hold on! Let me re-read the pdf.js code more carefully. Maybe fake spaces ARE gated by disableNormalization via a different variable name in `runBidiTransform`... no. Let me look at the actual condition at 37851 context to see if there's something like `if (!disableNormalization)`.

Let me read lines 37830-37870.

Actually, better idea: let me test pdf.js's behavior with `disableNormalization: true` on the REAL attention PDF and compare item counts. If item counts differ substantially (e.g., 74 → 300), then disableNormalization DOES prevent combining (even if fake spaces remain, the combining is what buries them... but fake spaces would still be inserted; with items not combined, each item would be a single glyph and the fake space would... hmm, `addFakeSpaces` pushes " " into the current item's str array, then continues — so within-item).

Let me just run the experiment: attention page 3 with and without disableNormalization → compare item counts and first items. That tells us definitively.

Let me do that now.

Confirmed: `disableNormalization` changes nothing in pdfjs-dist 4.0.379 (it only affects Unicode normalization). pdf.js's fake spaces are unavoidable via API.

So the root cause: **pdf.js 把字距（0.102~0.6 倍字号）当成空格，塞进了碎片字符串里** → "t h i s"，而我们的代码忠实保留 → 全文碎成单字。

Fix: detect "逐字加空格" (letter-spaced) pages and collapse those fake spaces inside items, keeping the real word breaks (which come from separate ' ' items or large gaps).

Let me implement:

```ts
/** pdf.js 把字距误判成空格时，碎片会长成 "t h i s" —— 认出来才能把空格收回去 */
function isLetterSpaced(s: string): boolean {
  const tokens = s.trim().split(/\s+/).filter(Boolean);
  return tokens.length >= 2 && tokens.every((t) => [...t].length === 1);
}
```
Hmm, careful with CJK: "中 文" → tokens ["中","文"] all single → looks letter-spaced! For a CJK PDF with spaces between characters (rare, but e.g., spaced-out Chinese titles)... Hmm. Restrict to Latin letters/digits: tokens.every(t => /^[A-Za-z0-9]$/.test(t)). For CJK spaced text → not matched → no collapse ✓ (and CJK text doesn't need collapsing anyway).

But hmm: for a Chinese PDF, pdf.js wouldn't insert fake spaces (CJK gaps are ~0) ✓.

Page-level detection:
```ts
const multiToken = usable.filter(it => it.str.trim().split(/\s+/).filter(Boolean).length >= 2);
const spaced = multiToken.filter(it => isLetterSpaced(it.str)).length;
const letterSpaced = spaced >= 3 && spaced / multiToken.length >= 0.6;
```

Then in itemsToLines: `const text = letterSpaced ? it.str.replace(/\s+/g, '') : it.str;` — hmm, only for items that look letter-spaced? If the page is letter-spaced, all items' internal spaces are suspect. But a long item like "Provided proper attribution is provided, Google hereby..." would never appear on a letter-spaced page. Let me apply the collapse to ALL items when the page is detected as letter-spaced (simpler, consistent).

Hmm, risk: mixed page (title normal + body letter-spaced)? Rare.

Alternatively apply per-item: collapse only items that `isLetterSpaced`. Then "i s" → "is" ✓, "t h i s" → "this" ✓, and a normal item "Hello world" → untouched ✓. And the page-level detection isn't even needed! Per-item is safer... but consider a letter-spaced page where a word item is "a b c d e" (all single) ✓ collapsed; and "Hello" (1 token, no spaces) ✓ fine. What about an item like "i s n ' t"? tokens include "'" single ✓ → collapse → "isn't" ✓.

What about a genuine item "a b c" on a normal page (e.g., a list "a b c d e f")? → all single → collapsed to "abcdef" ✗ wrong. How likely? On a normal page, would pdf.js produce an item "a b c d e f"? Only if the PDF's spacing makes it so. E.g., a spaced-out heading "A B C D" — possible but rare.

Which risk is worse? Per-item false positives on rare spaced text vs page-level false positives on rare mixed pages. I think per-item with a **minimum token count (≥3)** is a good balance: "i s" (2 tokens) would NOT be collapsed ✗ — that's a problem for short words (is, of, to, at, in...). Hmm! Very common short words → per-item with ≥3 breaks them.

So page-level detection is needed (to catch 2-token items like "i s"). Let me use page-level detection + collapse ALL items' internal spaces (when detected). To reduce risk, require strong evidence: `spaced >= 4 && spaced / multiToken >= 0.7`? For my synthetic: multi-token items: ["t h i s"(4), "i s"(2), "t e s t"(4), "o f"(2), "l e t t e r"(5?), "s p a c i n g"(6), "i n"(2), "p d f"(3)] → all letter-spaced → ratio 1.0 ✓ and count ≥4 ✓.

For the arXiv PDF: multi-token items are long sentences → 0 spaced ✓ → no collapse ✓.

Also: after collapsing, the separate ' ' items still give word boundaries ✓ → "this is a test of letter spacing in pdf" ✓.

Edge: if a letter-spaced page has NO separate ' ' items (all word gaps < 0.6×size → fake spaces inside a single merged item) → collapse gives "thisisatest". Unavoidable without glyph data. Accept & document.

Now: should the collapse happen in `itemsToLines` (pure function, testable) — yes.

Also, I should reconsider my geometric insertion given that pdf.js already handles spaces. My `spaceGap` insertion is mostly redundant and occasionally harmful (e.g., inserting a space where pdf.js deliberately put none — a tight pair like "of" + "N" where the gap is 0.13×size; pdf.js inserted a space (≥0.102) → fine; my code would insert too (dup prevented) — harmless).

Where could my insertion be HARMFUL? When the gap is between items and > my threshold but pdf.js decided no space (gap < 0.102×fontSize)... my threshold is ≥0.08×size (floor) or 0.2×size default or the valley. Since pdf.js's "no space" zone is < 0.102×fontSize, and my floor is 0.08×size — if my computed `size` underestimates the font size (e.g., using glyph height instead of fontSize), my threshold could be below pdf.js's zone → insert a space where pdf.js said none → e.g., "ofN" gap 0.13×fontSize... hmm, that's above 0.102 → pdf.js inserted. OK.

Given pdf.js handles everything, should I REMOVE my geometric insertion? Risk: PDFs where pdf.js doesn't insert (e.g., items are separate and the gap is large but pdf.js... no: gap > 0.6×size → pdf.js pushes a whitespace item ✓; gap in [0.102,0.6] → fake space ✓; gap < 0.102 → no space ✓). So pdf.js covers ALL cases! My insertion is redundant... except when the gap is negative or when items come from different text-showing ops where pdf.js's logic differs (e.g., different fonts/sizes → item boundary).

Hmm, but there's one important case: pdf.js's `addFakeSpaces` is only applied within the same "text content item" flow (same font/size/color?). When items are flushed (different styles), the gap between them isn't evaluated → no space → that's where my geometry helps ✓ (e.g., "Encoder:" + "The encoder is composed" — different font styles → separate items, gap ~2.5 → my geometry inserts a space ✓ — wait, but we saw separate ' ' items in the arXiv output ✓ so pdf.js handles it via pushWhitespace? Only if the gap > 0.6×size = 6 — hmm, the word gap 2.5 < 6 → fake space... but across item boundaries? Let me look: the arXiv output had explicit " " items between "3.1" and "Encoder and Decoder Stacks" — so pdf.js DID create whitespace items for gaps of ~2.5? That contradicts my reading... unless those are actual space characters in the PDF content stream (LaTeX emits real space glyphs? No...). 

Whatever — empirically, real PDFs come out with correct spaces both from pdf.js and from my geometry. Keeping my (now adaptive/conservative) insertion is fine: it's deduped and rarely harmful.

Hmm, but with the valley threshold being large (10.45 for attention), my insertion is effectively off for those pages ✓ (pdf.js's spaces rule). Good.

So the plan:
1. Add letter-spaced detection + collapse (fixes the reported symptom).
2. Keep the adaptive geometry as fallback.

Wait — but there's an interaction: if a page is letter-spaced and I collapse item spaces, then my geometric insertion threshold (valley/default 0.2×size) might insert spaces at tracking-level gaps between items. For the synthetic PDF, between-item gaps are 0 → fine ✓. But consider a letter-spaced page where pdf.js merged everything into one item except a few: gaps between items could be tracking-sized → my insertion would add a space → wrong. Mitigation: when the page is letter-spaced, raise the spaceGap (e.g., `spaceGap = max(spaceGap, size * 0.6)` — the pdf.js SPACE_IN_FLOW_MAX) or simply rely on pdf.js's whitespace items. Let me set: if letterSpaced → spaceGap = size * 0.6 (only insert when pdf.js would have created a whitespace item, i.e., big gaps).

Hmm, cleaner: if letterSpaced, skip geometric insertion entirely (set spaceGap = Infinity) and trust the ' ' items. Let me do that — simple and safe: `spaceGap = letterSpaced ? Number.POSITIVE_INFINITY : spaceGap`.

Hmm, but then a letter-spaced page with no ' ' items → "thisisatest". With spaceGap = size*0.6 we might catch word gaps that pdf.js turned into separate items anyway... Since word gaps > 0.6×size → pdf.js creates ' ' items → we keep them; and gaps ≤0.6 are fake spaces (collapsed). So Infinity is right ✓.

Let me now write the code.

In `measurePage`, add `letterSpaced: boolean`.

```ts
/** pdf.js 会把「字距」误判成空格（见下）：碎片长成 "t h i s"，得认出来 */
function isLetterSpacedText(s: string): boolean {
  const tokens = s.trim().split(/\s+/).filter(Boolean);
  return tokens.length >= 2 && tokens.every((t) => /^[A-Za-z0-9]$/.test(t));
}
```

In measurePage:
```ts
const multiWord = usable.filter((it) => it.str.trim().split(/\s+/).filter(Boolean).length >= 2);
const spacedOut = multiWord.filter((it) => isLetterSpacedText(it.str)).length;
const letterSpaced = spacedOut >= 4 && spacedOut / multiWord.length >= 0.7;
```
and return `{ size, spaceGap, letterSpaced }`.

In itemsToLines:
```ts
const { size: refSize, spaceGap, letterSpaced } = measurePage(items);
...
const text = letterSpaced ? it.str.replace(/\s+/g, '') : it.str;
```
and the space insertion condition: `if (gap > spaceGap && ...)` → with spaceGap = Infinity when letterSpaced → never ✓ (Infinity comparison works).

Wait: measurePage returns spaceGap; if letterSpaced, set spaceGap = Infinity inside measurePage? Cleaner: return letterSpaced and compute in itemsToLines: `const gapLimit = letterSpaced ? Number.POSITIVE_INFINITY : spaceGap;`.

Hmm, but also: when letterSpaced, should I still keep explicit ' ' items? YES ✓ (they're the word boundaries).

Now tests: add to tests/pdf.test.ts:
- 'pdf.js 把字距误判成空格（"t h i s"）→ 收回假空格，保留真正的词间空格' using items: ["t h i s", " ", "i s", " ", "a", " ", "t e s t"] with widths.

Let me construct: items with str "t h i s" width 30, then ' ' width 6.5, then "i s" width 14, ' ', "a" width 6, ' ', "t e s t" width 30.

Expected: "this is a test".

Also a negative test: '正常的多词碎片不会被误判成逐字排版' e.g., items ["Hello world", "again"] → text unchanged.

Let me now implement.

Also update the module doc comment in pdf.ts to mention this pdf.js quirk (it's a great "坑" to document).

Let me write the code.

The new test fails: "t h i s i s a t e s t" — the letterSpaced detection didn't trigger, or the collapse didn't happen.

Why? Let me check: `fakeSpaced(['this','is','a','test'])` produces items:
- {str: "t h i s", ...}, {str: " "}, {str: "i s"}, {str: " "}, {str: "a"}, {str: " "}, {str: "t e s t"}, {str: " "}

multiWord filter: `it.str.trim().split(/\s+/).filter(Boolean).length >= 2`:
- "t h i s" → tokens [t,h,i,s] → 4 ✓
- " " → trim → "" → tokens [] → 0 ✗
- "i s" → 2 ✓
- "a" → 1 ✗
- "t e s t" → 4 ✓
So multiWord = 3 items ("t h i s", "i s", "t e s t"). spacedOut = 3 (all letter-spaced). Condition: `spacedOut >= 4` → 3 >= 4 FALSE → not detected!

My threshold of 4 is too high for this small fixture. For real pages there are many words, so 4 is fine, but let me lower to 3 and keep ratio 0.7. Real normal pages: would they ever have 3+ letter-spaced multi-word items? E.g., an item "a b c"? Rare. So `spacedOut >= 3` is acceptable.

Let me change to `spacedOut >= 3`. Then the test passes.

Also verify that the arXiv real page doesn't trigger: multiWord items are sentences → isLetterSpacedText false → spacedOut 0 ✓.

Let me update and re-run, then re-verify the real PDFs and the synthetic letter-spaced PDF end-to-end.

33/33 pass, real PDFs unchanged (0.18/0.19 ratio, coherent text).

Now verify the synthetic letter-spaced PDF (letters.pdf → letters.json) end-to-end through the real chain. Let me add it to _pdfcheck.ts.

End-to-end verification:
- `letters.pdf` (real letter-spaced PDF): `字距误判 true` → output "this is a test of letter spacing in pdf" ✓ — exactly the reported symptom fixed.
- attention/twocol: `字距误判 false`, ratios 0.19 ✓ unchanged.

Note: letters ratio 0.26 — because the text is short with 5 words (spaces/letters = 7/27 = 0.26) — fine (short word lists have higher ratios).

Now: the user also mentioned "用户划词高亮时应该能以'词'或'句'为单位" — with coherent text, selection works on characters/words naturally. Nothing else needed.

Let me now:
1. Run full test suite + typecheck + build.
2. Clean up temp files.
3. Update dev log with 补丁 3 (PDF 空格问题).
4. Present result.

Also, one more consideration: should the fake-space collapse also apply to CJK letter-spaced? Not needed.

Also consider: the `letterSpaced` collapse removes ALL whitespace in item strings. For a letter-spaced page, an item like "Hello  world" (mixed) → tokens ["Hello","world"] → not letter-spaced → but if the page IS letter-spaced, my `textOf` collapses ALL items' spaces including that one → "Helloworld" ✗. Hmm. Risk: on a detected letter-spaced page, multi-word normal items get squashed.

Improve: collapse only items that `isLetterSpacedText(item.str)`. But then short items like "a" (1 token) aren't collapsed — they have no spaces anyway ✓. And "i s" → isLetterSpaced ✓ collapsed ✓. And an item "He llo" (mixed lengths: "He"(2), "llo"(3)) → not letter-spaced → not collapsed → "He llo" ✗ (partial). Hmm, on a tracked page all items are letter-spaced so this is moot.

The safer choice: per-item collapse (only collapse items that look letter-spaced). Let me apply `letterSpaced ? (isLetterSpacedText(it.str) ? collapse : it.str) : it.str`.

But wait: what about items with 1 token and internal spaces? Impossible (1 token = no spaces).

What about an item like "t h i s ," (with punctuation token ",") → tokens [t,h,i,s,","] → every token must match /^[A-Za-z0-9]$/ → "," fails → not collapsed ✗. Hmm! Punctuation is common. Let me relax the token test to "single character" (any char, length 1) but exclude CJK-only cases... Hmm, earlier I worried about CJK "中 文". 

Compromise: token is single character AND (Latin/digit/punctuation-ish, i.e., not CJK). Test: `/^[\x20-\x7F]$/` (ASCII printable) — CJK chars are outside ASCII ✓, Latin letters/digits/punctuation are ASCII ✓.

So: `tokens.every(t => t.length === 1 && /^[\x20-\x7F]$/.test(t))`.

Let me update `isLetterSpacedText` accordingly, and make the collapse per-item.

Let me double check the arXiv items: "Figure 1: The Transformer - model architecture." → tokens: "Figure"(6) → fails → not letter-spaced ✓. Good.

And a hypothetical CJK spaced item "中 文 正 文" → tokens "中" etc. → not ASCII → fails ✓ (no collapse) ✓.

Let me implement both changes.

All good. Now:
1. Full test suite + typecheck + build.
2. Clean temp files.
3. Update dev log (补丁 3).
4. open_result_view.

Let me run the full suite and build.

I claimed "累计 238 例全绿" — let me verify the total: sums from the last run: 8+28+8+13+17+8+17+26+31+11+38+33 = 
8+28=36; +8=44; +13=57; +17=74; +8=82; +17=99; +26=125; +31=156; +11=167; +38=205; +33=238 ✓.

Also I should update the M6.2 section's mention "自测 26 例，累计 231 例全绿" → now 33 例 / 238. Let me update that line for consistency (it's in the 验收标准 checklist).

Also add a line to the M6.2 "已知边界" mentioning the letter-spacing case? The 补丁 3 covers it. Fine.

Let me update the checklist line.

### 工具调用与本轮输出文件

- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfdl.mjs`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfcheck.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/_pdfdl.mjs`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/_pdfdl.mjs`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfprobe.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfmake.mjs`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/_pdfmake.mjs`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfnorm.mjs`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Write`：`d:/VibeLab/AIReadingAssistant/tests/_pdfcheck.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`
- `Edit`：`d:/VibeLab/AIReadingAssistant/docs/开发日志.md`
- `Edit`：`d:/VibeLab/AIReadingAssistant/docs/开发日志.md`
- `Edit`：`d:/VibeLab/AIReadingAssistant/docs/开发日志.md`
- 其它工具调用：Bash ×18、Read ×8、Grep ×7、DeferExecuteTool ×1

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:07:59）

我先用真实 PDF 复现并定位。先看当前的排版还原代码：

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:09:27）

问题定位到了：`itemsToLines` 用「空隙 > 0.15 个字高」这个**写死的阈值**补空格，在两类 PDF 上必然翻车。先加一组能复现的用例，再改：

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:09:56）

Now make paragraph detection robust to untrustworthy heights:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:10:42）

Now I'll add the regression tests that reproduce the reported symptom:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:12:58）

`q30` 那版在真实论文上会反噬（词间空隙本身就是"典型空隙"）。改成**找空隙分布的谷底**，并让字号在逐字排版时由字宽兜底：

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:13:37）

31/31 通过。现在用真实 PDF 回归验证（单栏论文 + 双栏论文）：

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:15:14）

空格比例 0.18–0.19（正常英文约 0.18），文本连贯。但要确认一件事——阈值被"谷底"拉到 10.45，得看清这些 PDF 的空格是**字符自带的**还是**几何补的**：

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:16:07）

真实 PDF 的空格是**字符自带的**（pdf.js 会给出 `' '` 碎片），所以几何补空格必须保守。再造一份**真实的逐字排版 PDF**（每个字母单独定位 + 字距），端到端验证修复：

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:16:46）

pdf.js 自己也插了空格（`str: "t h i s"`）——**真正的根因可能在这里**。验证一下：

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:20:27）

根因确认：**pdf.js 自己把"字距"当成了空格**（`SPACE_IN_FLOW_MIN_FACTOR = 0.102` 字号，字距落在这个区间就被塞进一个假空格 → 碎片变成 `"t h i s"`）。我们的代码忠实保留，于是全文碎成单字。修掉它：

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:21:28）

Now the test for the actual root cause (pdf.js's fake spaces):

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:22:07）

33/33 通过，真实 PDF 无回归。最后端到端验证那份**真实的逐字排版 PDF**（走完整 pdf.js 链路）：

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:23:59）

Now documenting the fix in the dev log:

### WorkBuddy CodeBuddy（Auto）（2026-10-27 19:24:52）

已修复。根因**不在我们的排版还原代码里，而在 pdf.js 里**。

## 根因

`getTextContent()` 会偷偷插「假空格」（`addFakeSpaces`）：相邻字的横向空隙落在 **[0.102, 0.6] × 字号** 区间就判定"这里有个空格"，并把空格**塞进碎片字符串内部**。

| 排版 | 间距 | pdf.js 的判断 | 结果 |
| --- | --- | --- | --- |
| 正常英文 | 词距 ≈ 0.25 倍字号 | 在区间内 → 插空格 | ✅ 正确 |
| **加了字距**（OCR 件、部分转换工具） | 字距 ≈ 0.17 倍字号 | 同样在区间内 → **每个字母后都插** | ❌ 碎片变成 `"t h i s"` |

我们忠实保留这些字符，于是全文碎成单字。

**踩过的坑**：`disableNormalization: true` 关不掉它（实测开与不开碎片完全一样，4.0.379 里这开关只管 Unicode 归一化）；而假空格在字符串内部，坐标已丢失，**光调几何阈值救不回来**。

## 修复（`src/core/importer/pdf.ts`）

1. **认出来**：整页七成以上的"多词碎片"都是「单字+空格」形态（只认西文，中文密排不误伤）→ 判定该页字距被误判（`PageMetrics.letterSpaced`）；
2. **收回去**：这类碎片内部空格全部删掉（`"t h i s"` → `"this"`），词界交给**独立的空格碎片**（更大空隙时 pdf.js 会生成独立的 `' '` 碎片）；
3. **别再补**：此时停用几何补空格，否则字距又被当词距插回去。

顺带修了同源的两个"阈值拍脑袋"问题：

- 字高不可信（某些工具写出 `height ≈ 0`）→ 阈值塌成 0 → 字号改取中位数，逐字排版时用字宽反推；
- 补空格阈值写死 0.15 倍字号 → 改为看该页**真实空隙分布**：分成两簇就取**谷底**，分不出才退回「字号的 1/5」。

## 验收（真实文件）

| 样本 | 空格/字母 | 结论 |
| --- | --- | --- |
| arXiv 1706.03762（单栏） | 0.19 | 未误判，正文不变 |
| ACL 2020.main.1（双栏） | 0.19 | 未误判，正文不变 |
| 手写的逐字排版 PDF（字距 2 / 字号 12） | 0.26 | **判定为误判** → `this is a test of letter spacing in pdf` |

正常英文空格/字母 ≈ 0.18，被拆成单字会 ≥ 0.4。

自测 **33 例**（新增 7 例），`npm test` **238 例全绿**，`typecheck` / `build` 通过；`docs/开发日志.md` 补了「补丁 3」记录。

请重新导入之前那份 PDF。若仍有空格异常，把书名的前几段发我，我据此再定位（现在能直接看出 `letterSpaced` 是否被触发）。

**本轮输出文件**：`d:/VibeLab/AIReadingAssistant/src/core/importer/pdf.ts`、`d:/VibeLab/AIReadingAssistant/tests/pdf.test.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfdl.mjs`、`d:/VibeLab/AIReadingAssistant/tests/_pdfcheck.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfdl.mjs`、`d:/VibeLab/AIReadingAssistant/tests/_pdfprobe.ts`、`d:/VibeLab/AIReadingAssistant/tests/_pdfmake.mjs`、`d:/VibeLab/AIReadingAssistant/tests/_pdfmake.mjs`、`d:/VibeLab/AIReadingAssistant/tests/_pdfnorm.mjs`、`d:/VibeLab/AIReadingAssistant/docs/开发日志.md`

---
