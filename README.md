# White Ink

博客部署在 GitHub Pages，当前从 `main` 分支根目录发布。首页、文章页、归档和分类为静态 HTML。

- `site/content/` 保存 Markdown 原稿，`media/` 保存图片与 PDF，沿用工作区分类。
- 修改工作区原稿后，使用 `npm run import -- "E:\博客\博客文章"` 更新仓库副本。导入会更新和新增文件。如需撤下文章，请同时移除对应的仓库副本与生成页面。
- 使用 Node.js 22.13 或更新版本运行 `npm ci` 和 `npm run build`，然后提交生成的页面与改动的源文件。运行 `python -m http.server 8765` 可预览。
- 首页的最新笔记按 Markdown 原稿修改时间排序。导入时会在 `site/post-dates.json` 中更新日期。
- 将新封面图片放入 `ink/covers/`，再在 `site/settings.json` 的 `hero.images` 中添加 `{"src":"/ink/covers/新图片.webp"}`。可选的 `position` 控制裁切位置，`hero.intervalMs` 控制切换间隔。保存后运行 `npm run build`，再提交并推送。
- 在 `site/settings.json` 中设置 `music.track` 与 `music.playlistId`。`friendLinks` 中每项包含 `name`、`url` 和可选的 `description`。
- 搜索索引随 `npm run build` 更新。Fuse.js 提供标题和主题词的模糊匹配，正文包含 Markdown 和可提取的 PDF 文本。
- 旧博客 PDF 单独归档。同目录同名的 Markdown 与 PDF 共用一篇文章页。
- 界面参考 [SimpleMemory](https://github.com/BNDong/Cnblogs-Theme-SimpleMemory) 的头图与阅读布局。首页封面使用水墨山水与用户提供的图片。

[访问博客](https://whiteink-stackall.github.io/)
