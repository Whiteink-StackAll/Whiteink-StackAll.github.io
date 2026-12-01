const category = document.getElementById('id_category');
const section = document.getElementById('id_category_section');
if (category && section) {
  const sectionOptions = [...section.options].slice(1);
  const sectionRow = section.closest('.form-row');
  const filterSections = () => {
    const selected = section.value;
    const available = sectionOptions.filter(option => option.value.startsWith(category.value + ':'));
    section.replaceChildren(section.options[0], ...available);
    section.value = available.some(option => option.value === selected) ? selected : '';
    sectionRow.hidden = !available.length && !sectionRow.classList.contains('errors');
  };
  category.addEventListener('change', filterSections);
  filterSections();
}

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
  if ((editor()?.getValue() ?? body.value).trim() && !window.confirm('用导入的 Markdown 替换当前正文？')) return;

  const images = files.filter(file => file.webkitRelativePath.startsWith(root + '/images/') &&
    /\.(?:jpe?g|png|gif|webp)$/i.test(file.name));
  const upload = new FormData();
  for (const file of [manuscript, ...images]) {
    upload.append('paths', file.webkitRelativePath);
    upload.append('files', file);
  }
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
    status.textContent = '已导入 Markdown 和 ' + result.image_count + ' 张图片，请保存文章。';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    folderButton.disabled = false;
  }
});
