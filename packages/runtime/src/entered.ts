/**
 * Keeps what the user entered in the server's fields before they were hydrated,
 * or what the browser filled in. Hydration gives a field the value of the app,
 * whose state knows nothing of it. So it is entered again afterwards, with the
 * events that the app listens to.
 *
 * Not for `<details>`: nothing tells what the server sent once it was toggled.
 */

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** `el` as the server sent it: its HTML only has the defaults. The browser corrects some, like a number over `max`. */
function asSent<T extends Element>(el: T): T {
  const template = document.createElement('template');
  template.innerHTML = el.outerHTML;
  return template.content.firstElementChild as T;
}

const withoutReturns = (text: string): string => text.replace(/\r\n?/g, '\n');

const fire = (el: Element, type: string): boolean =>
  el.dispatchEvent(new Event(type, { bubbles: true, composed: type === 'input' }));

function fireBoth(el: Element): void {
  fire(el, 'input');
  fire(el, 'change');
}

/** If the user changed `el`, what does that again. */
function findEntered(el: Field): (() => void) | undefined {
  if (el.localName === 'select') {
    const select = el as HTMLSelectElement;
    const options = [...select.options];
    if (options.every((option) => option.selected === option.defaultSelected)) return;
    const sent = asSent(select).options;
    if (options.every((option, i) => option.selected === sent[i]?.selected)) return;
    const chosen = options.filter((option) => option.selected);
    const values = chosen.map((option) => option.value);
    return () => {
      const now = [...select.options];
      // The app may have other options now.
      const isSame = chosen.every((option) => now.includes(option));
      const isChosen = (option: HTMLOptionElement): boolean =>
        isSame ? chosen.includes(option) : values.includes(option.value);
      if (chosen.length && !now.some(isChosen)) return;
      for (const option of now) {
        if (option.selected !== isChosen(option)) option.selected = isChosen(option);
      }
      fireBoth(select);
    };
  }

  const input = el as HTMLInputElement;
  const { type, value, checked, files } = input;
  if (type === 'checkbox' || type === 'radio') {
    // Another radio button of the group says which one it is now.
    if (checked === input.defaultChecked || (type === 'radio' && !checked)) return;
    return () => {
      if (input.checked === checked) input.checked = !checked;
      input.click();
    };
  }
  if (type === 'file') {
    if (!files?.length) return;
    return () => {
      if (input.files !== files) input.files = files;
      fireBoth(input);
    };
  }
  if (value === input.defaultValue) return;
  if (value === (type === 'textarea' ? withoutReturns(input.defaultValue) : asSent(input).value)) return;
  // The user may still be typing. Some types have no selection.
  const { selectionStart, selectionEnd, selectionDirection } = input;
  return () => {
    if (input.value !== value) {
      input.value = value;
      if (selectionStart !== null) input.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? undefined);
    }
    fireBoth(input);
  };
}

/**
 * Find what was entered in the fields of `container`, before it is hydrated. Returns
 * what enters it again, once that is done and the components are mounted.
 */
export function keepEntered(container: Element): () => void {
  const entered: [el: Field, enter: () => void][] = [];
  for (const el of container.querySelectorAll<Field>('input, textarea, select')) {
    const enter = findEntered(el);
    if (enter) entered.push([el, enter]);
  }
  return () => {
    if (!entered.length) return;
    queueMicrotask(() => {
      for (const [el, enter] of entered) {
        // It may be disabled or read-only now, and then the app decides.
        if (container.contains(el) && !el.disabled && !(el as HTMLInputElement).readOnly) enter();
      }
    });
  };
}
