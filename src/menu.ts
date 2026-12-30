import type { IItem } from './protocol';

let count = 0;

/**
 * What shows below the prompt: completions, with the help of the selected one, or
 * help alone. It never has the focus, which stays in the prompt.
 */
export class Menu {
  /**
   * @param input The prompt.
   * @param accept Called with the completion that is clicked.
   * @param selected Called with the completion that is selected, to show its help.
   */
  constructor(
    input: HTMLInputElement,
    accept: (item: IItem) => void,
    selected: (item: IItem) => void
  ) {
    this._input = input;
    this._selected = selected;

    this.node = document.createElement('div');
    this.node.className = 'jp-r-PromptCompleter';
    this._list = document.createElement('ul');
    this._list.id = `jp-r-PromptCompleter-${++count}`;
    this._list.className = 'jp-r-PromptCompleter-list';
    this._list.setAttribute('role', 'listbox');
    this._help = document.createElement('pre');
    this._help.className = 'jp-r-PromptCompleter-help';
    this.node.append(this._list, this._help);

    // A click doesn't take the focus of the prompt, which would close this.
    this.node.addEventListener('mousedown', event => event.preventDefault());
    this._list.addEventListener('click', event => {
      const row = (event.target as Element).closest('li');
      const index = row ? Array.from(this._list.children).indexOf(row) : -1;
      if (index >= 0) {
        accept(this._items[index]);
      }
    });
  }

  readonly node: HTMLElement;

  get item(): IItem | null {
    return this._items[this._index] ?? null;
  }

  /** Shows completions, and selects the first. */
  setItems(items: IItem[]): void {
    this._items = items;
    this._list.replaceChildren(
      ...items.map((item, i) => {
        const row = document.createElement('li');
        row.id = `${this._list.id}-${i}`;
        row.setAttribute('role', 'option');
        const text = document.createElement('code');
        text.textContent = item.text;
        const type = document.createElement('span');
        type.textContent = item.type;
        row.append(text, type);
        return row;
      })
    );
    this._list.hidden = items.length === 0;
    this._input.setAttribute('aria-controls', this._list.id);
    this.select(0);
  }

  /** Selects a completion, from the other end past the last. */
  select(index: number): void {
    const { length } = this._items;
    if (length === 0) {
      return;
    }
    this._list.children[this._index]?.removeAttribute('aria-selected');
    this._index = (index + length) % length;
    const row = this._list.children[this._index];
    row.setAttribute('aria-selected', 'true');
    row.scrollIntoView?.({ block: 'nearest' });
    this._input.setAttribute('aria-activedescendant', row.id);
    this.setHelp(null);
    this._selected(this._items[this._index]);
  }

  move(by: number): void {
    this.select(this._index + by);
  }

  setHelp(text: string | null): void {
    this._help.textContent = text;
    this._help.hidden = text === null;
    this.place();
  }

  show(): void {
    document.body.append(this.node);
    this.place();
  }

  close(): void {
    this.node.remove();
    this._input.removeAttribute('aria-controls');
    this._input.removeAttribute('aria-activedescendant');
  }

  /** Below the prompt, or above when there is more room there. */
  place(): void {
    if (!this.node.isConnected) {
      return;
    }
    const { style } = this.node;
    const box = this._input.getBoundingClientRect();
    const below = window.innerHeight - box.bottom;
    const above = below < this.node.offsetHeight && box.top > below;
    style.left = `${Math.max(0, Math.min(box.left, window.innerWidth - this.node.offsetWidth))}px`;
    style.top = above ? '' : `${box.bottom}px`;
    style.bottom = above ? `${window.innerHeight - box.top}px` : '';
  }

  private _input: HTMLInputElement;
  private _selected: (item: IItem) => void;
  private _list: HTMLUListElement;
  private _help: HTMLPreElement;
  private _items: IItem[] = [];
  private _index = 0;
}
