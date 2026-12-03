(() => {
  if (!window.editormd || !window.DOMPurify?.isSupported) return;

  const editor = window.editormd;
  const filterHTMLTags = editor.filterHTMLTags;
  editor.filterHTMLTags = function (html, filters) {
    if (filters !== true) return filterHTMLTags.call(this, html, filters);

    const fragment = window.DOMPurify.sanitize(html, {
      FORBID_TAGS: ['style', 'form'],
      RETURN_DOM_FRAGMENT: true,
    });
    const base = document.getElementById('id_body')?.dataset.markdownMediaBase;
    if (base) {
      for (const image of fragment.querySelectorAll('img[src]')) {
        const src = image.getAttribute('src');
        if (src && !/^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(src)) {
          image.src = new URL(src, new URL(base, window.location.origin)).href;
        }
      }
    }
    const template = document.createElement('template');
    template.content.append(fragment);
    return template.innerHTML;
  };
  editor.defaults.htmlDecode = true;
})();
