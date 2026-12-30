/** The item of the output that has the prompt, once it is dressed. */
const CLASS = 'jp-r-Prompt';

/**
 * Makes the prompt of a debugger look like a cell: what the kernel prompts is on the
 * side, as the number of a cell, and the functions that led there are above.
 *
 * JupyterLab's own prompt is still there, hidden: it says what the prompt is.
 */
export function dress(
  input: HTMLInputElement,
  prompt: string,
  calls: string[]
): void {
  const item = input.closest('.jp-OutputArea-stdin-item');
  const side = item?.querySelector('.jp-OutputPrompt');
  const box = input.closest('.jp-Stdin');
  // Once it is answered, it is only there for a while.
  if (!item || !side || !box || item.matches('.jp-OutputArea-stdin-hiding')) {
    return;
  }
  item.classList.add(CLASS);
  side.textContent = prompt.trim();
  input.setAttribute('aria-label', prompt.trim());

  box.querySelector(`.${CLASS}-calls`)?.remove();
  if (calls.length > 0) {
    const list = document.createElement('ol');
    list.className = `${CLASS}-calls`;
    list.setAttribute('aria-label', 'Calls');
    list.append(
      ...calls.map(call => {
        const item = document.createElement('li');
        item.textContent = call;
        return item;
      })
    );
    box.prepend(list);
  }
}
