@AGENTS.md

# Maintaining this fork

This repository is DaRealHansForSure/flow, a fork of samyakkkk/flow, which in turn
imports T3 Code. This section is fork-only: keep it here and out of `AGENTS.md`,
which upstream owns, so syncing never conflicts on it.

## Remotes

| Remote     | Repository                | Use                                    |
| ---------- | ------------------------- | -------------------------------------- |
| `origin`   | DaRealHansForSure/flow    | This fork. The only remote to push to. |
| `upstream` | samyakkkk/flow            | Flow upstream. Fetch only.             |
| `t3`       | pingdotgg/t3code (`main`) | T3 Code upstream. Fetch only.          |

`upstream` and `t3` have their push URL set to `no-push`, so a stray push fails, and fetch no
tags: only this fork's own release tags exist here and on `origin`.
On a fresh clone, recreate the setup:

```bash
git remote add upstream https://github.com/samyakkkk/flow.git
git remote add -t main t3 https://github.com/pingdotgg/t3code.git
git remote set-url --push upstream no-push
git remote set-url --push t3 no-push
git config remote.upstream.tagOpt --no-tags
git config remote.t3.tagOpt --no-tags
git config rerere.enabled true
git config rerere.autoupdate true
git config merge.ff false
git config pull.ff only
```

## Branches

- `main` holds releases. `develop` collects finished work.
- Work that takes several commits goes on its own branch from `develop` (`feat/...`,
  `fix/...`, `docs/...`), merged with `git merge --no-ff` into `develop`. A change that is a
  single commit goes straight onto `develop`. `develop` reaches `main` with `--no-ff`.
- Never rebase history that has already been pushed.

## How the owner wants work done

These rules come from the owner and override the upstream guidance above where they differ.

- **Logical commits.** One commit per coherent change, with a conventional title
  (`fix(service): ...`). Never mix unrelated changes in one commit, and never bundle a
  sync, a refactor and a fix together.
- **One branch per topic, not per commit.** A branch carries one feature or piece of
  work (`feat/dev-flow`, `fix/service-network-access`) as several logical commits, cut
  from `develop` and merged once with `--no-ff` when the topic is done. Follow-up fixes
  to unmerged work go onto the same branch. A change that is only one commit (a small fix,
  a docs or worklog update) is committed directly on `develop` without a branch. Never
  commit directly to `main`, and delete a topic branch once it is merged.
- **Tests only when they pay.** Run tests after a big feature is complete or when the owner
  asks, not after every small edit. Typecheck and lint the touched scope before committing.
  The full suites run in four lanes with `scripts/fork/test-lanes.sh run` (start it detached
  with `nohup setsid`); `scripts/fork/test-lanes.sh progress` prints each lane's files done of
  total and failed tests every minute, which suits a Monitor.
- **CHANGELOG.md.** Every user-visible fork change gets a line under `[Unreleased]` in the
  same commit (Added / Changed / Fixed). Upstream changes get one line per sync, not a copy
  of their notes.
- **Worklog.** Keep the worklog skill active: `.claude/WORKLOG.md` (committed) and its
  machine copy stay current with the topic, last step and next step.
- **Writing style.** Apply the `no-em-dash` and `senior-code-style` skills to all code,
  comments, docs and commit messages. Follow the repository's formatter (`vp fmt`) for
  layout; braces stay mandatory on every block you write.
- **No co-author trailers** in commit messages, and never push without the owner's word.

## Developing Flow with Flow

The installed Flow (AppImage plus `flow.service`, data in `~/.t3`) is the stable tool the
owner works and chats in. The Dev Flow runs from this checkout next to it:

```bash
scripts/fork/dev-flow.sh          # desktop app with hot reload, data in ~/.flow-dev
scripts/fork/dev-flow.sh --seed   # copy snapshots of the real chats and Brain (about 6 GB)
scripts/fork/dev-flow.sh --seed --force   # delete the Dev Flow's copies and copy both fresh
```

- Needs `pnpm install` and, on Ubuntu, `sudo apt install libsecret-1-dev` once; the
  launcher checks both. The first start builds everything and takes about two minutes.
- UI changes (`apps/web`) reload in place; desktop changes (`apps/desktop`) restart the
  dev app. The server runs from `apps/server/dist`, built once at launch, so server and
  Brain changes need `dev-flow.sh` restarted.
- Closing the dev window ends the whole session about 15 seconds later; Ctrl+C works too.
- Everything the Dev Flow prints is also written to `~/.flow-dev/logs/dev-flow.log` (the
  previous run in `dev-flow.previous.log`). Read that file to see the app's logs; strip
  colour codes with `sed 's/\x1b\[[0-9;]*m//g'`.
- The window's console is in the same log (`ELECTRON_ENABLE_LOGGING=1`). For slowness,
  `grep '\[flow-perf\]' ~/.flow-dev/logs/dev-flow.log` lists renderer stalls with the scripts
  behind them, slow or large API responses and route timings. Dev builds run React in
  development mode under StrictMode, so they are slower than a release on their own.
- `glab` / "No unknown source control provider" warnings in the log are harmless: they
  come from PR lookups for seeded GitLab or remote-less projects.
- The Dev Flow runs its own server (`FLOW_DESKTOP_LEGACY_BACKEND=1`) on `~/.flow-dev`,
  outside the checkout because T3 hides "No project" chats when the data directory is
  inside a git work tree. Never point dev at `~/.t3`, and never attach it to the
  installed service.
- Agent chats live in `flow.service`. Stopping or restarting it, installing a release,
  or toggling its network access ends every running chat, including the one doing the work.
- For longer tasks an agent works in a git worktree, so neither side switches branches
  under the other.
- Agents run inside `flow.service` and inherit its `FLOW_RELEASE_HOME`,
  `FLOW_INSTANCE_HOME` and `FLOW_SERVICE_MANAGED`, which point at the real installation.
  Never run the release and service tests (`scripts/flow-*.test.mjs`,
  `scripts/instances/*.test.mjs`, `scripts/retire-legacy-flow.test.mjs`) from an agent
  chat: twice they restarted `flow.service` and ended every chat. Run them only with
  those variables removed: `env -u FLOW_RELEASE_HOME -u FLOW_INSTANCE_HOME -u
  FLOW_SERVICE_MANAGED node --test <file>`.
- To test on a phone over the tailnet, serve the Dev Flow data from the browser stack:
  `T3CODE_AUTO_BOOTSTRAP_PROJECT_FROM_CWD=0 FLOW_BRAIN_NODE="$(command -v node)" node
  scripts/dev-runner.ts dev --share --home-dir "$HOME/.flow-dev"` (with `node_modules/.bin`
  on `PATH`), and mint a pairing link with
  `node src/bin.ts pair --base-dir "$HOME/.flow-dev"` from `apps/server`. Without that
  variable the server, which runs in `apps/server`, adds a project named "server" for that
  folder to the Dev Flow data.

## Backing up the Brain

`scripts/fork/backup-brain.sh --dry-run` lists what a backup holds: the Brain store
(`<home>/userdata/brain`), its knowledge graph (`~/.flow-brain/<hash>`, named after the
store path), the agent registry (`~/.flow`) and the chats. A real run needs the service
stopped, so quit the app and pass `--stop-service`; that ends every running chat. The
backup lands in `~/Backups/flow-<date>-<time>` with a `RESTORE.txt`.

## Removing the installed Flow

`scripts/fork/uninstall-flow.sh` lists the installed parts (service, releases, `flow`
command, AppImages, app settings, menu entries); `--yes` removes them. Chats, the Brain and
the Dev Flow are never touched. Run it from a normal terminal with Flow closed; it refuses
to run inside the service.

## Syncing with upstream

The fork stays on T3 Code v0.1.7 (merged on 2027-01-01). T3 Code is no longer merged release
by release: it keeps rewriting the parts this fork changed (composer controls, sidebar,
settings, the agents panel), so every sync conflicts in the same files again. After v0.1.6 and
v0.1.7 were merged, `t3/main` still conflicted in 477 files, against 509 before.

- **T3 Code:** take single fixes with `git cherry-pick -x <commit>` on a topic branch, when one is
  wanted. Do not merge `t3/main` or a T3 release unless the owner asks for it.
- **Flow upstream:** merge `upstream/release` when it has something new. It merges T3 Code
  itself, so look at what a merge would bring first: `git log --oneline develop..upstream/release`.

To merge Flow upstream, or T3 Code when the owner asks:

1. `git fetch --multiple upstream t3`
2. `git switch -c sync/upstream-<date> develop`
3. `git merge --no-ff upstream/release`. For a T3 release, fetch its commit without keeping the
   tag and merge that: `git fetch t3 refs/tags/v0.1.8` then `git merge --no-ff FETCH_HEAD`.
4. Fix the conflicts, then run `scripts/fork/prune-upstream-workflows.sh` before committing
   each merge. The fork keeps only its `flow-*.yml` workflows: T3's run on Blacksmith runners
   this repository does not have and wait for a runner forever. A sync brings back the ones T3
   changed (as delete/modify conflicts) and adds new ones; the script removes both, and Flow CI
   fails while any remain.
5. Run `vp run typecheck`, lint and the full test lanes, and merge the sync branch into
   `develop` with `--no-ff`.

What the last sync taught:

- Files that merge without a conflict break too: duplicate imports, a fork call to something T3
  removed, a fork test that no longer fits. The repo-wide typecheck and the test lanes find them.
- T3's agent texts and replay recordings say "T3 Code". Where the fork uses `BRAND.name`, take
  T3's new text and brand every mention in it; one left over made a replay test hang.
- `agentContextBudget.json` holds measured sizes. After a merge, set it to what
  `AgentContextBudget.test.ts` reports.
- Take T3's `pnpm-lock.yaml` and run `vp i`; it adds the fork's own dependencies back.
- T3's merge overwrites `version` in the four release package files with its own number. Set
  it back to the fork's last release with `node scripts/update-release-package-versions.ts <X.Y.Z>`,
  and check `third-party-licenses.config.json` when the lockfile moved a dependency: its
  overrides are pinned to exact versions and the desktop build stops on a mismatch.

`rerere` records how each conflict was resolved and replays it the next time, so resolve
carefully once. Check the distance with `git rev-list --count develop..upstream/release` and
`git rev-list --count develop..t3/main`.

### Upstream's branch and tag names

Upstream's naming is inconsistent; this is what each name means in practice:

- `upstream/release` is what the published Flow releases are built from. It contains
  all of `upstream/main` plus release-only commits, so it is the branch to sync from.
- `upstream/main` is the integration branch; `main-dev` feeds it through pull requests.
- `main-v2`, `main-legacy`, `dev` and `release-0115` are older lines. Ignore them, and
  ignore upstream pull requests that target them.
- Tags come in three families: `flow-vX.Y.Z` (browser and CLI release, the installed
  service), `flow-desktop-vX.Y.Z` (desktop AppImage) and `flow-cloud-cli-vX.Y.Z`. Their
  numbers are independent: desktop 0.1.6 runs against service 0.1.15.

## Keeping the fork cheap to sync

- Keep fork changes small and away from upstream files where possible: new files,
  adapters and settings rather than edits in the middle of shared code.
- Send general fixes upstream as pull requests so the fork stops carrying them.

## Releases

Installed Flow updates from this fork: the `flow` CLI and `install.sh` / `install.ps1`
download from DaRealHansForSure/flow releases (`scripts/flow-release.mjs`), and the desktop
app's update feed is the repository its release workflow runs in.

- Service (browser and CLI) releases: pushing to the `release` branch runs
  `flow-browser-release.yml`, which publishes the next `flow-vX.Y.Z`.
- Desktop releases: `flow-desktop-release.yml` adds the AppImage to the existing `flow-vX.Y.Z`
  release of the same version and refuses to run when that release does not exist. It also
  refreshes `flow-desktop-latest`, the hidden feed the desktop updater reads.
- Both at once: run `flow-release.yml` on the `release` branch with a `version`. It publishes
  `flow-vX.Y.Z` and then adds the desktop app to it, from the same commit, so one page holds
  both. Release this way: every desktop app offers to move the service to exactly its own
  version, so that service release must exist.
- Before releasing, rename `[Unreleased]` in `CHANGELOG.md` to `[X.Y.Z] - <date>`: that section
  becomes the release text. Without one the page only points at the CHANGELOG.
- In the same commit, run `node scripts/update-release-package-versions.ts X.Y.Z`. The release
  workflows stamp the version into their builds anyway, but the repository should say the fork's
  version too, so a local build is not named after T3 Code's. Flow CI fails while the package
  versions differ from the newest released heading in `CHANGELOG.md`
  (`scripts/fork/check-fork-version.mjs`).
- Below that text every release page links to the install guide (`docs/user/install.md`).
- Every push to `release` starts a service release of the next patch version on its own. When
  the push is only the base for a "Flow release" run, put `[skip ci]` in its merge commit.
- Without `gh` (no way to start "Flow release" by hand), release a patch in one pass: merge
  `develop` into `main` and `main` into `release` (no `[skip ci]`), push all three, wait for
  `flow-vX.Y.Z`, then push the tag `flow-desktop-vX.Y.Z` on the same `release` commit. `release`
  then equals `main`, so no empty commit and no back-merge into `main` are needed; the back-merge
  of `main` into `develop` changes no files and Flow CI skips it.
- Flow CI runs on pushes to `develop` and on pull requests only, and skips a merge whose files
  equal its first parent's.
- A machine that still has an upstream install switches once, by accepting the update the
  fork's desktop app offers at start or by running this fork's `install.sh`; after that
  `flow update` and the desktop updater follow this fork.
