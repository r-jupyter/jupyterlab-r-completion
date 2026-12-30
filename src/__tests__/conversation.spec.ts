import { Conversation } from '../conversation';

/** A kernel that waits at a prompt, and JupyterLab, which shows its prompts. */
function stopped() {
  const shown: string[] = [];
  const sent: { value: string; parent: string }[] = [];
  let count = 0;
  let waiting: any = null;
  const future: any = {
    onStdin: (msg: any) => shown.push(msg.header.msg_id),
    sendInputReply: (content: any, parent: any) => {
      sent.push({ value: content.value, parent: parent.msg_id });
      waiting = null;
    }
  };
  const prompt = () => {
    waiting = { msg_id: `prompt-${++count}`, msg_type: 'input_request' };
    future.onStdin({ header: waiting });
  };
  prompt();
  const conversation = new Conversation(future, () => waiting);
  const ask = (code: string) =>
    conversation.ask(
      { pattern: /x/, question: '{method} {code}', maxLength: 20 },
      'complete',
      code,
      code.length
    );
  /** What the user types in the box, which knows the first prompt only. */
  const answer = (value: string) =>
    future.sendInputReply({ status: 'ok', value }, { msg_id: 'prompt-1' });
  return { answer, ask, conversation, prompt, sent, shown };
}

describe('Conversation', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('asks as an answer to the prompt, and keeps the next prompt', async () => {
    const { answer, ask, conversation, prompt, sent, shown } = stopped();
    const reply = ask('a');
    expect(sent).toEqual([{ value: 'complete a', parent: 'prompt-1' }]);
    conversation.receive({ id: '1', reply: 'found' });
    prompt();
    expect(await reply).toBe('found');
    expect(shown).toEqual(['prompt-1']);

    // The box answers the prompt that followed.
    answer('n');
    expect(sent[1]).toEqual({ value: 'n', parent: 'prompt-2' });
    prompt();
    expect(shown).toEqual(['prompt-1', 'prompt-3']);
  });

  it('takes an answer that comes after the prompt', async () => {
    const { ask, conversation, prompt } = stopped();
    const reply = ask('a');
    prompt();
    conversation.receive({ id: '1', reply: 'late' });
    expect(await reply).toBe('late');
  });

  it('does without an answer', async () => {
    const { ask, prompt } = stopped();
    const reply = ask('a');
    prompt();
    jest.runAllTimers();
    expect(await reply).toBeNull();
  });

  it('holds what the user answers while the kernel works', async () => {
    const { answer, ask, prompt, sent, shown } = stopped();
    void ask('a');
    const next = ask('b');
    answer('c');
    expect(await next).toBeNull();
    expect(await ask('d')).toBeNull();
    expect(sent.length).toBe(1);
    prompt();
    expect(sent[1]).toEqual({ value: 'c', parent: 'prompt-2' });
    expect(shown).toEqual(['prompt-1']);
    prompt();
    expect(shown).toEqual(['prompt-1', 'prompt-3']);
  });

  it('asks one question at a time, and only the last that waits', async () => {
    const { ask, prompt, sent } = stopped();
    void ask('a');
    const dropped = ask('b');
    void ask('c');
    expect(await dropped).toBeNull();
    prompt();
    expect(sent.map(({ value }) => value)).toEqual([
      'complete a',
      'complete c'
    ]);
  });

  it('asks nothing once the prompt is answered', async () => {
    const { answer, ask, sent } = stopped();
    answer('c');
    expect(await ask('a')).toBeNull();
    expect(sent.length).toBe(1);
  });

  it('asks nothing that the kernel would cut', async () => {
    const { ask, sent } = stopped();
    expect(await ask('a'.repeat(12))).toBeNull();
    void ask('a'.repeat(11));
    expect(sent.length).toBe(1);
  });
});
