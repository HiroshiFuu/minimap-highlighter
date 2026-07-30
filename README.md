# Selection Highlighter

像荧光笔一样**固定高亮**选中文本，并在 **minimap 右侧的 overview ruler** 上显示彩色刻度，方便在长文件里快速定位。颜色可配置。

## 功能

- 选中文本 → 执行命令，即把它固定高亮（取消选中也保留，可同时高亮多处）
- 编辑器正文用背景色高亮；minimap 右侧滚动条区显示彩色刻度
- 高亮位置随文档编辑自动跟随；编辑碰到高亮内部时该高亮会被移除
- 可清除「光标处」单条高亮或「当前文件全部」高亮

> ⚠️ 关于 minimap：VSCode 扩展 API **无法直接给 minimap 本体上色**（长期未支持，见 microsoft/vscode#68114）。
> 本扩展用紧贴 minimap 的 **overview ruler 刻度** 作为等效标记，这是公开 API 唯一能做到的方式。

## 用法

| 操作 | 命令 | 默认快捷键 |
| --- | --- | --- |
| 高亮选中文本（无选区则高亮光标所在单词） | `高亮选中文本` | `Ctrl+Alt+H` |
| 清除光标处高亮 | `清除光标处高亮` | — |
| 清除当前文件全部高亮 | `清除当前文件全部高亮` | `Ctrl+Alt+Shift+H` |

也可在编辑器里**右键**菜单调用。命令面板（`Ctrl+Shift+P`）搜索 `Selection Highlighter`。

## 设置

| 设置项 | 说明 | 默认 |
| --- | --- | --- |
| `selectionHighlighter.textColor` | 正文高亮背景色（建议半透明 rgba） | `rgba(255, 214, 0, 0.35)` |
| `selectionHighlighter.minimapColor` | overview ruler 刻度颜色 | `rgba(255, 214, 0, 0.9)` |
| `selectionHighlighter.overviewRulerLane` | 刻度位置/宽度：`Left`/`Center`/`Right`/`Full` | `Full` |

## 开发 / 运行

无需构建，纯 JavaScript：

1. 用 VSCode 打开本文件夹
2. 按 `F5` 启动「扩展开发宿主」窗口
3. 在新窗口里打开任意文件，选中文本按 `Ctrl+Alt+H`

（`npm install` 仅用于安装 `@types/vscode` 获得类型提示，非运行必需。）

## 已知限制

- 高亮仅在当前会话内存中保留，重载/关闭窗口后不恢复。
- 在高亮范围内部直接编辑会移除该条高亮（在其前后编辑则位置自动跟随）。
