import {
  fromCodePoints,
  parseAnswer,
  parseCalls,
  parseCompletions,
  parseInspection,
  parsePrompt,
  toCodePoints,
  writeQuestion
} from '../protocol';

describe('parsePrompt', () => {
  const data = {
    version: 1,
    prompt: '^Browse\\[[0-9]+\\]> $',
    question: 'q()'
  };

  it('reads what the kernel says', () => {
    const prompt = parsePrompt(data)!;
    expect(prompt.question).toBe('q()');
    expect(prompt.pattern.test('Browse[2]> ')).toBe(true);
    expect(prompt.pattern.test('Name: ')).toBe(false);
    expect(prompt.maxLength).toBe(Infinity);
    expect(parsePrompt({ ...data, max_length: 9 })!.maxLength).toBe(9);
    expect(parseCalls(data)).toBeNull();
    expect(parseCalls({ calls: ['f()', 1] })).toEqual(['f()']);
  });

  it.each([
    null,
    'text',
    { ...data, version: 2 },
    { ...data, prompt: '(' },
    { ...data, question: undefined }
  ])('leaves what it does not understand: %j', data => {
    expect(parsePrompt(data)).toBeNull();
  });
});

describe('writeQuestion', () => {
  it('encodes the code, which can have anything', () => {
    const code = 'x <- "é😀\\{id}"; y%%2';
    const question = writeQuestion(
      'ask("{id}", "{method}", "{code}", {cursor_pos})',
      '7',
      'complete',
      code,
      code.length
    );
    const [, encoded] = question.match(
      /^ask\("7", "complete", "([^"\\{}]*)", 20\)$/
    )!;
    expect(decodeURIComponent(encoded)).toBe(code);
  });
});

describe('answers', () => {
  it('have the id of their question', () => {
    expect(parseAnswer({ id: '1', reply: { a: 1 } })).toEqual({
      id: '1',
      reply: { a: 1 }
    });
    expect(parseAnswer({ id: '1' })).toEqual({ id: '1', reply: null });
    expect(parseAnswer({ reply: {} })).toBeNull();
  });

  it('have completions, with their types', () => {
    const reply = {
      matches: ['cyl', 'cut'],
      cursor_start: 3,
      cursor_end: 4,
      metadata: {
        _jupyter_types_experimental: [{ text: 'cyl', type: 'column' }]
      }
    };
    expect(parseCompletions(reply, '😀x$c')).toEqual({
      items: [
        { text: 'cyl', type: 'column' },
        { text: 'cut', type: '' }
      ],
      start: 4,
      end: 5
    });
    expect(
      parseCompletions({ ...reply, matches: 'cyl' }, 'x$c')!.items
    ).toEqual([{ text: 'cyl', type: 'column' }]);
    expect(parseCompletions(null, '')).toBeNull();
    expect(parseCompletions({ matches: [] }, '')).toBeNull();
  });

  it('have help, as text', () => {
    expect(parseInspection({ data: { 'text/plain': 'help' } })).toBe('help');
    expect(parseInspection({ data: {} })).toBeNull();
    expect(parseInspection(null)).toBeNull();
  });
});

it('positions count characters for Jupyter', () => {
  expect(toCodePoints('a😀b', 3)).toBe(2);
  expect(fromCodePoints('a😀b', 2)).toBe(3);
  expect(fromCodePoints('ab', 9)).toBe(2);
});
