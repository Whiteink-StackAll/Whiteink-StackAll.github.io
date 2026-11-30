# 白墨阁 · White Ink

[访问博客](https://whiteink-stackall.github.io/) · [GitHub 仓库](https://github.com/Whiteink-StackAll/Whiteink-StackAll.github.io)

网站由 Node.js 生成静态文件，经 GitHub Pages 从 `main` 分支的根目录发布。日常维护在 `E:\博客\Whiteink-StackAll.github.io` 进行。博文原稿在 `E:\博客\博客文章`。

## 首次准备和本地预览

安装 Node.js 22.13 或更新版本。在 PowerShell 中进入仓库，安装依赖并生成网站。

```powershell
Set-Location -LiteralPath 'E:\博客\Whiteink-StackAll.github.io'
npm ci
npm run build
python -m http.server 8765 --bind 127.0.0.1
```

打开 [本地预览](http://127.0.0.1:8765/)。退出预览按 `Ctrl+C`。日常改文案或文章后，重新运行 `npm run build` 并刷新浏览器。

## 修改页面文字

生成的 `index.html`、`about/index.html`、`archives/index.html`、`friends/index.html`、`topics/` 和 `posts/` 随构建更新。下表标出相应的源文件与搜索关键词。

| 要改的位置 | 源文件 | 在文件里找什么 |
| --- | --- | --- |
| 全站导航、昵称、页脚、默认网页简介 | [site/build.mjs](site/build.mjs) | `const navigation`、`function frame`、`og:title`、`site-footer` |
| 首页封面文字和最新笔记标题 | [site/build.mjs](site/build.mjs) | `write('/', frame`、`白墨阁`、`远方盛大。`、`最新笔记` |
| 首页展示多少篇最新笔记 | [site/build.mjs](site/build.mjs) | `const latest` 下的 `.slice(0, 5)` |
| 关于我页面的昵称、简介、经历、竞赛账号和联系方式 | [site/about.md](site/about.md) | 一级标题和紧随的段落用于左侧名片，其余 Markdown 渲染到右侧正文 |
| 分类页的选择区、全部文章标题 | [site/build.mjs](site/build.mjs) | `const archive` |
| 分类名称、描述和图标 | [site/settings.json](site/settings.json) | `categories` 中的 `label`、`description`、`glyph` |
| 友链页面、空列表提示 | [site/build.mjs](site/build.mjs) | `write('/friends/'` |
| 友链条目 | [site/settings.json](site/settings.json) | 给 `friendLinks` 加入 `{"name":"站点名称","url":"https://example.com/","description":"一句介绍"}` |
| 顶栏搜索框、下拉框、Bing 入口 | [site/build.mjs](site/build.mjs) | `const search` |
| 搜索结果、无结果和加载提示 | [ink/search-dropdown.mjs](ink/search-dropdown.mjs) | `status.textContent` |
| 文章标题和正文 | 原稿 `博客文章\分类文件夹\...` 或 [site/content](site/content) | Markdown 的首个一级标题和后面的正文。缺少开头一级标题时使用文件名 |
| 文章目录、PDF 按钮、面包屑和 404 文案 | [site/build.mjs](site/build.mjs) | `本文目录`、`打开 PDF`、`breadcrumbs`、`write('/404.html'` |

全站配色、间距、字体和响应式样式位于 [ink/style.css](ink/style.css)。桌面鼠标样式使用 `ink/cursor-ink.png` 和 `ink/cursor-link.png`，拖尾在 [ink/cursor-trail.js](ink/cursor-trail.js) 中调整。把 `lifetime` 改成需要的毫秒数即可改变消散时间。系统启用减少动态效果时，页面会关闭拖尾。

## 更换封面、头像和音乐

- **封面**。把文件放进 [ink/covers](ink/covers)，按播放顺序添加到 [site/settings.json](site/settings.json) 的 `hero.images` 数组。每项至少包含 `src`，例如 `{"src":"/ink/covers/新封面.jpg","position":"50% 60%"}`。可选的 `position` 控制封面裁切位置，默认居中。`hero.intervalMs` 是轮播间隔，单位为毫秒，最小值 3000。
- **头像和网站图标**。站内头像是 `ink/avatar.jpg`，浏览器标签和书签图标是根目录的 `favicon.ico`。需更新书签缓存时，可在 `function frame` 中一并更新 favicon 链接的 `v=` 版本值。
- **播放器**。用 `music.track` 修改单曲的 `id`、`title`、`artist`、`cover`，用 `music.playlistId` 修改「更多歌曲」中的网易云歌单。`id` 和 `playlistId` 使用网易云链接中 `id=` 后的数字。

## 新增文章和附件

先把新博文放到原稿目录中已配置的分类下。可以按文章建子目录。文中的相对链接应以 Markdown 文件所在目录为起点。

```text
E:\博客\博客文章\算法竞赛\树状数组\
├── 树状数组.md
├── 树状数组.pdf
└── images\
    └── 示例.png
```

Markdown 引用图片可写 `![示例](images/示例.png)`。同目录、同名的 PDF 会作为这篇 Markdown 的附件。普通分类发表 Markdown，`pdf: true` 的分类直接用 PDF 生成文章页。导入脚本支持 Markdown、PDF、PNG、JPG、JPEG、WebP 和 GIF。

在 Git 仓库根目录运行下面两条命令。

```powershell
npm run import -- 'E:\博客\博客文章'
npm run build
```

导入将 Markdown 复制到 `site/content/`，图片和 PDF 复制到 `media/`，保留分类目录结构。导入还会按原稿修改时间更新 `site/post-dates.json`，构建时会重建文章列表和搜索索引。直接在仓库修改 Markdown 时，如果希望它出现在「最新笔记」，还要更新对应日期，例如 `"算法竞赛/树状数组/树状数组.md": "2026-11-30T12:00:00+08:00"`。下一次从原稿目录导入前，记得把改动同步回原稿。

## 新增文章分类

1. 在 [site/settings.json](site/settings.json) 的 `categories` 数组中添加一项。
2. 在 `E:\博客\博客文章` 下创建与 `folder` 完全同名的目录，将原稿与附件放进去。
3. 运行 `npm run import -- 'E:\博客\博客文章'` 和 `npm run build`。检查分类页、文章页和站内搜索，再提交发布。

下面是一项完整的 Markdown 分类示例。使用小写英文字母、数字和连字符作为 `id`，它会成为 `/topics/ros2/` 和 `/posts/ros2/…/` 的网址片段。

```json
{
  "id": "ros2",
  "folder": "ROS2",
  "label": "ROS 2",
  "glyph": "◇",
  "description": "ROS 2 学习与工程笔记。"
}
```

「旧博客归档」用 `"parent": "algorithms"` 挂在算法竞赛末尾，原稿仍从 `旧博客PDF` 文件夹导入。如果该分类专门归档 PDF，再增加 `"pdf": true`。更改展示名时可以只改 `label`。改 `id` 会改变网址，需要一起处理旧链接。当前导入只处理 `categories` 中已登记的文件夹。

## 撤下或改名文章

先在原稿目录和仓库内容目录中移除或改名对应源文件，再运行构建。导入是增量复制，已经存在的旧文件不会被自动删除。构建结束后，将废弃的 `posts/<分类 id>/.../index.html` 也从仓库删除。移除整个分类时，同样检查 `topics/<分类 id>/index.html` 和废弃的文章页。若图片或 PDF 仍被其他文章引用，保留那些资源。提交前在本地预览检查旧地址及归档、搜索结果。

## 发布到 GitHub Pages

先运行 `npm run build`，确认本地页面正常，然后从仓库根目录提交源文件、图片及生成结果。先读 `git status --short`，确保工作区里只有本次要发布的改动。

```powershell
git status --short
git add -A
git diff --cached --check
git commit -m "更新白墨阁"
git push origin main
```

推送后在 GitHub 的 **Actions** 查看 Pages 部署。构建完成后打开线上首页，核对本次改动。若只改了原稿，先检查导入是否执行、源文件是否在已配置的分类中，以及对应的静态页面和 `ink/search-index.json` 是否也已提交。[查看部署记录](https://github.com/Whiteink-StackAll/Whiteink-StackAll.github.io/actions)

界面与动效参考 [凌云_void 的博客园美化笔记](https://www.cnblogs.com/lingyunvoid/p/beautify.html) 和 [SimpleMemory](https://github.com/BNDong/Cnblogs-Theme-SimpleMemory)。
