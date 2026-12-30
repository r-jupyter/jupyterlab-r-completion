import { expect, test } from '@jupyterlab/galata';
import type { IJupyterLabPageFixture } from '@jupyterlab/galata';

/**
 * The extension follows the protocol, not R. These tests run with R and
 * jupyter.completion, in the xeus-r kernel:
 *
 *   COMPLETION_KERNEL=xr jlpm playwright test
 *
 * and, by default, with the Python kernel, which JupyterLab installs, and plays
 * the R package's part with a few lines over `comm`.
 */
const KERNEL = process.env.COMPLETION_KERNEL ?? 'python3';
const isR = KERNEL !== 'python3';

/** A function that stops, with a variable of its own, then reads a name. */
const CODE: Record<string, string> = {
  python3: `
import json, time
from urllib.parse import unquote
from comm import create_comm

def answer(id, method, code, cursor_pos, local):
    code = unquote(code)
    time.sleep(0.2)
    if method == "complete":
        start = code.rfind("(") + 1
        found = [n for n in sorted(local) if n.startswith(code[start:cursor_pos])]
        reply = {"matches": found, "cursor_start": start, "cursor_end": cursor_pos,
                 "metadata": {"_jupyter_types_experimental": [
                     {"text": n, "type": "variable"} for n in found]}}
    else:
        reply = {"data": {"text/plain": "help of " + code}}
    comm.send({"id": id, "reply": reply})

def browser(local):
    global comm
    comm = create_comm(target_name="r-jupyter.completion", data={
        "version": 1, "calls": ["f()"], "prompt": r"^Browse\\[[0-9]+\\]> $",
        "question": 'answer("{id}", "{method}", "{code}", {cursor_pos}, local)'})
    while True:
        line = input("Browse[1]> ")
        if line == "c":
            break
        value = eval(line, globals(), {"local": local, **local})
        if value is not None:
            print(value)
    comm.close()

def f():
    browser({"local_other": 1, "local_thing": 42})
    return input("Name: ")
f()`,
  xr: `
library(jupyter.completion)
f <- function() {
  local_other <- 1
  local_thing <- 42
  browser()
  readline("Name: ")
}
f()`
};

/** The kernel is connected, so that it heard what the page can do. */
const idle = (page: IJupyterLabPageFixture) =>
  page.waitForFunction(() => {
    const panel = window.jupyterapp.shell.currentWidget as any;
    const kernel = panel?.sessionContext?.session?.kernel;
    return kernel?.connectionStatus === 'connected' && kernel.status === 'idle';
  });

/** Runs the code in a notebook, or a console, until it stops. */
async function start(page: IJupyterLabPageFixture, place = 'notebook') {
  const code = CODE[KERNEL].trim();
  if (place === 'notebook') {
    await page.notebook.createNew(undefined, { kernel: KERNEL });
    await idle(page);
    await page.evaluate(async code => {
      const panel = window.jupyterapp.shell.currentWidget as any;
      panel.content.widgets[0].model.sharedModel.setSource(code);
    }, code);
    await page.notebook.selectCells(0);
    await page.keyboard.press('Control+Enter');
  } else {
    await page.evaluate(async name => {
      await window.jupyterapp.commands.execute('console:create', {
        kernelPreference: { name },
        activate: true
      });
    }, KERNEL);
    await expect(page.locator('.jp-CodeConsole-promptCell')).toBeVisible();
    await idle(page);
    await page.evaluate(async code => {
      const panel = window.jupyterapp.shell.currentWidget as any;
      void panel.console.inject(code);
    }, code);
  }
  await expect(prompt(page)).toBeFocused({ timeout: 30000 });
}

/** The box that waits: one that was answered stays for a while. */
const prompt = (page: IJupyterLabPageFixture) =>
  page.locator(
    '.jp-OutputArea-stdin-item:not(.jp-OutputArea-stdin-hiding) .jp-Stdin-input'
  );
const menu = (page: IJupyterLabPageFixture) =>
  page.locator('.jp-r-PromptCompleter');
const option = (page: IJupyterLabPageFixture, name: string) =>
  menu(page).getByRole('option').filter({ hasText: name });
const outputs = (page: IJupyterLabPageFixture) =>
  page.locator('.jp-OutputArea').first();

/** Answers the prompt, and waits for the next one. */
async function answer(page: IJupyterLabPageFixture, text: string) {
  await prompt(page).fill(text);
  await page.keyboard.press('Enter');
  await expect(prompt(page)).toHaveValue('');
  await expect(prompt(page)).toBeFocused();
}

test.describe('the prompt of a debugger', () => {
  for (const place of ['notebook', 'console']) {
    test(`completes the variables of the function, in a ${place}`, async ({
      page
    }) => {
      await start(page, place);
      const item = page.locator('.jp-r-Prompt');
      await expect(item.locator('.jp-OutputPrompt')).toHaveText('Browse[1]>');
      await expect(item.locator('.jp-r-Prompt-calls')).toHaveText('f()');
      await page.keyboard.type('print(local_');
      await page.keyboard.press('Tab');
      await expect(option(page, 'local_other')).toHaveAttribute(
        'aria-selected',
        'true'
      );
      await page.keyboard.press('ArrowDown');
      await expect(option(page, 'local_thing')).toHaveAttribute(
        'aria-selected',
        'true'
      );
      await expect(menu(page).locator('pre')).toContainText(
        isR ? 'local_thing' : 'help of print(local_thing'
      );
      await page.keyboard.press('Enter');
      await expect(menu(page)).toHaveCount(0);
      await expect(prompt(page)).toHaveValue('print(local_thing');
      await expect(prompt(page)).toBeFocused();

      // The questions leave one box, and nothing in the output.
      await expect(prompt(page)).toHaveCount(1);
      await page.keyboard.type(')');
      await page.keyboard.press('Enter');
      await expect(outputs(page)).toContainText('42');
      await expect(outputs(page)).not.toContainText(/answer|local_other/);
      // The answer looks like a cell that ran, and is saved as text.
      const ran = page.locator('.jp-r-PromptAnswer');
      await expect(ran).toHaveCount(1);
      await expect(ran.locator('.jp-OutputPrompt')).toHaveText('Browse[1]>');
      await expect(ran.locator('pre')).toHaveText('print(local_thing)');
      if (place === 'notebook') {
        const saved = await page.evaluate(() => {
          const panel = window.jupyterapp.shell.currentWidget as any;
          return JSON.stringify(panel.content.model.toJSON().cells[0].outputs);
        });
        expect(saved).toContain('Browse[1]>  print(local_thing)');
      }
      await expect(prompt(page)).toHaveCount(1);
    });
  }

  test('an answer typed while the kernel completes is not lost', async ({
    page
  }) => {
    await start(page);
    await prompt(page).fill('print(local_thing)');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(outputs(page)).toContainText('42');
    await expect(prompt(page)).toHaveCount(1);
    await expect(prompt(page)).toHaveValue('');
  });

  test('the prompt of other questions is left alone', async ({ page }) => {
    await start(page);
    await prompt(page).fill('local_');
    await page.keyboard.press('Tab');
    await expect(menu(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toHaveCount(0);
    await answer(page, 'c');
    await expect(page.locator('.jp-Stdin-prompt').last()).toHaveText('Name: ');
    await page.keyboard.type('local_');
    // Tab does what it does in any box.
    await page.keyboard.press('Tab');
    await page.waitForTimeout(500);
    await expect(menu(page)).toHaveCount(0);
    await expect(prompt(page)).toHaveValue('local_');
    await prompt(page).fill('Ada');
    await prompt(page).press('Enter');
    await expect(outputs(page)).toContainText(/Out|'Ada'|"Ada"/);
    await expect(page.locator('.jp-Notebook')).toContainText('[1]:');
  });

  test('a console on the kernel of a notebook does not disturb it', async ({
    page
  }) => {
    await page.notebook.createNew(undefined, { kernel: KERNEL });
    await idle(page);
    await page.evaluate(async code => {
      const { commands, shell } = window.jupyterapp;
      const panel = shell.currentWidget as any;
      await commands.execute('notebook:create-console');
      panel.content.widgets[0].model.sharedModel.setSource(code);
      shell.activateById(panel.id);
    }, CODE[KERNEL].trim());
    await page.notebook.selectCells(0);
    await page.keyboard.press('Control+Enter');
    await expect(prompt(page)).toBeFocused({ timeout: 30000 });
    await page.keyboard.type('print(local_t');
    await page.keyboard.press('Tab');
    await expect(option(page, 'local_thing')).toBeVisible();
  });
});
