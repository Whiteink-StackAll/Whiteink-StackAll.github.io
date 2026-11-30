const list = document.getElementById('category-order-list');
const field = document.querySelector('#category-order-form [name=order]');
let dragged;

function updateOrder() {
  field.value = [...list.children].map(row => row.dataset.id).join(',');
}

list.addEventListener('dragstart', event => {
  dragged = event.target.closest('li');
  if (dragged) event.dataTransfer.setData('text/plain', dragged.dataset.id);
});
list.addEventListener('dragover', event => {
  if (dragged) event.preventDefault();
});
list.addEventListener('drop', event => {
  if (!dragged) return;
  event.preventDefault();
  const target = event.target.closest('li');
  if (target && target !== dragged) {
    const rect = target.getBoundingClientRect();
    if (event.clientY < rect.top + rect.height / 2) target.before(dragged);
    else target.after(dragged);
    updateOrder();
  }
});
list.addEventListener('dragend', () => { dragged = null; });
list.addEventListener('click', event => {
  const button = event.target.closest('button[data-direction]');
  if (!button) return;
  const row = button.closest('li');
  if (button.dataset.direction === 'up') row.previousElementSibling?.before(row);
  else row.nextElementSibling?.after(row);
  updateOrder();
  button.focus();
});
