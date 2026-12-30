/**
 * The messages of the protocol (PROTOCOL.md), and what is made of them.
 */

/** The comm target the frontend registers, and the versions it speaks. */
export const COMM_TARGET = 'r-jupyter.completion';
export const PROTOCOL_VERSIONS = [1];

/** What the kernel says when the user's code stops at a prompt. */
export interface IPrompt {
  /** The prompts where the frontend can ask. */
  pattern: RegExp;
  /** The code that asks, with `{id}`, `{method}`, `{code}`, `{cursor_pos}`. */
  question: string;
  /** The most characters that a question can have. */
  maxLength: number;
}

export type Method = 'complete' | 'inspect';

export interface IItem {
  text: string;
  type: string;
}

/** The content of a `complete_reply`, with positions in UTF-16 units. */
export interface ICompletions {
  items: IItem[];
  start: number;
  end: number;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Reads the data of the comm that the kernel opens. */
export function parsePrompt(data: unknown): IPrompt | null {
  if (
    !isObject(data) ||
    !PROTOCOL_VERSIONS.includes(data.version as number) ||
    typeof data.prompt !== 'string' ||
    typeof data.question !== 'string'
  ) {
    return null;
  }
  try {
    return {
      pattern: new RegExp(data.prompt),
      question: data.question,
      maxLength:
        typeof data.max_length === 'number' ? data.max_length : Infinity
    };
  } catch {
    return null;
  }
}

/** The functions that led where the program stopped, if the message has them. */
export function parseCalls(data: unknown): string[] | null {
  return isObject(data) && Array.isArray(data.calls)
    ? data.calls.filter(call => typeof call === 'string')
    : null;
}

/** The code that asks, on one line. */
export function writeQuestion(
  question: string,
  id: string,
  method: Method,
  code: string,
  cursor: number
): string {
  const values: Record<string, string> = {
    id,
    method,
    code: encodeURIComponent(code),
    cursor_pos: String(toCodePoints(code, cursor))
  };
  return question.replace(
    /\{(id|method|code|cursor_pos)\}/g,
    (_, name: string) => values[name]
  );
}

/** Reads an answer: which question it is for, and the reply, if any. */
export function parseAnswer(
  data: unknown
): { id: string; reply: unknown } | null {
  return isObject(data) && typeof data.id === 'string'
    ? { id: data.id, reply: data.reply ?? null }
    : null;
}

/**
 * Reads the content of a `complete_reply`. The types are in the metadata, as
 * IPython sends them.
 */
export function parseCompletions(
  reply: unknown,
  code: string
): ICompletions | null {
  if (
    !isObject(reply) ||
    !Number.isInteger(reply.cursor_start) ||
    !Number.isInteger(reply.cursor_end)
  ) {
    return null;
  }
  // A kernel can write an array of one string as the string.
  const matches =
    typeof reply.matches === 'string' ? [reply.matches] : reply.matches;
  if (!Array.isArray(matches)) {
    return null;
  }
  const metadata = isObject(reply.metadata) ? reply.metadata : {};
  const types = metadata._jupyter_types_experimental;
  const items = matches
    .filter(text => typeof text === 'string')
    .map((text: string, i) => {
      const type = Array.isArray(types) && isObject(types[i]) ? types[i] : {};
      return {
        text,
        type:
          type.text === text && typeof type.type === 'string' ? type.type : ''
      };
    });
  return {
    items,
    start: fromCodePoints(code, reply.cursor_start as number),
    end: fromCodePoints(code, reply.cursor_end as number)
  };
}

/** The text of an `inspect_reply`. */
export function parseInspection(reply: unknown): string | null {
  const data = isObject(reply) && isObject(reply.data) ? reply.data : {};
  const text = data['text/plain'];
  return typeof text === 'string' && text !== '' ? text : null;
}

/** Jupyter counts characters, and JavaScript UTF-16 units. */
export function toCodePoints(text: string, position: number): number {
  return Array.from(text.slice(0, position)).length;
}

export function fromCodePoints(text: string, position: number): number {
  return Array.from(text).slice(0, position).join('').length;
}
