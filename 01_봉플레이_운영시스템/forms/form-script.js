/* 서식 공통 입력: 고정 예시만 Tab으로 적용, 작성 내용은 보존 */
function prepareFormField(el) {
  el.setAttribute('contenteditable', 'plaintext-only');
  el.setAttribute('tabindex', '0');
  if (el.dataset.tabValue) {
    el.dataset.ph = el.dataset.tabValue;
    el.title = '빈칸에서 Tab: 예시 적용 후 다음 칸 / Shift+Tab: 이전 칸';
  }
  markFormEmpty(el);
}
function markFormEmpty(el) {
  el.classList.toggle('is-empty', !el.textContent.replace(/[\s\u200b\ufeff]/g, ''));
}
document.querySelectorAll('.f').forEach(prepareFormField);
new MutationObserver(records => {
  for (const record of records) for (const node of record.addedNodes) {
    if (node.nodeType !== 1) continue;
    if (node.matches('.f')) prepareFormField(node);
    node.querySelectorAll('.f').forEach(prepareFormField);
  }
}).observe(document.body, {childList:true, subtree:true});
document.addEventListener('input', e => {
  const field = e.target.closest('.f');
  if (field) markFormEmpty(field);
});
document.addEventListener('paste', e => {
  if (!e.target.closest('.f')) return;
  e.preventDefault();
  document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
});
document.addEventListener('click', e => {
  if (e.target.matches('td')) e.target.querySelector('.f')?.focus();
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Tab' || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
  const field = e.target.closest('.f[data-tab-value]');
  if (!field || !field.isContentEditable || field.textContent.replace(/[\s\u200b\ufeff]/g, '')) return;
  field.textContent = field.dataset.tabValue;
  field.dispatchEvent(new Event('input', {bubbles:true}));
});
function fillToday(id) {
  const d = new Date(), el = document.getElementById(id);
  if (el) { el.textContent = `${d.getFullYear()}년 ${d.getMonth()+1}월 ${d.getDate()}일`; markFormEmpty(el); }
}
