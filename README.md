# Let-me-see-claude-
A Plugin to watch whatever the cluade is doing and for looking at the gui for the machines it using and a verbose terminal for me to look at 


## What it does

A panel that opens beside the chat and updates by itself while Claude works. It has five tabs:

- **Computer**: a desktop where a terminal, editor or browser window opens for each step, with the
  text typed out and a moving pointer. Go back and forward through earlier steps.
- **All steps**: every command, file edit (as a coloured diff), search and helper agent step, with
  its result and how long it took. Filter by type or hide the details.
- **Screen**: the latest PNG screenshot saved in `/tmp`.
- **Allowed**: Claude's permission mode, its allow, ask and deny rules, its tools and connections.
- **Temp files**: what is in `/tmp`, newest first, refreshed every 5 seconds.

The commands and results are real. The desktop, pointer and typing are drawn from them: Claude works
through commands, not a screen. Clicks inside a browser script are read from the script's text, so
the list shows what the script says to do.

If you close the panel, type `/watch` to open it again.

Long input and output is shortened, and the oldest steps drop off as the list grows. The panel shows
commands and output as they are, so a password in a command would be visible in it. It sends nothing
anywhere: it only reads what Claude is doing in the session.

## Install

In a Claude Code terminal session:

```
/plugin install let-me-see --marketplace FilthyL/Let-me-see-claude-
```

The temp folder list needs Linux (Claude Code on the web runs on Linux).

This is an unofficial project. The mascot belongs to Anthropic.
