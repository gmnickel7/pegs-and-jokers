export const $ = (id) => document.getElementById(id);

/** Sets markup, but only touches the page when something changed. Returns whether it did. */
export function setHtml(node, html) {
  if (node.dataset.html === html) return false;
  node.innerHTML = html;
  node.dataset.html = html;
  return true;
}

/** A new element, with a class and plain text. */
export function make(tag, cls = '', text = null) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== null) e.textContent = text;
  return e;
}

/** A new button that never submits a form. */
export function makeButton(cls, text, onClick) {
  const button = make('button', cls, text);
  button.type = 'button';
  if (onClick) button.addEventListener('click', onClick);
  return button;
}
