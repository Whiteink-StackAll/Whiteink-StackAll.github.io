# White Ink

博客部署在 GitHub Pages，当前从 `main` 分支根目录发布。首页、文章页、归档和分类为静态 HTML。

- `site/content/` 保存 Markdown 原稿，`media/` 保存图片与 PDF，沿用工作区分类。
- 修改工作区原稿后，使用 `npm run import -- "E:\博客"` 更新仓库副本。导入会更新和新增文件。如需撤下文章，请同时移除对应的仓库副本与生成页面。
- 使用 Node.js 22 或更高版本运行 `npm ci` 和 `npm run build`，然后提交生成的页面与改动的源文件。运行 `python -m http.server 8765` 可预览。
- 旧博客 PDF 单独归档。同目录同名的 Markdown 与 PDF 共用一篇文章页。
- 界面参考 [SimpleMemory](https://github.com/BNDong/Cnblogs-Theme-SimpleMemory) 的头图与阅读布局。封面为专门生成的水墨山水。

[访问博客](https://whiteink-stackall.github.io/)
