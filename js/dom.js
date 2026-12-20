/** Helpers de DOM: los datos del panel siempre entran como texto, nunca como HTML. */

export function appendChildren(node, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "class") {
      node.className = Array.isArray(value) ? value.filter(Boolean).join(" ") : String(value);
    } else if (key === "text") {
      node.textContent = String(value);
    } else if (key === "dataset") {
      Object.assign(node.dataset, value);
    } else if (key === "hidden" || key === "disabled") {
      node[key] = Boolean(value);
    } else if (value === true) {
      node.setAttribute(key, "");
    } else {
      node.setAttribute(key, String(value));
    }
  }
  appendChildren(node, children);
  return node;
}

export function setChildren(node, ...children) {
  node.replaceChildren();
  appendChildren(node, children);
  return node;
}

export function debounce(callback, wait = 150) {
  let timer = 0;
  return (...args) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => callback(...args), wait);
  };
}

export function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/** Anuncia un mensaje efímero. El elemento debe existir en la página. */
export function announce(message, { tone = "info", timeout = 4200 } = {}) {
  const toast = document.querySelector("#toast");
  const text = document.querySelector("#toast-message");
  if (!toast || !text) return;
  window.clearTimeout(announce._timer);
  toast.dataset.tone = tone;
  text.textContent = message;
  toast.hidden = false;
  announce._timer = window.setTimeout(() => {
    toast.hidden = true;
  }, timeout);
}

export function focusWithoutScroll(node) {
  if (!(node instanceof HTMLElement)) return;
  try {
    node.focus({ preventScroll: true });
  } catch {
    node.focus();
  }
}

export function lockScroll(locked) {
  document.documentElement.classList.toggle("is-locked", Boolean(locked));
}
