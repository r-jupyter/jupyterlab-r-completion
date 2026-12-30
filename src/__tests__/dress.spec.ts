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
