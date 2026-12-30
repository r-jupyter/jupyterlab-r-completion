# jupyterlab-r-completion

A JupyterLab extension that completes code at the prompt of `browser()`, R's
debugger, in the [xeus-r](https://github.com/jupyter-xeus/xeus-r) kernel.

> [!NOTE]
> An experiment, discussed in
> [r-jupyter/roadmap#30](https://github.com/r-jupyter/roadmap/issues/30).

## Use

With the R package
[jupyter.completion](https://github.com/r-jupyter/jupyter.completion):

```r
library(jupyter.completion)

f <- function(flowers) {
  local_thing <- transform(flowers, ratio = Sepal.Length / Sepal.Width)
  browser()
  summary(local_thing)
}
f(iris)
```

R stops, and asks what to do. At its prompt:

- <kbd>Tab</kbd> completes the variables of the function, and what they hold, such as
  the columns of `local_thing$`. The help of the selected completion is next to
  it. <kbd>Enter</kbd> or <kbd>Tab</kbd> chooses, and <kbd>Esc</kbd> closes.
- <kbd>Shift</kbd> + <kbd>Tab</kbd> shows the help of what is at the cursor.

![Completions at the prompt of browser(), with help](docs/prompt.png)

The prompt looks like a cell of its own, with the calls that led where R stopped above
it: `f() › g()` when `g()`, called by `f()`, stopped.

What was answered looks the same, until the page reloads: the notebook saves it as
text.

It works in notebooks and in consoles. In cells, jupyter.completion needs no
extension: JupyterLab's own completer shows what it finds.

## Install

It is not released yet. See [CONTRIBUTING.md](CONTRIBUTING.md) to build it. It
needs JupyterLab 4, and xeus-r and hera 1.1.0, which aren't released yet.

## How it works, and other kernels

While code waits for input, the kernel reads no request, so JupyterLab can't ask it
for completions. But the code that the user types at the prompt of a debugger
runs, so the extension asks with code, that the kernel gave it. It knows
nothing of R: any kernel can speak the protocol of [PROTOCOL.md](PROTOCOL.md), and
the tests in `ui-tests/` do it in Python, with a few lines over `comm`.

## License

BSD 3-Clause, see [LICENSE](LICENSE).
