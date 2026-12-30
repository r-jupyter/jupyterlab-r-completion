# The prompt completion protocol

Version 1. How a frontend completes code at the prompt of a debugger, while the
kernel runs a cell. This document is the contract between kernels and the
frontends that implement it, starting with this JupyterLab extension. They are
released separately.

The R package [jupyter.completion](https://github.com/r-jupyter/jupyter.completion)
speaks it, and so does a Python notebook with a few lines over `comm` (see the tests
in `ui-tests/`).

## Why

A kernel that waits for the reply to an `input_request` doesn't read the shell
channel: a `complete_request` is answered once the cell has run. But at the prompt of a
debugger:

- the reply is code, that the kernel evaluates where the program stopped;
- the messages that this code sends reach the frontend;
- then the kernel prompts again.

So the frontend asks with code, as a reply to the prompt.

## The kernel stops

When it stops at such a prompt, the kernel opens a
[comm](https://jupyter-client.readthedocs.io/en/latest/messaging.html#custom-messages)
to the target `r-jupyter.completion`, which the frontend registers, before it sends
the `input_request`:

```json
{
  "version": 1,
  "prompt": "^Browse\\[[0-9]+\\]> $",
  "question": "jupyter.completion:::prompt_answer(\"{id}\", \"{method}\", \"{code}\", {cursor_pos})",
  "max_length": 4000,
  "calls": ["f()"]
}
```

- `prompt` is a regular expression, for JavaScript, of the prompts where the frontend
  can ask. It must not match those of other input requests, such as R's
  `readline()`: the question would be taken for the user's answer.
- `question` is the code that asks, on one line, in ASCII.
- `max_length`, optional, is the most characters that a question can have, once
  written. The frontend doesn't ask a longer one, which the kernel would cut.
- `calls`, optional, are the functions that led where the program stopped, the
  outermost first, such as `["f()", "g()"]`. When the program stops elsewhere while the
  comm is open, the kernel sends `{ "calls": [...] }` on it, before it prompts.

It does so only for frontends that announced `r-jupyter.completion`, with the
[frontend capabilities protocol](https://github.com/r-jupyter/hera/blob/main/PROTOCOL.md).

The comm stays open while the kernel is stopped, through the prompts that follow
questions and what the user types. The kernel closes it when the program goes on. It
opens another the next time.

## A question

The frontend asks only while the comm is open, and an `input_request` whose prompt
matches waits for a reply. It replies with `question`, where it replaces:

- `{id}`: letters and digits, which identify the question;
- `{method}`: `complete` or `inspect`;
- `{code}`: what the user typed, in UTF-8, percent-encoded as by JavaScript's
  `encodeURIComponent()`. It has no quote but `'`, no backslash and no line break;
- `{cursor_pos}`: the position of the cursor in it, in Unicode characters, as in
  Jupyter's messages.

The kernel sends the answer on the comm:

```json
{
  "id": "1",
  "reply": {
    "matches": ["local_thing"],
    "cursor_start": 0,
    "cursor_end": 6,
    "metadata": {}
  }
}
```

`reply` is the content of a
[`complete_reply`](https://jupyter-client.readthedocs.io/en/latest/messaging.html#completion)
or of an
[`inspect_reply`](https://jupyter-client.readthedocs.io/en/latest/messaging.html#introspection),
whose `status` can be left out, or `null` when there is nothing to say. As in IPython's,
the types of completions can be in `metadata._jupyter_types_experimental`.

The kernel then prompts again. The answer and the prompt are on two channels, and
come in any order.

- **A question leaves nothing behind:** no output, no variable, and the debugger does
  the same as if it hadn't been asked.
- **The user sees one prompt.** The frontend doesn't show the one that follows a
  question: what the user types answers it.
- **One question at a time.** What the user answers meanwhile waits for the next
  prompt.

## Versions

A frontend ignores a comm with a version that it doesn't speak. Fields a side
doesn't know are ignored, so adding an optional field doesn't need a new version. A
change that an older side would misunderstand does.
