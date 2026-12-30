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
  const area = item.closest('.jp-OutputArea');
  if (area) {
    followAnswers(area, prompt);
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

/** The output of an answer, once it is dressed. */
const ANSWER = 'jp-r-PromptAnswer';

/** The prompts that each output area had. */
const areas = new WeakMap<Element, Set<string>>();

/**
 * Makes the answers to a prompt look like it, as cells that ran. JupyterLab writes
 * them as text outputs, `Browse[1]>  x`, which nothing tells from others but the
 * prompt. The page changes, and not the output's model: what is saved is the text.
 */
function followAnswers(area: Element, prompt: string): void {
  const known = areas.get(area);
  if (known) {
    known.add(prompt);
    return;
  }
  const prompts = new Set([prompt]);
  areas.set(area, prompts);
  new MutationObserver(() => {
    area
      .querySelectorAll(`.jp-OutputArea-child:not(.${ANSWER})`)
      .forEach(item => dressAnswer(item, prompts));
  }).observe(area, { childList: true, subtree: true });
}

function dressAnswer(item: Element, prompts: Set<string>): void {
  const side = item.querySelector('.jp-OutputPrompt');
  const text = item.querySelector('.jp-RenderedText pre');
  const first = text?.firstChild;
  if (!side || !text || !(first instanceof Text)) {
    return;
  }
  for (const prompt of prompts) {
    // JupyterLab writes a space between the prompt and the answer.
    const start = `${prompt} `;
    if (
      first.data.startsWith(start) &&
      !/\n./s.test(text.textContent ?? '')
    ) {
      item.classList.add(ANSWER);
      side.textContent = prompt.trim();
      first.data = first.data.slice(start.length);
      return;
    }
  }
}
