// @ts-check
const vscode = require('vscode');

/**
 * 固定高亮（荧光笔式）。
 * - 编辑器正文：backgroundColor 上色
 * - minimap 右侧 overview ruler：overviewRulerColor 刻度
 *
 * 高亮以「字符偏移量对」形式按文档 URI 存储，随文档编辑实时重映射位置。
 */

/** @type {vscode.TextEditorDecorationType | undefined} */
let decorationType;

/** @type {Map<string, Array<[number, number]>>}  uri -> [startOffset, endOffset][] */
const highlights = new Map();

function getConfig() {
  return vscode.workspace.getConfiguration('selectionHighlighter');
}

/** @param {string} name */
function laneFromString(name) {
  switch (name) {
    case 'Left':
      return vscode.OverviewRulerLane.Left;
    case 'Center':
      return vscode.OverviewRulerLane.Center;
    case 'Right':
      return vscode.OverviewRulerLane.Right;
    default:
      return vscode.OverviewRulerLane.Full;
  }
}

function createDecorationType() {
  const cfg = getConfig();
  return vscode.window.createTextEditorDecorationType({
    backgroundColor: cfg.get('textColor'),
    borderRadius: '2px',
    overviewRulerColor: cfg.get('minimapColor'),
    overviewRulerLane: laneFromString(/** @type {string} */ (cfg.get('overviewRulerLane'))),
    // 编辑边缘时不吞并/扩张高亮
    rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
  });
}

/** 把存储的偏移量对转成当前文档的 Range 并应用到某个编辑器 */
/** @param {vscode.TextEditor | undefined} editor */
function apply(editor) {
  if (!editor || !decorationType) return;
  const list = highlights.get(editor.document.uri.toString()) || [];
  const doc = editor.document;
  const ranges = list.map(
    ([s, e]) => new vscode.Range(doc.positionAt(s), doc.positionAt(e))
  );
  editor.setDecorations(decorationType, ranges);
}

function applyAll() {
  for (const editor of vscode.window.visibleTextEditors) apply(editor);
}

function rebuildDecorationType() {
  if (decorationType) decorationType.dispose();
  decorationType = createDecorationType();
  applyAll();
}

/**
 * 根据一次文档变更重映射单个高亮区间。
 * 规则：变更完全在高亮之前 → 整体平移；在之后 → 不动；与高亮相交 → 丢弃该高亮。
 * @param {number} startOff
 * @param {number} endOff
 * @param {readonly vscode.TextDocumentContentChangeEvent[]} changes
 * @returns {[number, number] | null}
 */
function remapRange(startOff, endOff, changes) {
  let delta = 0;
  for (const c of changes) {
    const cStart = c.rangeOffset;
    const cEnd = c.rangeOffset + c.rangeLength;
    // 与高亮内部相交 → 编辑动了高亮内容，直接丢弃
    if (cStart < endOff && cEnd > startOff) return null;
    // 变更整体位于高亮之前（含紧贴起点的插入）→ 累计位移
    if (cEnd <= startOff) delta += c.text.length - c.rangeLength;
    // 变更整体位于高亮之后 → 不影响
  }
  return [startOff + delta, endOff + delta];
}

// ---- 命令 ----

function highlightSelection() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  const doc = editor.document;
  const key = doc.uri.toString();
  const list = highlights.get(key) || [];

  for (const sel of editor.selections) {
    let range = /** @type {vscode.Range} */ (sel);
    if (sel.isEmpty) {
      // 无选区时高亮光标所在单词
      const word = doc.getWordRangeAtPosition(sel.active);
      if (!word) continue;
      range = word;
    }
    const s = doc.offsetAt(range.start);
    const e = doc.offsetAt(range.end);
    if (e <= s) continue;
    if (!list.some(([a, b]) => a === s && b === e)) list.push([s, e]);
  }

  highlights.set(key, list);
  apply(editor);
}

function clearUnderCursor() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  const key = editor.document.uri.toString();
  const list = highlights.get(key);
  if (!list || list.length === 0) return;
  const offsets = editor.selections.map((s) => editor.document.offsetAt(s.active));
  const kept = list.filter(([s, e]) => !offsets.some((o) => o >= s && o <= e));
  highlights.set(key, kept);
  apply(editor);
}

function clearAll() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return;
  highlights.delete(editor.document.uri.toString());
  apply(editor); // 应用空列表 = 清空
}

// ---- 生命周期 ----

/** @param {vscode.ExtensionContext} context */
function activate(context) {
  decorationType = createDecorationType();

  context.subscriptions.push(
    vscode.commands.registerCommand('selectionHighlighter.highlight', highlightSelection),
    vscode.commands.registerCommand('selectionHighlighter.clearUnderCursor', clearUnderCursor),
    vscode.commands.registerCommand('selectionHighlighter.clearAll', clearAll),

    // 配置变化 → 重建装饰类型并重新应用
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('selectionHighlighter')) rebuildDecorationType();
    }),

    // 文档编辑 → 重映射存储的偏移量并刷新可见编辑器
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.contentChanges.length === 0) return;
      const key = e.document.uri.toString();
      const list = highlights.get(key);
      if (!list || list.length === 0) return;

      const updated = [];
      for (const [s, en] of list) {
        const r = remapRange(s, en, e.contentChanges);
        if (r) updated.push(r);
      }
      highlights.set(key, updated);

      for (const ed of vscode.window.visibleTextEditors) {
        if (ed.document.uri.toString() === key) apply(ed);
      }
    }),

    // 编辑器切换 / 可见编辑器变化 → 重新应用（装饰在编辑器关闭后会丢失）
    vscode.window.onDidChangeActiveTextEditor((ed) => apply(ed)),
    vscode.window.onDidChangeVisibleTextEditors(() => applyAll()),

    { dispose: () => decorationType && decorationType.dispose() }
  );

  applyAll();
}

function deactivate() {}

module.exports = { activate, deactivate };
