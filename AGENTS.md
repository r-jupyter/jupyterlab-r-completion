# AGENTS.md

Instructions for coding agents and contributors.

## What this is

The JupyterLab extension `@r-jupyter/jupyterlab-completion` (Python package
`jupyterlab_r_completion`): completes code at the prompt of a debugger. The R package
[jupyter.completion](https://github.com/r-jupyter/jupyter.completion) finds the
completions, and speaks the protocol of [PROTOCOL.md](PROTOCOL.md). Created from the
JupyterLab extension template (`.copier-answers.yml`), through jupyterlab-r-run.

- `src/protocol.ts`: the messages, and the code of a question.
- `src/kernels.ts`: which kernels are stopped, and the prompt that each waits at.
- `src/conversation.ts`: asks as replies to the prompt, and keeps from JupyterLab the
  prompt that follows each question.
- `src/completer.ts`: the keys, in JupyterLab's own prompt, with listeners on the page.
- `src/dress.ts`: the look of the prompt, with the calls that led there, and of what
  was answered.
- `src/menu.ts`: the completions and the help.
- `src/capabilities.ts`: tells kernels that the frontend speaks the protocol. The
  same file in all of r-jupyter's extensions.
- `src/index.ts`: the plugin.

## Build and check

With [pixi](https://pixi.sh): `pixi run build`, `pixi run test` (Jest),
`pixi run lint`, and `pixi run ui-test` (Playwright, `ui-tests/`), which runs
with the Python kernel playing the R package's part, or with R through
`COMPLETION_KERNEL=xr` (see `CONTRIBUTING.md`). Releases: `RELEASE.md`.

## Invariants

- A question is sent only while the kernel waits at a prompt that the kernel said it
  can ask at. Anywhere else, it would be the user's answer. JupyterLab shows a prompt
  for a while once it is answered: what is on the page isn't enough to know.
- What the user answers is never lost, nor sent twice.
- JupyterLab's prompt is styled, and keeps its history: it isn't replaced, as other
  extensions could do that too. The keys do what they always do in other prompts.
- The focus stays in the prompt.
- What changes in outputs is the page, never their model: what is saved is what the
  kernel and JupyterLab wrote.
- The extension knows nothing of R. The protocol is PROTOCOL.md, here: a change that an
  older side would misunderstand gets a new version (`PROTOCOL_VERSIONS` in
  `src/protocol.ts`), and PROTOCOL.md changes first, with jupyter.completion.
