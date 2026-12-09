const folderButton = document.getElementById('article-folder-button');
const folderInput = document.getElementById('article-folder-input');
const status = document.getElementById('article-folder-status');
const form = folderButton.closest('form');
const body = form.elements.namedItem('body');
const title = form.elements.namedItem('title');
const editor = () => document.querySelector('#id_body-wmd-wrapper .CodeMirror')?.CodeMirror;

folderButton.addEventListener('click', () => folderInput.click());
form.addEventListener('submit', event => {
  if (folderButton.disabled) event.preventDefault();
});
form.addEventListener('formdata', event => {
  const markdown = editor();
  if (markdown) event.formData.set(body.name, markdown.getValue());
});
folderInput.addEventListener('change', async () => {
  const files = [...folderInput.files];
  folderInput.value = '';
  if (!files.length) return;
  const root = files[0].webkitRelativePath.split('/')[0];
  const manuscripts = files.filter(file => file.webkitRelativePath.split('/').length === 2 &&
    /\.md$/i.test(file.name));
  if (!manuscripts.length) {
    status.textContent = '文件夹根目录找不到 Markdown 文件。';
    return;
  }
  status.textContent = '正在读取 Markdown…';
  const manuscript = await chooseManuscript(manuscripts, root, title.value.trim());
  const imagePrefix = pathKey(root + '/images/');
  const images = files.filter(file => pathKey(file.webkitRelativePath).startsWith(imagePrefix) &&
    /\.(?:jpe?g|png|gif|webp)$/i.test(file.name));
  const upload = new FormData();
  upload.append('manuscript_path', manuscript.webkitRelativePath);
  for (const file of [manuscript, ...images]) {
    upload.append('paths', file.webkitRelativePath);
    upload.append('files', file);
  }
  if (folderButton.disabled) return;
  if ((editor()?.getValue() ?? body.value).trim() && !window.confirm('用这个文件夹中的 Markdown 和配图替换当前正文？')) return;

  folderButton.disabled = true;
  status.textContent = '正在导入…';
  try {
    const response = await fetch(folderButton.dataset.url, {
      method: 'POST',
      headers: { 'X-CSRFToken': form.elements.namedItem('csrfmiddlewaretoken').value },
      body: upload,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) throw new Error(result?.error || '导入失败，请检查文件数量或重新登录后再试。');
    body.value = result.body;
    editor()?.setValue(result.body);
    if (!title.value.trim()) title.value = result.title;
    const images = result.image_count ? '及 ' + result.image_count + ' 张图片' : '';
    status.textContent = '已导入「' + manuscript.name + '」' + images + '，点击「保存」后更新文章。';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    folderButton.disabled = false;
  }
});

async function chooseManuscript(files, root, currentTitle) {
  const folderStem = root.replace(/\.md$/i, '');
  const exact = files.find(file => pathKey(file.name.replace(/\.md$/i, '')) === pathKey(folderStem));
  if (exact) return exact;
  if (files.length === 1) return files[0];
  for (const file of files) {
    try {
      const markdown = await file.text();
      const heading = markdown.match(/^#\s+(.+?)\s*$/m)?.[1].trim();
      if (currentTitle && pathKey(heading) === pathKey(currentTitle)) return file;
    } catch {}
  }
  return [...files].sort((left, right) =>
    (right.lastModified || 0) - (left.lastModified || 0))[0];
}

function pathKey(value) {
  return value.normalize('NFC').replace(/\\/g, '/').toLowerCase();
}
