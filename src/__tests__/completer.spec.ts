import { completePrompts } from '../completer';

const REPLY = {
  matches: ['local_thing', 'local_other', 'lm'],
  cursor_start: 4,
  cursor_end: 5,
  metadata: {}
};

const settle = async () => {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
};

let ask: jest.Mock;
let stock: jest.Mock;
let input: HTMLInputElement;
let can = true;

// Listens to the page once, as the extension does.
completePrompts(document, () => (can ? (ask as any) : null));

beforeEach(() => {
  jest.useFakeTimers();
  can = true;
  ask = jest.fn(async (method: string) =>
    method === 'complete' ? REPLY : { data: { 'text/plain': 'some help' } }
  );
  document.body.innerHTML =
    '<div class="jp-OutputArea"><div class="jp-Stdin">' +
    '<input class="jp-Stdin-input"></div></div><input id="other">';
  input = document.querySelector('.jp-Stdin-input')!;
  // JupyterLab's own keys: Enter answers.
  stock = jest.fn();
  input.addEventListener('keydown', event => stock(event.key));
  input.focus();
});

afterEach(() => {
  input.blur();
  jest.useRealTimers();
});

function type(text: string) {
  input.value = text;
  input.setSelectionRange(text.length, text.length);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function press(key: string, options = {}) {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...options
  });
  (document.activeElement ?? input).dispatchEvent(event);
  await settle();
  return event.defaultPrevented;
}

const menu = () => document.querySelector('.jp-r-PromptCompleter');
const rows = () =>
  Array.from(menu()?.querySelectorAll('li code') ?? []).map(
    row => row.textContent
  );
const help = () =>
  menu()?.querySelector<HTMLElement>('.jp-r-PromptCompleter-help');

it('completes with Tab, and Enter chooses', async () => {
  type('sum(l');
  expect(await press('Tab')).toBe(true);
  expect(ask).toHaveBeenCalledWith('complete', 'sum(l', 5);
  expect(rows()).toEqual(['local_thing', 'local_other', 'lm']);
  await press('ArrowDown');
  await press('Enter');
  expect(input.value).toBe('sum(local_other');
  expect(menu()).toBeNull();
  expect(stock).not.toHaveBeenCalled();
  await press('Enter');
  expect(stock).toHaveBeenCalledWith('Enter');
});

it('keeps what follows the cursor', async () => {
  type('sum(l, 1)');
  input.setSelectionRange(5, 5);
  await press('Tab');
  await press('Tab');
  expect(input.value).toBe('sum(local_thing, 1)');
  expect(input.selectionStart).toBe(15);
});

it('follows what is typed, without asking again', async () => {
  type('sum(l');
  await press('Tab');
  type('sum(LOC');
  expect(rows()).toEqual(['local_thing', 'local_other']);
  type('sum(l');
  expect(rows().length).toBe(3);
  type('sum(lz');
  expect(menu()).toBeNull();
  expect(ask).toHaveBeenCalledTimes(1);
});

it('shows completions of what was typed while the kernel answered', async () => {
  let answer: (reply: unknown) => void = () => undefined;
  ask.mockImplementationOnce(() => new Promise(resolve => (answer = resolve)));
  type('sum(l');
  await press('Tab');
  type('sum(lm');
  answer(REPLY);
  await settle();
  expect(rows()).toEqual(['lm']);
});

it('shows the help of the selected completion, once it stays', async () => {
  type('sum(l');
  await press('Tab');
  await press('ArrowDown');
  expect(help()!.hidden).toBe(true);
  jest.runAllTimers();
  await settle();
  expect(ask).toHaveBeenCalledTimes(2);
  expect(ask).toHaveBeenLastCalledWith('inspect', 'sum(local_other', 15);
  expect(help()!.textContent).toBe('some help');
  expect(help()!.hidden).toBe(false);
});

it('shows help with Shift + Tab, until something is typed', async () => {
  type('sum(');
  expect(await press('Tab', { shiftKey: true })).toBe(true);
  expect(help()!.textContent).toBe('some help');
  type('sum(1');
  expect(menu()).toBeNull();
});

it('Escape and leaving the prompt close it', async () => {
  type('sum(l');
  await press('Tab');
  expect(await press('Escape')).toBe(true);
  expect(menu()).toBeNull();
  await press('Tab');
  expect(menu()).not.toBeNull();
  input.blur();
  expect(menu()).toBeNull();
});

it('Enter closes help, and answers', async () => {
  type('sum(');
  await press('Tab', { shiftKey: true });
  expect(await press('Enter')).toBe(false);
  expect(stock).toHaveBeenCalledWith('Enter');
  expect(menu()).toBeNull();
});

it('leaves other prompts and other boxes alone', async () => {
  can = false;
  type('sum(l');
  expect(await press('Tab')).toBe(false);
  can = true;
  input.type = 'password';
  expect(await press('Tab')).toBe(false);
  document.querySelector<HTMLInputElement>('#other')!.focus();
  expect(await press('Tab')).toBe(false);
  expect(ask).not.toHaveBeenCalled();
});

it('shows nothing when there is nothing', async () => {
  ask.mockResolvedValue(null);
  type('sum(l');
  await press('Tab');
  await press('Tab', { shiftKey: true });
  expect(menu()).toBeNull();
});
