# Updating Flow

## GitHub release installation

Flow checks this fork's GitHub releases for a stable release at startup and every
six hours while running. Bundled installations download and verify a ready-built package in
a new directory. They do not run npm or build the app during updates.

When the update is prepared, **Update ready** appears in the browser app's
sidebar. Select **Restart to update**, then confirm when you are ready to
interrupt active work. Flow restarts on the same address and the page reloads
once the updated server is ready. Choose **Later** to keep working; the notice
stays available. This restarts the server hosting the browser app, not a
different remote environment selected in a thread.

When other connected environments have the release prepared too, the notice
lists them and the button reads **Update all**. Flow updates them one after
another, waits until each runs the new version, and restarts the server hosting
the browser app last. If one of them fails, the hosting server keeps running and
the notice shows the error. Environments on a release before 0.2.4 are not
listed; update those from their own browser app or with `flow restart`.

A prepared update also takes effect the next time you start the stopped primary
app. Your instance identity, projects, threads, and Brain storage stay in the
same data directory. Terminal commands remain available:

```bash
flow update --check  # Check availability without preparing the update
flow update          # Download and prepare the latest stable release now
flow restart         # Apply the prepared release; interrupts active work
```

Set `FLOW_AUTO_UPDATE=0` in your shell configuration to disable automatic
preparation. Manual `flow update` remains available. Development instances stay
on their saved checkout and do not switch versions automatically.

If downloading, checksum verification, or preparation fails, the previous release
remains selected. Inspect `~/.local/share/flow-browser/update.log` for automatic
update failures, then retry with `flow update`. Paths are relative to
`FLOW_RELEASE_HOME` when using a custom installation directory. Previous release
directories are retained. Preparation checks the server's version command and
web assets; it does not provide database rollback if a new server fails after
startup or applies a migration.

Older source-built release installations can adopt the private runtime by
rerunning the current installer. Until converted, they retain their source-build
update path. Rerunning it also removes the `Flow.app` browser launcher that
earlier installers added, since `flow` now opens your browser directly.

## Source-checkout installation

The checkout launcher installed by `scripts/install-flow.sh` does not use GitHub
release updates. From your Flow checkout on `main`, finish active work, then
run each command only after the previous one succeeds:

```bash
flow stop
git pull --ff-only origin main
bash scripts/install-flow.sh
flow
```

If Git reports local changes or diverged history, resolve those before
continuing. Stop any development instances using this checkout too, so files
are not changed beneath their running servers. Updating preserves application data.

## Desktop updater

The desktop app checks this fork's releases in the background and offers its own
updates, which you download and install from the app. By default the app runs its
own server, which updates with the app. With **Settings → General → Keep Flow running
in the background** on, the app uses the Flow service, which keeps updating itself as
described above, and each desktop release also brings its matching service.

In that mode, when the app starts and finds an older service, or one installed from another
Flow repository, it asks whether to update the service to the app's version. The
question says whether chats are running, since the restart interrupts them.
**Update now** installs that version and restarts the service while the window
shows each step; if a step fails, **Try again** repeats the update and **Later**
returns to the service as it was. **Later** in the question leaves the service
alone and asks again at the next start. The app never moves the service to an
older version, and your projects, chats and Brain stay where they are.

Development builds of the app never check or change the installed service. See
the maintainer [release guidance](../operations/release.md) for Flow desktop
distribution requirements.

## Upstream T3 Code installations

The guidance below applies to upstream T3 releases. Do not use `npx t3` to
update a Flow installation; it installs the upstream application.

The app you use and the server running your agents can be on different machines.
When a server is behind your web or desktop app, the update button at the bottom
of the sidebar and **Settings → Environments** offer to update it.

## Update everything at once

The update button at the bottom of the sidebar updates every connected machine
in one step. It updates outdated providers, then servers that are behind, then
the desktop app you are using. Servers move to the
version your desktop app is installing, or to your web app's version. A
background service stays on its current release channel. A remote desktop app
installs the latest release from its own channel. Hover the button to see what
it will update.

While it runs, the button widens to show progress. It names a machine that is
taking longer than usual, and offers **Retry** for a server that failed. Click
it to see every machine. The desktop app restarts once each server has started
its own restart, after a short countdown. Choose **Later** to keep working and
restart from the update button when you are ready. A server still restarting
finishes on its own, and the button keeps showing it after the desktop app
restarts.

Each server checks that it can install the release before it restarts. If the
release is not available to a server yet, its update fails, the server keeps
running, and you can retry. The confirmation lists each machine it skips and
why, such as a machine that is offline or needs a manual update. Use
**Settings → Environments** for those.

If a desktop app restarts on its old version, T3 Code tells you the update did
not apply. It does not install that version again on its own, even when another
device asks. Use the update button on that machine to retry.

The confirmation counts the running threads that the restarts will interrupt,
and how many can resume afterwards. See **Continue threads after restarts**
below.

## Switch between Stable and Nightly

In the desktop app, change **Settings → About → Update track**. T3 Code shows each
connected machine it will move and each one it skips, then moves them in one
step. Remote servers install the latest release on the new track. Remote desktop
apps reinstall on the new track. This app reinstalls last. Your threads,
settings, and data stay.

A background service cannot move to an older release remotely. When Stable is
older than its Nightly, run `t3 update --channel stable --allow-downgrade` on
that machine.

A switch is blocked for a machine whose database already has changes the
target release does not support, or when T3 Code cannot confirm that it does.
The dialog says why: update a machine on its current track first when its
release is too old to check, or wait until the target track includes the
changes. A Mac running the desktop app must switch on that Mac.

Each machine keeps the new track even if its switch did not finish, but it
moves to that track only through a switch. **Update track** shows how many
machines still run the other track. **Review** opens the same dialog with fresh
checks.

## Before you update

Server updates restart the connection and can interrupt active agents and
terminal commands. Saved threads, settings, and project files remain.

**Settings → Maintenance → Continue threads after restarts** is on by default.
It resumes supported active threads after an update, crash, or machine
restart. Changes are saved to connected environments that support this setting;
update older servers first. If a supported environment was offline or has a
different value, use **Apply to all** in Settings after it connects.
T3 Code must start again on that machine;
the setting does not enable automatic startup. Terminal commands may still be
interrupted, and threads without saved provider resume state need a new message.
A thread that finished its turn to wait on a subagent, a background task, or a
command or monitor the agent said it was waiting on is woken and told that this work
stopped. Other background shells and monitors, such as a dev server and its
watchdog, do not wake it; the thread learns about them with your next message.
A thread is not resumed while it waits for your approval, answer, or secret, or
while it is archived, snoozed, or settled. After three automatic resumes in a row,
the thread waits for your next message.

Updates from the previous orchestration system preserve conversation transcripts but cannot carry
every kind of runtime history forward. Read [Threads from older T3 Code versions](./thread-migration.md)
before continuing an important older thread.

## When versions don't match

A client and server must speak the same orchestration protocol. If they do not, the connection is
refused rather than running half-upgraded:

- An app newer than the server is blocked before connecting, with a notice telling you to update
  T3 Code on the machine named in the notice.
- A server newer than your app refuses the connection with an update message.

Update the side the notice names, then reconnect.

To see which versions you run, open **Settings > About**: it lists the web app, the Flow
service it is connected to and, in the desktop app, the desktop app itself.

## Update a connected server

The offered action depends on how the server runs:

| Action                     | What to do                                                                                                                                                                                      |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Update server**          | Keep the client open while it installs and reconnects. Supported background services update remotely. For a desktop-hosted server, this also closes and relaunches the desktop app on the host. |
| **Update the desktop app** | Update the desktop app on the machine running the server, then reopen it if needed.                                                                                                             |
| **Copy update command**    | Run the command on the named host to update the detected global npm install, then restart the server with your usual options.                                                                   |
| **Copy relaunch command**  | Stop the command-line server on its host and relaunch with the copied command, keeping your usual subcommand and options. This does not update an installed `t3` command.                       |

On the host, run:

```sh
t3 update <client-version>
```

Replace `<client-version>` with the version shown in the notice. The command
asks before restarting the background service; if you decline, run
`t3 service restart` when you are ready. For a server you started by hand,
stop it and start it again afterwards with your usual options such as `--host`
or `--tailscale-serve`.

If you run the server with `npx` rather than an installed `t3`, there is
nothing to update on the host: stop the server and relaunch it as
`npx t3@<client-version>` with the same subcommand and options.

## If an update fails

Keep the client open until it reconnects or reports a failure. A failed service
update can roll back to the previous version. If the update still fails:

1. Retry the offered action once.
2. Check that you updated the server's machine, not only the device you are using.
3. For a command-line server, stop it and relaunch the exact version shown in the notice.

Only one server can use a T3 home directory at a time. If startup reports that
another server owns it, stop that server before retrying, or use a separate home
directory and pair with the running server.

### macOS app does not reopen after an Alpha update

Updating an older **T3 Code (Alpha)** installation can replace it with
**T3 Code (Beta)** without reopening the app. Open **T3 Code (Beta)** from
Applications, or run:

```sh
open "/Applications/T3 Code (Beta).app"
```

If an old Dock shortcut no longer opens the app, remove it and add the Beta app
from Applications again.

## If the desktop app does not start

If the desktop app's server keeps failing at startup, T3 Code shows a "T3 Code
could not start" window instead of the app. If a newer version is available,
choose **Update** to install it. If not, the window links to the last version
that started on your computer. Download and install it to go back. Use **Copy
details** to include the error in a bug report.

## Registries and proxies

Each server checks T3 Code releases, and providers installed with npm, through
its own npm, so the checks use npm's configured registry, authentication, and
proxy settings. Providers installed with Homebrew or pnpm check through those
tools.
Configure npm on the server's machine. If that registry cannot be reached, the
release shows as unavailable; T3 Code does not try the public registry instead.
Machines without npm check the public npm registry directly.

## Update providers

**Settings → Providers** shows provider updates for the selected environment.
**Update all** updates every outdated provider on every connected environment
at once. Hover it to see which providers it will update. Providers that only
offer a manual update command are not included.

After a successful provider CLI update, T3 Code refreshes model discovery for
every enabled instance of that provider using its own configuration. Connected
clients receive the refreshed catalogs automatically. Provider update checks
must be enabled to download the latest T3 Code model catalog.

Provider updates do not restart running chats. An existing session can keep
using the previous CLI until it ends. If discovery fails, check the provider
status and refresh it again.

## Mobile updates

To update an environment from your phone, open **Settings → Environments** and
select it. **Check for updates** finds the latest release on that environment's
current release channel. Keep the app open while the environment updates and
reconnects. Hosts that cannot update remotely show instructions for updating on
the machine instead.

The same page lets you refresh provider status and update supported providers.
These controls require a connected environment and permission to operate it.
Provider update checks and restart continuation preferences are in
**Settings → Maintenance**. If provider update checks are disabled, enable them
there before refreshing to find newer versions. The same setting controls whether
T3 Code downloads model catalog updates, so with it off new models may not appear
until you enable it and refresh provider status.

Install App Store or Google Play releases as usual. The mobile app can also
download updates in the background and apply them when you next leave the app.
It saves drafts and queued messages before restarting. If you keep the app open
for a long time, it may ask to install immediately; choosing **Later** leaves the
update queued for the next suitable moment.
