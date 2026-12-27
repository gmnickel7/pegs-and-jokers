/** The element with this id. The page is broken without it, so a missing one is an error. */
export function $(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) throw new Error(`The page has no "${id}"`);
  return found;
}

/** The same for elements that must be of one kind, such as a button or a dialog. */
function typed<T extends HTMLElement>(kind: new () => T) {
  return (id: string): T => {
    const found = $(id);
    if (!(found instanceof kind)) throw new Error(`"${id}" is the wrong kind of element`);
    return found;
  };
}
export const $button = typed(HTMLButtonElement);
export const $dialog = typed(HTMLDialogElement);

/** Sets markup, but only touches the page when something changed. Returns whether it did. */
export function setHtml(node: HTMLElement, html: string): boolean {
  if (node.dataset.html === html) return false;
  // eslint-disable-next-line no-unsanitized/property -- every call to setHtml is checked instead
  node.innerHTML = html;
  node.dataset.html = html;
  return true;
}

/** A new element, with a class and plain text. */
export function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  text: string | null = null,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== null) e.textContent = text;
  return e;
}

/** A new button that never submits a form. */
export function makeButton(cls: string, text: string, onClick?: () => void): HTMLButtonElement {
  const button = make('button', cls, text);
  button.type = 'button';
  if (onClick) button.addEventListener('click', onClick);
  return button;
}
