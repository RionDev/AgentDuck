<div align="center">

<img src="public/icon.svg" width="112" alt="Agent.D icon: a secret-agent duck in sunglasses">

# Agent.D

**A Stream Deck for Orca, no hardware required**

Put every [Orca](https://github.com/stablyai/orca) agent session on your phone, tablet or a small window as tiles.<br>
See who is waiting for you at a glance, and tap to jump Orca on your PC straight to that session.

[![CI](https://github.com/RionDev/AgentDuck/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/RionDev/AgentDuck/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/RionDev/AgentDuck?color=4c8dff)](https://github.com/RionDev/AgentDuck/releases)
[![npm](https://img.shields.io/npm/v/agentduck?color=cb3837)](https://www.npmjs.com/package/agentduck)
![Node](https://img.shields.io/badge/node-%E2%89%A522-3fb950)
[![License](https://img.shields.io/badge/license-MIT-a1a1a6)](LICENSE)

**[Try the live demo](https://riondev.github.io/AgentDuck/)** · [Quick start](#quick-start)

**English** · [한국어](README.ko.md)

<img src="docs/images/board-en.gif" width="860" alt="Agent.D board: tiles waiting for input pulse, working tiles have light flowing around the border">

<br><br>

<img src="docs/images/features-en.png" width="860" alt="At a glance: agents waiting for you pulse orange. One tap: Orca on your PC jumps to that terminal. Anywhere: local, SSH and paired Orca sessions on your phone or tablet.">

</div>

## Quick start

> Requires Orca 1.4.248 or later (register the `orca` command in Settings → Experimental → CLI) and Node.js 22 or later.

**1. Run it in a terminal on the PC where Orca runs**

```bash
npx agentduck
```

A small board window without an address bar opens on this PC, and the terminal prints the URLs. The server runs in the background, so closing the terminal does not stop it (stop it with `agentduck stop`).

```
Agent.D is running (port 7878, in the background. Stop it with agentduck stop)
This PC: http://127.0.0.1:7878/
Mobile:  http://192.168.0.10:7878/?k=<token>
```

**2. Open it wherever you like**

- **A browser on this PC:** `http://127.0.0.1:7878/`
- **Phone or tablet:** press the **Connect a tablet or phone** button in the bottom bar of the board on this PC and scan the QR code.
- **Another PC:** the `Mobile:` URL from the terminal. It carries a token; you only need it once.

Your phone just needs to be on the same router (Wi-Fi) as the PC. To use it away from home, connect it to the PC with a VPN such as [Tailscale](https://tailscale.com).
Use **Add to Home Screen** in your browser to open it full screen like an app.

**3. Install it if you keep using it**

```bash
npm i -g agentduck
agentduck autostart      # start automatically when you log in
```

To update, run the same install command again, then `agentduck restart`. On a tablet, close the app completely and open it again.

## Reading the tiles

<img src="docs/images/states-en.gif" width="100%" alt="Tiles by state: waiting for input, working, done (unseen), done, error, idle, viewing">

| Look | Meaning |
|---|---|
| Orange border, **pulsing background** | Waiting for input. A human has to answer |
| Blue border with **flowing light** | Working |
| Violet-blue border with **flowing light** | Its turn is over, subagents are still working |
| Steady teal border | Its turn is over, only a background shell or a scheduled job is left |
| **Blinking** green border + purple `!` | Done, not checked yet |
| Green border | Done |
| Red border | Error |
| Gray | Idle (can be hidden in settings) |
| Thick white border + "Viewing" | The session currently shown in Orca on your PC |

One tile per agent. By default the title is `session name · branch` and the line below is the agent name shown on the Orca tab (and the note); **Settings → Tiles** changes each line.
If a session runs two agents you get two tiles, told apart by tab name. When tab names are missing or the same, they are marked `claude 1/2` and `claude 2/2`.

## Getting the hang of it

### Long-press to move, drop onto another tile to make a folder

<img src="docs/images/drag-en.gif" width="100%" alt="Long-pressing a tile to enter jiggle mode, dragging it into a folder and opening the folder">

Long-press a tile and the board starts to jiggle; drag tiles anywhere. Empty slots are fine, and touching the screen edge flips to the next page.
Hold a tile over another one for a moment and drop it to make a folder. A folder tile takes the color of the most urgent session inside.
Positions and folders are saved on the PC and shared by every device.

### Notes and task status, what each tile shows

<p align="center">
<img src="docs/images/edit-en.png" height="400" alt="Dialog for editing a session's note and task status">
&nbsp;&nbsp;
<img src="docs/images/content-en.png" height="400" alt="Tiles tab in settings: a live preview and the items on each line">
</p>

- The **pencil button** edits the Orca note and task status (todo, in progress, in review, done). The note shows on the tile as one line, handy for tracking progress.
  Agents can write it too: `orca worktree set --worktree active --comment "3/5 · writing tests"`
- **Settings → Tiles**: choose what goes on the title, second and bottom lines, such as session name, branch, tab name, folder, repo, note, task status and host. Tap an item to move it, or drag it. The preview updates as you go.
- **Settings → Theme**: 12 themes, including One Dark Pro, Dracula, Tokyo Night, Catppuccin, Nord, Gruvbox, Monokai, GitHub and Solarized. **Show states as shapes too** adds a mark to each state for people who find the colors hard to tell apart.
- **Settings → Bottom bar**: choose which items the bar shows and in what order, the same way as tile lines. It also has the usage options: the bar shows how much of your Claude, Codex and other limits is used, for the accounts signed in to Orca. Choose 5h, 7d or all, a ring, bar or number, used or left, and the time until reset. Tap it for details. Only percentages and reset times reach the board, never account details.
- **Settings → General → Allow or deny from the board** (off by default): when Claude or Codex asks for permission, the tile gets a **Review request** button. It shows the request as it appears on the Orca screen, with **Allow** and **Deny**. Agent.D reads the screen again before answering and sends nothing if the request has changed. Deny stops what the session is doing. Works for commands, file edits (the board shows the path, not the changes) and web page reads in Claude, and commands in Codex. Questions, plan approvals and anything else are answered in Orca.
- **Settings → About** shows the Agent.D and Orca versions on the connected PC. **Check for updates** asks npm only when you tap it.
- The board follows your browser's language (English or Korean). Change it in **Settings → General**.
- **Settings → Board** sets the grid (4×3, 2×5 …), tile size (S, M, L, fit to screen, which keeps the tile ratio), order (fixed slots or most urgent first), and hiding idle sessions, per device.
- Flip pages by swiping, the dots above the bottom bar, arrow keys or the mouse wheel. A dot turns orange or red when that page has an urgent session.
- Remote PC sessions refresh every 3 seconds by default; **Settings → General** offers 2, 3, 5 or 10 seconds (shorter means more load on the PC running Agent.D).
- **Settings → Board → Remote hosts** hides or shows the sessions of each host connected in Orca, on this device. Hosts are added and renamed in Orca. To switch them from the board, add **Remote hosts** to the bottom bar.

## Turn a tablet into a board

<p align="center">
<img src="docs/images/tablet-en.png" width="720" alt="The Agent.D board on a tablet">
</p>

Stand a spare tablet or phone on your desk and use it like a real Stream Deck.

- **4×3** with **fit to screen** suits a tablet; a tall grid such as **2×5** suits a phone.
- The easiest way to keep the screen on is to set **Auto-Lock** to "Never" in the device settings.
- For the board itself to keep the screen awake, it needs an `https://` URL. With Tailscale, open
  **Connect a tablet or phone** on the PC and run the command it shows once. Reopen the dialog and the QR code uses the `https://` URL.
  If another program already uses Tailscale's https port, the command picks a different one so nothing gets overwritten.
- Turn on the sound for new input requests and errors in **Settings → Alerts**.

### What happened while you were away

<p align="center">
<img src="docs/images/away-en.png" width="720" alt="The away summary: sessions waiting now and sessions that finished during the last 43 minutes">
</p>

If you don't touch the board for 10 minutes and something finishes or gets stuck, a line appears above the bottom bar, such as **Away for 43m · Waiting 1 · Error 1 · Done 3**. It floats over the tiles, so nothing moves.

- Tap it for the list: what is waiting now, longest first, then what finished and when. Tap a session to open it in Orca; the list stays open for the next one.
- It counts time without touching *this board*, so it also appears if you were busy at the PC. Choose 10 minutes, 30 minutes, 1 hour or off in **Settings → Board**.
- The PC remembers the last 24 hours in memory only, and starts over when Agent.D restarts. The list has names, states and times, never conversations.

### Saved phrases

<p align="center">
<img src="docs/images/phrases-en.png" width="720" alt="Tapping the send button on a finished session: Continue, Run the tests, Commit your changes">
</p>

Turn on **Settings → General → Send saved phrases** and list a few prompts such as "Continue" or "Run the tests". Finished Claude and Codex sessions then get a send button on their tile. Tap it, pick a phrase, and Agent.D sends it to that session.

- It's off by default, and only the phrases in the list can be sent. Any device that has your board's link can edit the list.
- Nothing is sent if the session is working, is showing another prompt, or has unfinished text in its input box.

### PC performance

<p align="center">
<img src="docs/images/perf-en.png" width="720" alt="CPU, memory and disk of each PC in rows above the bottom bar">
</p>

Turn on **Settings → Board → PC performance** and choose top, bottom, left or right. Each PC gets its own row with CPU, memory and disk. Tap a row for its processes, sorted by CPU or memory.

- PCs you added to the PC list on a tablet or phone show everything, as long as Agent.D is running there. If you open the board over https, the other PCs need https addresses too.
- PCs that are only paired in Orca show memory.
- Agent.D measures only while a board with this turned on is open. It sends process names, never their arguments or paths.

### Notifications when the board is closed

**Settings → Alerts → Notify this device** sends a notification when a session starts waiting for input or stops with an error (finished sessions too, if you pick them), even with the board closed.

- It needs an `https://` URL (see Tailscale above). On an **iPhone or iPad, add Agent.D to the home screen** and turn it on in that app (iOS 16.4 or later).
- It can remind you every 10, 30 or 60 minutes while a session keeps waiting, and stay silent during quiet hours. A device that has the board on screen gets no notification.
- There is no account to create. Notifications are encrypted on your PC and pass through the browser's own push service (Apple, Google, Mozilla or Microsoft). They contain the session name, tab name and state, never commands or conversations. Turn off **Show the session name** to send only counts.
- They come from the PC you picked on the board, so that PC has to be awake with Agent.D running and online.

### Several Orca PCs, one icon

A tap switches the Orca on **the PC Agent.D runs on**. If you sit at more than one PC (say Windows and a MacBook), run Agent.D on each and pick the PC on the tablet.

1. Run `agentduck` on each PC (for https, also run the command shown in **Connect a tablet or phone** on each)
2. Open one PC's URL (with `?k=<token>`) on the tablet and add it to the home screen
3. On the other PC, open **Connect a tablet or phone** and copy the address
4. On the tablet, tap the **PC button** (the duck with the PC name) in the bottom bar → **Add a PC** → paste the address → tap the PC to switch

The list and the last PC you picked are stored on that device, so next time the picked PC opens right away. Layouts (slots and folders) are per PC.
The page itself comes from the PC the icon points at, so make the icon from the PC that stays on the longest.
If a device isn't connected yet, the board shows how to scan the QR code or paste the address.

## Orca plugin (optional)

Shows how many sessions are waiting in Orca's status bar, and refreshes the board the moment an agent changes state. The board works without it.

```bash
orca plugin install riondev.agentduck
```

Orca lists what the plugin can do and prints the command to approve it.

## Commands

After installing (`npm i -g`) you get the `agentduck` command (`agentd` for short).

| Command | What it does |
|---|---|
| `agentduck` | Start the board server in the background and open the board window on this PC |
| `agentduck start` | Start the board server in the background only (keeps running after you close the terminal) |
| `agentduck serve` | Run the board server in this terminal (stops when you close the terminal) |
| `agentduck open` | Open the board window only (starts the server if needed) |
| `agentduck stop` | Stop the server |
| `agentduck restart` | Restart the server (after installing an update) |
| `agentduck url` | Print the URLs for other devices (https, Tailscale, Wi-Fi) |
| `agentduck autostart` | Start on login (macOS / Windows / Linux) |
| `agentduck doctor` | Check the Orca connection, remote Orcas and the port |

## Data and security

- Agent conversation content (messages, prompts, tool input, terminal previews) is **read and dropped, never sent to the board.** A board can be seen by people around you. Only the tab name (the agent name shown on the Orca tab) is sent, for the tile. If you turn on **Allow or deny from the board**, the command, file path or address waiting for permission is sent too, and anyone with the board address can answer.
- The same PC needs no token; other devices need the token. Requests from web pages at another address need the token even from the same PC (that is how another PC's board connects). Don't use it on public Wi-Fi.
- Settings live in `~/.agentduck/config.json` (Windows: `%APPDATA%\agentduck\`). To rotate the token, delete `token` and restart.

<details>
<summary><b>Troubleshooting</b></summary>

<br>

- If `orca` can't be found, set its path in the `ORCA_BIN` environment variable. The port is `AGENTDUCK_PORT` (default 7878).
- `agentduck doctor` checks the Orca connection and remote Orcas.
- Orca "Chat" mode sessions have no terminal, so a tap may only open the workspace, not the tab.
- On Windows/Wayland the Orca window may not come to the front when switching (the tab still changes).
- Fast refresh and revealing remote sessions use a module inside the Orca app. If an Orca update breaks it, Agent.D falls back to the `orca` CLI automatically (a bit slower).
  Set `AGENTDUCK_NO_DESKTOP=1` to use only the CLI.

</details>

<details>
<summary><b>Uninstall</b></summary>

<br>

1. If you turned on `agentduck autostart`, undo that first.
   - macOS: `launchctl unload ~/Library/LaunchAgents/dev.agentduck.plist`, then delete that file
   - Windows: end `wscript` in Task Manager, then delete `agentduck.vbs` from the Startup folder (`Win+R` → `shell:startup`)
   - Linux: `systemctl --user disable --now agentduck`
2. Run `agentduck stop`, then `npm rm -g agentduck`.
3. Delete the settings folder, `~/.agentduck` (Windows: `%APPDATA%\agentduck`).

</details>

## License

[MIT](LICENSE)
