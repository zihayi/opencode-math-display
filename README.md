# OpenCode Math Display

在 OpenCode 终端里直接读公式。遇到分式、矩阵或带中文标注的长推导，输入 **`/math`**，在浏览器里看原始 LaTeX 的排版。

![同一条导波方程和相速度公式：左侧是终端的 Unicode 简式，右侧是 /math 离线预览的 KaTeX 排版。](docs/assets/formula-preview.png)

新回复在输出完成后自动简排；旧回复只要还保留 LaTeX，也能用 `/math` 查看。预览页自带字体，可以断网打开。展开每条回复末尾的源码区，即可复制整段推导。

## 安装

需要 **Node.js 22+**。已在 Windows Terminal、OpenCode CLI **1.19.6** 上验证。

```sh
git clone https://github.com/zihayi/opencode-math-display.git
cd opencode-math-display
npm ci --ignore-scripts
```

在 OpenCode 配置目录（默认 `~/.config/opencode/`）注册两个入口。下表以克隆到 `D:\code` 为例，请换成你的实际路径，保留 `file:///`：

| 配置文件 | 追加到 `plugin` 数组的字符串 | 用途 |
| --- | --- | --- |
| `opencode.json` 或 `opencode.jsonc` | `"file:///D:/code/opencode-math-display/server.mjs"` | 新回复自动简排 |
| `tui.json` | `"file:///D:/code/opencode-math-display/tui.mjs"` | 注册 `/math` 命令 |

如果文件尚不存在，创建它并写入 `{ "plugin": ["对应的文件地址"] }`；已有配置只需追加条目。**重启 OpenCode**，打开一段含公式的会话，输入 `/math` 即可试用。

## 试阅导波算例

[带材导波算例](examples/waveguide.md) 包含带中文下括注的虚功方程、波数方程和分块矩阵。在仓库目录运行：

```sh
npm run example
```

终端会打印简式。双击生成的 `examples/waveguide.html`，就能对照完整排版，无需先配置 OpenCode。

<details>
<summary><strong>支持的写法、数据位置与卸载</strong></summary>

- **公式：** 行内支持 `$…$`、`\(…\)`，独立公式支持 `$$…$$`、`\[…\]`。代码块和行内代码保持原样；终端无法可靠表达的结构保留 LaTeX。
- **原文：** OpenCode 历史中保存终端简式。插件在本机另存对应原文，供 `/math` 和后续模型上下文使用。预览本身不调用模型，也不请求 CDN。
- **目录：** 默认是 `~/.local/share/opencode/math-display/`（遵循 `XDG_DATA_HOME`）。可用环境变量 `OPENCODE_MATH_HOME` 指定目录；若通过插件选项设置 `dataDir`，请为两个入口填写同一目录。
- **卸载：** 移除两份配置中的插件条目并重启。若还要保留已转换回复的 LaTeX，请保留数据目录中的 `originals/`。

</details>
