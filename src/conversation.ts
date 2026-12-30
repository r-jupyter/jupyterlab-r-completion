import type { Kernel, KernelMessage } from '@jupyterlab/services';

import type { IPrompt, Method } from './protocol';
import { parseAnswer, writeQuestion } from './protocol';

type InputReply = KernelMessage.IInputReplyMsg['content'];
type Header = KernelMessage.IInputReplyMsg['parent_header'];

/** What a conversation needs of the execution that waits at the prompt. */
export type IPromptFuture = Pick<
  Kernel.IShellFuture,
  'onStdin' | 'sendInputReply'
>;

/** How long an answer can come after the next prompt: another channel. */
const LATE = 1000;

interface IQuestion {
  id: string;
  code: string;
  resolve: (reply: unknown) => void;
}

/**
 * Asks questions to a kernel that waits at a prompt, as answers to that prompt.
 *
 * After each, the kernel prompts again. JupyterLab would show another box: that
 * prompt is kept from it, and the box that is there answers it instead. An answer
 * that the user gives while the kernel works on a question waits for the prompt.
 */
export class Conversation {
  /**
   * @param future The execution that prompts.
   * @param waiting The header of the prompt that the kernel waits at now, or
   * `null` when it was answered.
   */
  constructor(future: IPromptFuture, waiting: () => Header | null) {
    this._prompt = waiting;
    this._send = future.sendInputReply.bind(future);
    const show = future.onStdin;
    future.onStdin = msg => {
      if (this._asked && msg.header.msg_type === 'input_request') {
        this._prompted();
        return;
      }
      return show(msg);
    };
    future.sendInputReply = (content, parent) => {
      if (this._asked) {
        this._held = content;
        this._drop();
      } else {
        // JupyterLab knows the prompt that it shows, not those that followed.
        this._send(content, this._prompt() ?? parent);
      }
    };
  }

  /**
   * Asks a question. `null` when there is no answer: the user answered the prompt
   * first, or asked something else, or the question is too long. One question waits
   * at most: the last.
   */
  ask(
    prompt: IPrompt,
    method: Method,
    code: string,
    cursor: number
  ): Promise<unknown> {
    return new Promise(resolve => {
      const id = String(++this._count);
      this._drop();
      const next = {
        id,
        code: writeQuestion(prompt.question, id, method, code, cursor),
        resolve
      };
      if (next.code.length > prompt.maxLength) {
        resolve(null);
      } else if (this._asked) {
        if (this._held) {
          resolve(null);
        } else {
          this._next = next;
        }
      } else {
        this._start(next);
      }
    });
  }

  /** What the kernel sent on the comm. */
  receive(data: unknown): void {
    const answer = parseAnswer(data);
    if (answer) {
      this._waiting.get(answer.id)?.(answer.reply);
      this._waiting.delete(answer.id);
    }
  }

  private _start(question: IQuestion): void {
    const header = this._prompt();
    if (!header) {
      question.resolve(null);
      return;
    }
    this._asked = question.id;
    this._waiting.set(question.id, question.resolve);
    this._send({ status: 'ok', value: question.code }, header);
  }

  /** The kernel is back at the prompt. */
  private _prompted(): void {
    const id = this._asked!;
    this._asked = null;
    setTimeout(() => this.receive({ id }), LATE);

    if (this._held) {
      const held = this._held;
      this._held = null;
      this._send(held, this._prompt()!);
    } else if (this._next) {
      const next = this._next;
      this._next = null;
      this._start(next);
    }
  }

  private _drop(): void {
    this._next?.resolve(null);
    this._next = null;
  }

  private _prompt: () => Header | null;
  private _send: IPromptFuture['sendInputReply'];
  /** The question the kernel works on. */
  private _asked: string | null = null;
  /** The question to ask after it. */
  private _next: IQuestion | null = null;
  /** The user's answer to the prompt, given meanwhile. */
  private _held: InputReply | null = null;
  private _waiting = new Map<string, (reply: unknown) => void>();
  private _count = 0;
}
