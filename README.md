<div align="center">

<img src="public/icon.svg" width="112" alt="Agent.D icon: a secret-agent duck in sunglasses">

# Agent.D

**A Stream Deck for Orca, no hardware required**

Put every [Orca](https://github.com/stablyai/orca) agent session on your phone, tablet or a small window as tiles.<br>
See who is waiting for you at a glance, and tap to jump Orca on your PC straight to that session.

[![CI](https://github.com/RionDev/AgentDuck/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/RionDev/AgentDuck/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/RionDev/AgentDuck?color=4c8dff)](https://github.com/RionDev/AgentDuck/releases)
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
npx github:RionDev/AgentDuck
```

A small board window without an address bar opens on this PC, and the terminal prints the URLs. The server runs in the background, so closing the terminal does not stop it (stop it with `agentduck stop`).

```
Agent.D is running (port 7878, in the background. Stop it with agentduck stop)
This PC: http://127.0.0.1:7878/
Mobile:  http://192.168.0.10:7878/?k=<token>
```

**2. Open it wherever you like**

- **A browser on this PC:** `http://127.0.0.1:7878/`
- **Phone, tablet or another PC:** the `Mobile:` URL from the terminal. It carries a token; you only need it once.

Your phone just needs to be on the same router (Wi-Fi) as the PC. To use it away from home, connect it to the PC with a VPN such as [Tailscale](https://tailscale.com).
Use **Add to Home Screen** in your browser to open it full screen like an app.

**3. Install it if you keep using it**

```bash
npm i -g github:RionDev/AgentDuck
agentduck autostart      # start automatically when you log in
```

## Reading the tiles

<img src="docs/images/states-en.gif" width="100%" alt="Tiles by state: waiting for input, working, done (unseen), done, error, idle, viewing">

| Look | Meaning |
|---|---|
| Orange border, **pulsing background** | Waiting for input. A human has to answer |
| Blue border with **flowing light** | Working |
| **Blinking** green border + purple `!` | Done, not checked yet |
| Green border | Done |
| Red border | Error |
| Gray | Idle (can be hidden in settings) |
| Thick white border + "Viewing" | The session currently shown in Orca on your PC |

One tile per agent. By default the title is `session name · branch` and the line below is the agent name shown on the Orca tab (and the note); **Tile content** in settings changes each line.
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
<img src="docs/images/content-en.png" height="400" alt="Tile content settings: drag chips into each line">
</p>

- The **pencil button** edits the Orca note and task status (todo, in progress, in review, done). The note shows on the tile as one line, handy for tracking progress.
  Agents can write it too: `orca worktree set --worktree active --comment "3/5 · writing tests"`
- **Tile content** (settings): drag chips such as session name, branch, tab name, folder, repo, note, task status and host into the title line, second line or bottom line, and order them. The preview updates as you go.
- The board follows your browser's language (English or Korean). Change it in **Settings → Language**.
- **Settings** also set the grid (4×3, 2×5 …), tile size (S, M, L, fit to screen, which keeps the tile ratio), order (fixed slots or most urgent first), hiding idle sessions and the alert sound, per device.
- Flip pages by swiping, the dots at the bottom, arrow keys or the mouse wheel. A dot turns orange or red when that page has an urgent session.
- Remote PC sessions refresh every 3 seconds by default; settings offer 2, 3, 5 or 10 seconds (shorter means more load on this PC).
- The host buttons in the bottom bar (`This PC`, `Mac mini` …) hide or show that machine's sessions.

## Turn a tablet into a board

<p align="center">
<img src="docs/images/tablet-en.png" width="720" alt="The Agent.D board on a tablet">
</p>

Stand a spare tablet or phone on your desk and use it like a real Stream Deck.

- **4×3** with **fit to screen** suits a tablet; a tall grid such as **2×5** suits a phone.
- The easiest way to keep the screen on is to set **Auto-Lock** to "Never" in the device settings.
- For the board itself to keep the screen awake, it needs an `https://` URL. With Tailscale, run
  `tailscale serve --bg 7878` on the PC and open `https://<pc-name>.<tailnet>.ts.net` with `?k=<token>` appended.
- Turn on the sound for new input requests and errors in settings.

### Several Orca PCs, one icon

A tap switches the Orca on **the PC Agent.D runs on**. If you sit at more than one PC (say Windows and a MacBook), run Agent.D on each and pick the PC on the tablet.

1. Run `agentduck` on each PC (for https, also `tailscale serve --bg 7878` on each)
2. Open one PC's URL (with `?k=<token>`) on the tablet and add it to the home screen
3. Tap the **PC button** in the bottom bar → paste another PC's `?k=<token>` URL to add it → tap to switch

The list and the last PC you picked are stored on that device, so next time the picked PC opens right away. Layouts (slots and folders) are per PC.
The page itself comes from the PC the icon points at, so make the icon from the PC that stays on the longest.
If you open it without a token or with a wrong one, the same dialog lets you paste a URL with the token.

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
| `agentduck url` | Print the URL for mobile devices |
| `agentduck autostart` | Start on login (macOS / Windows / Linux) |
| `agentduck doctor` | Check the Orca connection, remote Orcas and the port |

## Data and security

- Agent conversation content (messages, prompts, tool input, terminal previews) is **read and dropped, never sent to the board.** A board can be seen by people around you. Only the tab name (the agent name shown on the Orca tab) is sent, for the tile.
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

## License

[MIT](LICENSE)
