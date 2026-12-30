import { dress } from '../dress';

const show = (more = '') => {
  document.body.innerHTML =
    `<div class="jp-OutputArea-stdin-item ${more}"><div class="jp-OutputPrompt"></div>` +
    '<div class="jp-Stdin"><pre class="jp-Stdin-prompt">Browse[1]> ' +
    '<input class="jp-Stdin-input"></pre></div></div>';
  return document.querySelector('input')!;
};
const calls = () =>
  Array.from(document.querySelectorAll('li')).map(item => item.textContent);

it('puts the prompt on the side, and the calls above', () => {
  const input = show();
  dress(input, 'Browse[1]> ', ['f()', '<b>()']);
  expect(document.querySelector('.jp-OutputPrompt')!.textContent).toBe(
    'Browse[1]>'
  );
  expect(calls()).toEqual(['f()', '<b>()']);

  // R moved.
  dress(input, 'Browse[1]> ', ['f()']);
  expect(calls()).toEqual(['f()']);
  dress(input, 'Browse[1]> ', []);
  expect(document.querySelector('ol')).toBeNull();
});

it('leaves a prompt that was answered', () => {
  dress(show('jp-OutputArea-stdin-hiding'), 'Browse[1]> ', ['f()']);
  expect(calls()).toEqual([]);
});

it('dresses the answers to the prompt, and nothing else', async () => {
  const input = show();
  const area = document.createElement('div');
  area.className = 'jp-OutputArea';
  area.append(...Array.from(document.body.children));
  document.body.append(area);
  dress(input, 'Browse[1]> ', []);
  dress(input, 'Browse[2]> ', []);

  const texts = [
    'Browse[1]>  nrow(x)\n',
    'Browse[2]>  \n',
    '[1] 150\n',
    'Browse[1]>  printed\nby R\n',
    'Name:  Browse[1]>  \n'
  ];
  for (const text of texts) {
    const item = document.createElement('div');
    item.className = 'jp-OutputArea-child';
    item.innerHTML =
      '<div class="jp-OutputPrompt"></div>' +
      '<div class="jp-RenderedText"><pre></pre></div>';
    item.querySelector('pre')!.textContent = text;
    area.append(item);
  }
  // Mutation observers are told in a microtask.
  await Promise.resolve();
  const found = Array.from(area.querySelectorAll('.jp-OutputArea-child'));
  expect(
    found.map(item => [
      item.querySelector('.jp-OutputPrompt')!.textContent,
      item.querySelector('pre')!.textContent
    ])
  ).toEqual([
    ['Browse[1]>', 'nrow(x)\n'],
    ['Browse[2]>', '\n'],
    ['', texts[2]],
    ['', texts[3]],
    ['', texts[4]]
  ]);
});
