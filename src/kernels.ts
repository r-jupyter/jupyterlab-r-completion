import type { ISessionContext } from '@jupyterlab/apputils';
import type { Kernel, KernelMessage } from '@jupyterlab/services';

import type { IPrompt } from './protocol';
import { COMM_TARGET, parseCalls, parsePrompt } from './protocol';

/** Where a kernel is stopped. */
export interface IStop {
  prompt: IPrompt;
  /** The functions that led there, the outermost first. */
  calls: string[];
  /** Called with what the kernel sends. */
  onMessage: ((data: unknown) => void) | null;
}

/**
 * Follows kernels: which are stopped at a prompt where the frontend can ask, and
 * the prompt that each waits at. By kernel, as a page can have several connections to
 * one, of which one handles comms.
 */
export class Kernels {
  /** @param changed Called when a kernel stops, or goes elsewhere. */
  constructor(private _changed: () => void) {}

  /** Follows the kernel of a session, and those that replace it. */
  watch(context: ISessionContext): void {
    this._follow(context.session?.kernel);
    context.kernelChanged.connect((_, { newValue }) => this._follow(newValue));
  }

  /** Where the kernel is stopped, or `null`. */
  stop(kernel: string): IStop | null {
    return this._stops.get(kernel) ?? null;
  }

  /**
   * The header of the prompt that the kernel waits at, or `null`: JupyterLab still
   * shows a prompt for a while once it is answered.
   */
  waiting(
    kernel: string
  ): KernelMessage.IInputReplyMsg['parent_header'] | null {
    return this._headers.get(kernel) ?? null;
  }

  private _follow(kernel: Kernel.IKernelConnection | null | undefined): void {
    if (!kernel || this._followed.has(kernel)) {
      return;
    }
    this._followed.add(kernel);
    const { id } = kernel;

    kernel.anyMessage.connect((_, { msg, direction }) => {
      if (direction === 'recv' && msg.header.msg_type === 'input_request') {
        this._headers.set(
          id,
          msg.header as KernelMessage.IInputReplyMsg['parent_header']
        );
      } else if (
        direction === 'send' &&
        msg.header.msg_type === 'input_reply'
      ) {
        this._headers.delete(id);
      }
    });
    kernel.statusChanged.connect((_, status) => {
      if (['restarting', 'autorestarting', 'dead'].includes(status)) {
        this._stops.delete(id);
        this._headers.delete(id);
      }
    });

    if (!kernel.handleComms) {
      return;
    }
    kernel.registerCommTarget(COMM_TARGET, (comm, msg) => {
      const prompt = parsePrompt(msg.content.data);
      if (!prompt) {
        return;
      }
      const stop: IStop = {
        prompt,
        calls: parseCalls(msg.content.data) ?? [],
        onMessage: null
      };
      this._stops.set(id, stop);
      this._changed();
      comm.onMsg = msg => {
        const { data } = msg.content;
        const calls = parseCalls(data);
        if (calls) {
          stop.calls = calls;
          this._changed();
        }
        stop.onMessage?.(data);
      };
      comm.onClose = () => {
        if (this._stops.get(id) === stop) {
          this._stops.delete(id);
        }
      };
    });
  }

  private _followed = new WeakSet<Kernel.IKernelConnection>();
  private _stops = new Map<string, IStop>();
  private _headers = new Map<
    string,
    KernelMessage.IInputReplyMsg['parent_header']
  >();
}
