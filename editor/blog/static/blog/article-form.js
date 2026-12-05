const folderButton = document.getElementById('article-folder-button');
const folderInput = document.getElementById('article-folder-input');
const fileButton = document.getElementById('article-file-button');
const fileInput = document.getElementById('article-file-input');
const status = document.getElementById('article-folder-status');
const form = folderButton.closest('form');
const body = form.elements.namedItem('body');
const title = form.elements.namedItem('title');
const editor = () => document.querySelector('#id_body-wmd-wrapper .CodeMirror')?.CodeMirror;

folderButton.addEventListener('click', () => folderInput.click());
fileButton.addEventListener('click', () => fileInput.click());
form.addEventListener('submit', event => {
  if (folderButton.disabled) event.preventDefault();
});
form.addEventListener('formdata', event => {
  const markdown = editor();
  if (markdown) event.formData.set(body.name, markdown.getValue());
});
fileInput.addEventListener('change', () => {
  const [file] = fileInput.files;
  fileInput.value = '';
  if (!file) return;
  const upload = new FormData();
  upload.append('manuscript', file);
  importManuscript(upload);
});
folderInput.addEventListener('change', async () => {
  const files = [...folderInput.files];
  folderInput.value = '';
  if (!files.length) return;
  const root = files[0].webkitRelativePath.split('/')[0];
  const expected = (root + '/' + root + '.md').toLowerCase();
  const manuscript = files.find(file => file.webkitRelativePath.toLowerCase() === expected);
  if (!manuscript) {
    status.textContent = '找不到同名 Markdown 文件：' + root + '.md';
    return;
  }
  const images = files.filter(file => file.webkitRelativePath.startsWith(root + '/images/') &&
    /\.(?:jpe?g|png|gif|webp)$/i.test(file.name));
  const upload = new FormData();
  for (const file of [manuscript, ...images]) {
    upload.append('paths', file.webkitRelativePath);
    upload.append('files', file);
  }
  importManuscript(upload);
});

async function importManuscript(upload) {
  if (folderButton.disabled) return;
  if ((editor()?.getValue() ?? body.value).trim() && !window.confirm('用导入的 Markdown 替换当前正文？')) return;

  folderButton.disabled = true;
  fileButton.disabled = true;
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
    status.textContent = '已导入正文' + images + '，点击「保存」后更新文章。';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    folderButton.disabled = false;
    fileButton.disabled = false;
  }
}
