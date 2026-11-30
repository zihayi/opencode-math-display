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
