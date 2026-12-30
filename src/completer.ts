import { Menu } from './menu';
import type { ICompletions, IItem, Method } from './protocol';
import { parseCompletions, parseInspection } from './protocol';

/** Asks the kernel about the code at a prompt. */
export type Ask = (
  method: Method,
  code: string,
  cursor: number
) => Promise<unknown>;

/** The box of a prompt, in an output. */
export const PROMPT = '.jp-OutputArea .jp-Stdin input.jp-Stdin-input';

/** Long enough to go through completions without asking about each. */
const DELAY = 100;

/**
 * Completes code in the prompts of outputs: Tab for completions, and Shift + Tab for
 * help.
 *
 * @param root The page.
 * @param find How to ask about what is in this prompt, or `null` when the kernel
 * can't be asked there. The keys then do what they always do.
 */
export function completePrompts(
  root: Document,
  find: (input: HTMLInputElement) => Ask | null
): void {
  let open: Completer | null = null;
  const close = () => {
    open?.close();
    open = null;
  };

  const onKeydown = (event: KeyboardEvent) => {
    const input = event.target;
    if (
      event.isComposing ||
      !(input instanceof HTMLInputElement) ||
      !input.matches(PROMPT)
    ) {
      return;
    }
    let handled = false;
    if (open?.input === input) {
      handled = open.onKey(event);
      if (open.closed) {
        open = null;
      }
    }
    const { altKey, ctrlKey, key, metaKey, shiftKey } = event;
    if (!handled && key === 'Tab' && !altKey && !ctrlKey && !metaKey) {
      const ask = input.type === 'password' ? null : find(input);
      if (ask) {
        close();
        open = new Completer(input, ask);
        void (shiftKey ? open.inspect() : open.complete());
        handled = true;
      }
    }
    if (handled) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };

  // Before the prompt's own listener, for which the arrows go through history.
  root.addEventListener('keydown', onKeydown, true);
  root.addEventListener(
    'input',
    event => {
      if (event.target === open?.input) {
        open?.onInput();
      }
    },
    true
  );
  root.addEventListener(
    'focusout',
    event => {
      if (event.target === open?.input) {
        close();
      }
    },
    true
  );
  // A console scrolls by itself when something shows in it.
  root.addEventListener(
    'scroll',
    event => {
      if (!(event.target instanceof Node && open?.contains(event.target))) {
        open?.follow();
      }
    },
    true
  );
}

/** One completion of a prompt, from the key to the choice. */
class Completer {
  constructor(
    readonly input: HTMLInputElement,
    private _ask: Ask
  ) {
    this._menu = new Menu(
      input,
      item => {
        this._accept(item);
        this.close();
      },
      item => this._describe(item)
    );
  }

  get closed(): boolean {
    return this._closed;
  }

  contains(node: Node): boolean {
    return this._menu.node.contains(node);
  }

  /** Stays next to the prompt. */
  follow(): void {
    this._menu.place();
  }

  async complete(): Promise<void> {
    const { code, cursor } = this._state();
    const found = parseCompletions(
      await this._ask('complete', code, cursor),
      code
    );
    if (this._closed) {
      return;
    }
    // The user went on typing.
    this._found = found;
    if (
      !found ||
      this.input.value.slice(0, found.start) !== code.slice(0, found.start)
    ) {
      this.close();
      return;
    }
    this._rest = code.slice(found.end);
    this._filter();
  }

  async inspect(): Promise<void> {
    const { code, cursor } = this._state();
    const text = parseInspection(await this._ask('inspect', code, cursor));
    if (this._closed || text === null || this.input.value !== code) {
      this.close();
      return;
    }
    this._menu.setItems([]);
    this._menu.show();
    this._menu.setHelp(text);
  }

  /** Whether the key was for this. */
  onKey(event: KeyboardEvent): boolean {
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) {
      return false;
    }
    if (event.key === 'Escape') {
      this.close();
      return true;
    }
    const plain = !event.altKey && !event.ctrlKey && !event.metaKey;
    if (!plain || event.shiftKey || !this._menu.item) {
      // Enter answers the prompt, for example.
      if (event.key === 'Enter' || event.key === 'Tab') {
        this.close();
      }
      return false;
    }
    switch (event.key) {
      case 'ArrowDown':
        this._menu.move(1);
        return true;
      case 'ArrowUp':
        this._menu.move(-1);
        return true;
      case 'Enter':
      case 'Tab':
        this._accept(this._menu.item);
        this.close();
        return true;
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'Home':
      case 'End':
        this.close();
    }
    return false;
  }

  onInput(): void {
    if (this._found) {
      this._filter();
    } else if (this._menu.node.isConnected) {
      // Help, about what was there.
      this.close();
    }
  }

  close(): void {
    this._closed = true;
    clearTimeout(this._timer);
    this._menu.close();
  }

  private _state() {
    const { selectionStart, value } = this.input;
    return { code: value, cursor: selectionStart ?? value.length };
  }

  /** What the user typed of the completion, or `null` if the code changed. */
  private _typed(): string | null {
    const { start } = this._found!;
    const { code, cursor } = this._state();
    return cursor >= start && code.slice(cursor) === this._rest
      ? code.slice(start, cursor)
      : null;
  }

  /** Shows the completions of what is typed now. */
  private _filter(): void {
    const typed = this._typed()?.toLowerCase();
    const items =
      typed === undefined
        ? []
        : this._found!.items.filter(item =>
            item.text.toLowerCase().startsWith(typed)
          );
    if (items.length === 0) {
      this.close();
      return;
    }
    this._menu.show();
    this._menu.setItems(items);
  }

  private _insert(item: IItem): { code: string; cursor: number } {
    const before = this.input.value.slice(0, this._found!.start) + item.text;
    return { code: before + this._rest, cursor: before.length };
  }

  private _accept(item: IItem): void {
    const { code, cursor } = this._insert(item);
    this.input.value = code;
    this.input.setSelectionRange(cursor, cursor);
  }

  /** Shows the help of a completion: of the code, if it was there. */
  private _describe(item: IItem): void {
    clearTimeout(this._timer);
    this._timer = setTimeout(async () => {
      const { code, cursor } = this._insert(item);
      const text = parseInspection(await this._ask('inspect', code, cursor));
      if (!this._closed && this._menu.item === item) {
        this._menu.setHelp(text);
      }
    }, DELAY);
  }

  private _closed = false;
  private _found: ICompletions | null = null;
  private _menu: Menu;
  private _rest = '';
  private _timer: ReturnType<typeof setTimeout> | undefined;
}
