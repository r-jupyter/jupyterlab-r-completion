import type {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import type { CodeCell } from '@jupyterlab/cells';
import { IConsoleTracker } from '@jupyterlab/console';
import { INotebookTracker } from '@jupyterlab/notebook';

import { CapabilityAnnouncer } from './capabilities';
import type { Ask } from './completer';
import { PROMPT, completePrompts } from './completer';
import type { IPromptFuture } from './conversation';
import { Conversation } from './conversation';
import { dress } from './dress';
import { Kernels } from './kernels';
import { COMM_TARGET, PROTOCOL_VERSIONS } from './protocol';

const plugin: JupyterFrontEndPlugin<void> = {
  id: '@r-jupyter/jupyterlab-completion:plugin',
  description: 'Completes code at the prompt of a debugger',
  autoStart: true,
  optional: [INotebookTracker, IConsoleTracker],
  activate: (
    _: JupyterFrontEnd,
    notebooks: INotebookTracker | null,
    consoles: IConsoleTracker | null
  ) => {
    const announcer = new CapabilityAnnouncer({
      [COMM_TARGET]: { protocols: PROTOCOL_VERSIONS }
    });
    const kernels = new Kernels(() => dressAll());
    for (const tracker of [notebooks, consoles]) {
      const follow = ({
        sessionContext
      }: NonNullable<typeof tracker>['currentWidget'] & object) => {
        // The comm target first: the kernel may open a comm as soon as it hears.
        kernels.watch(sessionContext);
        announcer.watch(sessionContext);
      };
      tracker?.forEach(follow);
      tracker?.widgetAdded.connect((_, panel) => follow(panel));
    }

    /** The execution that shows this prompt, and its kernel. */
    const locate = (input: HTMLInputElement) => {
      const inside = (node: HTMLElement) => node.contains(input);
      const notebook = notebooks?.find(({ node }) => inside(node));
      const console = consoles?.find(({ node }) => inside(node));
      const cells = notebook?.content.widgets ?? console?.console.cells;
      const context = (notebook ?? console)?.sessionContext;
      const kernel = context?.session?.kernel?.id;
      for (const cell of cells ?? []) {
        if (cell.model.type === 'code' && inside(cell.node)) {
          const { future } = (cell as CodeCell).outputArea;
          return future && kernel ? { future, kernel } : null;
        }
      }
      return null;
    };

    /** Where the program is stopped, if it is at this prompt. */
    const stopAt = (input: HTMLInputElement) => {
      const place = locate(input);
      const stop = place && kernels.stop(place.kernel);
      const text = input
        .closest('.jp-Stdin')
        ?.querySelector('.jp-Stdin-prompt')?.textContent;
      // Never another prompt, whose answer a question would be.
      return stop && text && stop.prompt.pattern.test(text)
        ? { ...place, stop, text }
        : null;
    };

    // The prompt and what the kernel says of it come in any order.
    const dressOne = (input: HTMLInputElement) => {
      const place = stopAt(input);
      if (place) {
        dress(input, place.text, place.stop.calls);
      }
    };
    const dressAll = () =>
      document.querySelectorAll<HTMLInputElement>(PROMPT).forEach(dressOne);
    // JupyterLab gives the focus to a prompt when it shows it.
    document.addEventListener('focusin', event => {
      if (event.target instanceof Element && event.target.matches(PROMPT)) {
        dressOne(event.target as HTMLInputElement);
      }
    });

    const conversations = new WeakMap<IPromptFuture, Conversation>();

    const find = (input: HTMLInputElement): Ask | null => {
      const place = stopAt(input);
      if (!place) {
        return null;
      }
      const { future, kernel, stop } = place;
      let conversation = conversations.get(future);
      if (!conversation) {
        conversation = new Conversation(future, () => kernels.waiting(kernel));
        conversations.set(future, conversation);
      }
      const talk = conversation;
      stop.onMessage = data => talk.receive(data);
      return (method, code, cursor) =>
        // The user may have answered since.
        kernels.stop(kernel) === stop && input.isConnected
          ? talk.ask(stop.prompt, method, code, cursor)
          : Promise.resolve(null);
    };

    completePrompts(document, find);
  }
};

export default plugin;
