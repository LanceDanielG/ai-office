# Agent Office (secured local copy)

A 3D office that shows what Claude Code agents are doing in this project.

## Where it came from
- https://github.com/GENERAL009/Agent-Office, commit `0af7713` (version 1.6.0). MIT licence, see `LICENSE`.
- Copied: `plugin/office`, `plugin/ui`, `plugin/ui-premium`, `plugin/premium`, `LICENSE`.
- The Claude plugin is **not** installed. The free UI bundle (`ui/`) is unchanged. The premium one (`ui-premium/`) is now built
  from `premium-app/` (upstream source, same commit) with our desk layout added.

## What we changed and why
| Change | Why |
| --- | --- |
| No CORS headers. Host and Origin are checked. Requests from other sites and other local ports are refused. `POST /event` needs JSON. | Any website could read prompts and commands, or post fake events. |
| Bad paths answer 400. Folder checks and file read errors are fixed. | One bad request could crash the server or read a sibling folder. |
| A Content-Security-Policy and other security headers are sent. | The pages cannot contact the internet or ask for location. |
| `stop` only signals a process that answers as the office. | An old state file could name another program. |
| Events keep known fields only, with size limits. Long text is cut before it is checked. Slow browsers are dropped. | A large or nested event could crash or stall the server or the hook. |
| Symlinks cannot leave the served folders. | Same reason as the folder checks. |
| `HEAD` requests work. | The premium page uses `HEAD` to find the animation file. |
| Docker watching is off by default, and in `.agent-office.json`. | Not needed. |
| State and log files are in `~/.agent-office/run` (private). Only loopback addresses are used. | The shared temp folder let others redirect the hooks. |
| Hooks do not start the server. Set `AGENT_OFFICE_AUTOSTART=1` to allow it. | Nothing starts unless you ask. |
| On WSL the Windows browser opens. | `xdg-open` does not work there. |

The hooks are in `.claude/settings.local.json` (this project only, not in git).
Tools that need the Claude plugin (`/agent-office:...` commands) do not exist here.

## Start, stop, check
Run from the project folder (`ai-office`).

```sh
node agent-office/office/ctl.mjs start --open   # start and open the browser
node agent-office/office/ctl.mjs stop
node agent-office/office/ctl.mjs status
node agent-office/office/ctl.mjs doctor         # if it does not open
```

The premium office is at `http://localhost:4777/premium/`. Set `AGENT_OFFICE_PORT` to use another port (a bad value means 4777).

`AGENT_OFFICE_PREMIUM_DIR` moves the models. It must be an absolute path (`~` is allowed) outside this project.

## Rebuild the premium models
Needs Blender 4.5 LTS (not 5.x). Models go to `~/.agent-office/premium/models` and stay on this computer.

```sh
node agent-office/premium/build.mjs <Synty pack zip or folder> --mixamo <clips folder> --blender <path to blender>
```

## Shared desk layout
Desks are moved in the 2D office (the dashboard, `node server.js`, then **Arrange desks**) and saved to
`office-layout.json`. The premium office reads it when its page loads. The 2D view takes the floor plan and seat
rules from `ui-shared/shared.js`, built from the same source. After changing `premium-app/src`:

```sh
cd agent-office/premium-app && npm ci --ignore-scripts && npm run build
```

## No internet from the pages
The server sends a Content-Security-Policy, so the pages can only talk to this server.
It also turns off location (`Permissions-Policy: geolocation=()`).

The bundles are unchanged, so the free page (`/`) still tries these and the browser blocks them
(you see errors in the browser console):
- Google Fonts. System fonts are used instead.
- `ipapi.co`, `ipwho.is` and `api.sunrise-sunset.org`. It shows "Tashkent (approximate)" for day and night.

The premium page (`/premium/`) tries nothing outside. It needs `'wasm-unsafe-eval'` for its WebAssembly model decoder.

## Tests
```sh
node --test agent-office/office/server.test.mjs agent-office/office/severity.test.mjs
```
