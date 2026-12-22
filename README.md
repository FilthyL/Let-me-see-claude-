# Let-me-see-claude-
A Plugin to watch whatever the cluade is doing and for looking at the gui for the machines it using and a verbose terminal for me to look at 


## What it does

A panel that opens beside the chat and updates by itself while Claude works. It shows:

- every step Claude takes: commands, file reads and edits, searches, and helper agents' steps
- whether each step is running, done or failed, and its output once it finishes
- the files in the temp folder (`/tmp`), newest first, refreshed every 5 seconds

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
