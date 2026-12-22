# Let-me-see-claude-
A Plugin to watch whatever the cluade is doing and for looking at the gui for the machines it using and a verbose terminal for me to look at 


## What it does

A panel that opens beside the chat and updates by itself while Claude works. It has five tabs:

- **Computer**: the task in hand, and only that one. A new message from you clears the one before.
  - Claude behind its laptop, with a plain sentence saying what it is doing, also while it is only
    thinking or writing a reply.
  - Each helper agent at its own desk with its task, its current step and the last thing said to or by
    it. A new message flies between the desks as an envelope.
  - A desktop with a chat, terminal, editor or browser window for each step, and a file explorer that
    opens the folders to the file in hand and marks new (N), changed (M) and deleted (D) files. It
    shows the git branch and commit, and follows when they change.
  - A box to write to Claude from the panel.
  - Icons to press: Chat, Terminal, Editor, Browser, Helper and Tools each open that part of the
    current task, with a count of its steps. **Go live** follows Claude again.
  - A command line of your own: press Terminal, type a command and press run. It runs for real on the
    machine Claude works on, after the session's permission check.
- **All steps**: the current task's steps: every command, file edit (as a coloured diff), search and helper agent step, with
  its result and how long it took. Filter by type or hide the details.
- **Screen**: the latest PNG screenshot saved in `/tmp`.
- **Allowed**: Claude's permission mode, its allow, ask and deny rules, its tools and connections.
- **Files**: the project's folders to open and close, its git version and changes, and what is in
  `/tmp`, newest first.

The commands and results are real. The desks, desktop, pointer and typing are drawn from them: Claude works
through commands, not a screen. Clicks inside a browser script are read from the script's text, so
the list shows what the script says to do.

**Open full window** gives the panel the whole window; Escape brings it back to the side. If you close
it, type `/watch` to open it again.

## Motion and flashing

The panel is made with photosensitive epilepsy in mind. Every window has the same dark ground, nothing
blinks on and off quickly, and the panel changes at most once a second however fast Claude works. **Stop motion** turns
all animation off. This follows the WCAG limit of three flashes a second, but it is not a medical
guarantee.

Long input and output is shortened, and the oldest steps drop off as the list grows. The panel shows
commands and output as they are, so a password in a command would be visible in it. It sends nothing
anywhere except the messages you write in it, which go to Claude in the same session.

## Install

In a Claude Code terminal session:

```
/plugin install let-me-see --marketplace FilthyL/Let-me-see-claude-
```

The temp folder list needs Linux (Claude Code on the web runs on Linux).

This is an unofficial project. The mascot belongs to Anthropic.
