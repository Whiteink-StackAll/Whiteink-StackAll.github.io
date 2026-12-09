# 白墨阁 · White Ink

[访问博客](https://whiteink-stackall.github.io/) · [GitHub 仓库](https://github.com/Whiteink-StackAll/Whiteink-StackAll.github.io)

白墨阁用 DjangoBlog 的文章、分类和友链模型管理内容，以 Django 模板生成公开页面。后台运行在本机，GitHub Pages 继续从 `main` 的仓库根目录发布静态文件。文章原稿、页面模板和发布结果都随 Git 保存。本地账户、密码和未发布草稿保存在 `.white-ink\editor.sqlite3`，该目录已被 Git 忽略。

## 首次启用编辑后台

需要 Python 3.11 或更新版本，以及 Node.js 22.13 或更新版本。打开 PowerShell，运行以下命令。`你的用户名` 填刚创建的管理员用户名。

```powershell
Set-Location -LiteralPath 'E:\博客\Whiteink-StackAll.github.io'
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm ci
npm run editor -- migrate
npm run editor -- createsuperuser
npm run editor -- import_blog --author '你的用户名'
npm run build
npm run editor -- runserver 127.0.0.1:8000
```

打开 [编辑后台](http://127.0.0.1:8000/admin/) 登录。在 [本地首页](http://127.0.0.1:8000/) 可预览最近构建的版本。每次导出后需重新构建，刷新即可查看。停止服务时按 `Ctrl+C`。换电脑时可以从 Git 重新导入已发布的内容。要迁移草稿和账户，请备份本机的 `.white-ink`。

## 写博文、添加分类和维护友链

1. 在后台打开「文章」并新增，输入标题，用 Markdown 编辑器写正文。已有明确分类时可以选择分类，也可以留空。标题已由页面生成，正文的小节从 `##` 开始。工具栏支持本地上传图片。图片存进仓库的 `media/editor/`，发布时随正文一并提交。
2. 新文章可以先存为「草稿」。准备上线时，把状态设为「已发布」并保存。在终端执行下方发布命令。
3. 在后台的「文章分类」新增分类，填写名称、网址标识和原稿文件夹。例如网址标识填 `programming`，原稿文件夹填 `编程笔记`。发布后的分类地址是 `/topics/programming/`。在文章分类列表点「拖动排序」，拖放或用上下按钮调整，再点「保存排序」。公开分类卡片和首页分类栏会按导出的顺序显示。
4. 在后台的「友情链接」新增站名、链接和简介，勾选显示。头像可存到 `ink/friends/`，把以 `/ink/friends/` 开头的路径填进后台。排序数字越小越靠前。
5. 「关于我」在后台的「文章」中，按名称搜索即可编辑。第一行的一级标题是左侧名片昵称，紧随的段落是简介，下面是正文。请保留这个结构。GitHub 和 BiliBili 名片链接可在站点配置中修改。

在后台「文章」列表可以批量置顶。也可在「置顶博文」添加一条记录，从下拉列表选择已发布的 Markdown 或 PDF。取消置顶时删除这条置顶记录。导出发布后，置顶会显示在首页「最新笔记」上方和对应分类标题下。新文章需先构建一次，才会进入置顶的候选列表。

已导出的文章采用固定原稿路径。可在后台改标题和正文，URL 继续有效。直接编辑 Markdown 时，从 `site/content/<分类文件夹>/` 选择稿件，用编辑器修改，再运行 `npm run build`。若同一篇文章同时在 Git 原稿和后台发生了不同的编辑，导出会指出冲突文件，请先在两处合并成同一内容。发布或编辑文章时，`site/post-dates.json` 保存用来排列「最新笔记」的日期。

替换已有文章时，打开该文章的编辑页，点「选择文章文件夹」。文件夹根目录放 UTF-8 编码的 `.md`，配图放在 `images` 子目录，文件夹和 Markdown 的名称可以不同。根目录有多份 `.md` 时，优先选择与文件夹或当前文章标题相同的文件，再选择最近修改的一份。删除配图时，也要删除 Markdown 里的对应引用。确认替换后点「保存」，再执行下方发布命令。导入保留表单中的标题，并沿用该文章的发布路径。

### 批量导入目录和 PDF

把 Markdown、PDF 和配图放进 `E:\博客\博客文章` 下对应的分类文件夹。未分类的原稿放在目录根部，根部的 `关于我.md` 会更新独立个人页。首页和文章列表的 Markdown 按原稿修改日期从新到旧排列。单独的 PDF 博文接在 Markdown 后面，共用一张文章列表。同一路径、同名的 Markdown 与 PDF 共用一个文章页面，PDF 提供在线打开和下载。

```powershell
npm run import -- 'E:\博客\博客文章'
npm run editor -- import_blog --author '你的用户名'
npm run build
```

批量导入会更新同路径原稿，先确认正在维护的同名稿件也已保存到该目录。后台导入会补齐仓库中新增的 Markdown。原始 PDF 保留在稿件目录，发布时根据 [合并配置](site/pdf-merges.json) 的 `inputs` 顺序逐页拼接到 `output`；每一组只保留一个文章入口。改合并配置前请核对输入文件的相对路径，并检查仓库中曾发布的旧 PDF 是否需要移除。

自瞄与计算机视觉的分类页会为各级原稿子目录生成导航卡和页面。进入任意一层，都可浏览该目录下的全部文章。在 `site/settings.json` 中给分类设置 `sectionsFromFolders: true` 可启用同样的显示方式。移动已发布的稿件时，可在 `postRedirects` 填写旧文章路径和新文章路径，让旧链接自动跳转。

## 修改各页面的文案与样式

| 内容 | 编辑位置 |
| --- | --- |
| 首页封面主标题、小标题、短句与网页简介 | [site/settings.json](site/settings.json) 的 `copy` |
| 首页「最新笔记」标题与篇数 | [site/build.mjs](site/build.mjs) 的「最新笔记」和 `.slice(0, 5)` |
| 顶栏导航名称 | [site/build.mjs](site/build.mjs) 的 `navigation` |
| 顶栏昵称、头像入口和搜索框标题 | [顶部模板](site/templates/partials/header.html) |
| 分类选择、全部文章列表、单分类页 | [分类页模板](site/templates/archive.html)、[单分类模板](site/templates/topic.html)、[文章列表模板](site/templates/partials/listing.html) |
| 关于我的正文与布局 | 后台的「关于我」记录或 [site/about.md](site/about.md)，布局见 [关于我模板](site/templates/about.html) |
| 友链页标题、简介与空状态 | [友链模板](site/templates/friends.html) |
| 文章页、PDF 按钮和 404 | [文章模板](site/templates/article.html)、[404 模板](site/templates/error.html) |
| 搜索提示和结果列表行为 | [下拉搜索脚本](ink/search-dropdown.mjs) |
| 页脚、网站图标及全站资源引用 | [基础模板](site/templates/base.html) |
| 配色、间距、字体、移动端布局 | [主题样式](ink/theme.css) 和 [基础样式](ink/style.css) |

### 封面、光标与播放器

- 封面图片放进 [ink/covers](ink/covers)。在 [site/settings.json](site/settings.json) 的 `hero.images` 中按轮播顺序填写路径，例如 `{"src":"/ink/covers/new.jpg","position":"50% 60%"}`。`position` 控制裁切焦点，`hero.intervalMs` 设定间隔，最少 3000 毫秒。移除封面时先删掉配置里的条目，再删除图片文件。
- 网站头像是 `ink/avatar.jpg`，标签页和书签图标是根目录的 `favicon.ico`。更新图标后，可在基础模板里改 favicon 地址的 `v=` 值，让浏览器重新读取它。
- 鼠标点击仍会显示短暂图标。封面文字默认在 4.2 秒无操作后淡出，移动鼠标、触摸或用键盘聚焦轮播时会重新显示。停留时长与点击特效在 [效果脚本](ink/effects.js) 中调整。
- 网易云单曲用 `music.track` 设置。ID 使用网易云链接中 `id=` 后的数字。如果单曲封面也用过某张轮播图，删除文件前请一并修改 `music.track.cover`。

## 构建及发布

后台编辑完成后：

```powershell
npm run editor -- export_blog
npm run build
git status --short
git add -A
git diff --cached --check
git commit -m "添加文章"
git push origin main
```

若只改了模板、封面或仓库原稿，从 `npm run build` 开始。请提交原稿、配置、资源和生成的 HTML，生成过程还会更新站内搜索索引。若构建报告「找不到图片」，检查 `hero.images`、`music.track.cover` 和实际文件名及后缀。推送成功后，可以在 [GitHub Actions](https://github.com/Whiteink-StackAll/Whiteink-StackAll.github.io/actions) 查看 Pages 部署结果，再刷新网站。

DjangoBlog 适配来源和许可证见 [upstream 说明](editor/UPSTREAM.md)。

## 许可

站点代码采用 [MIT](LICENSE)，原创文章和原创配图除另有声明外采用 [CC BY-NC-SA 4.0](CONTENT-LICENSE.md)。第三方素材保留原权利人的许可。
