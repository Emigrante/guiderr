// New versions: checks GitHub for the newest release, and updates installations that run from a git clone
// (the install script's Node.js install, or a manual `git clone`). Docker installs are told to pull the image.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import type { Server } from 'node:http';
import path from 'node:path';
import type { UpdateInfo, UpdateJob } from '../src/types.ts';
import { compareVersions } from '../src/utils/version.ts';
import { runningInDocker } from './docker.ts';
import { fetchWithTimeout } from './http.ts';
import { trSystem } from './i18n.ts';
import { APP_INFO } from './version.ts';

const RELEASES_API = 'https://api.github.com/repos/Emigrante/guiderr/releases/latest';
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const ROOT = process.cwd();

/** GUIDERR_UPDATE_CHECK=false turns off the check (no requests to GitHub). */
export const updateCheckEnabled = () => !/^(0|false|no|off)$/i.test(String(process.env.GUIDERR_UPDATE_CHECK || '').trim());

interface Release {
  version: string;
  url: string;
  publishedAt: string | null;
  /** The Windows installer of this release, null when it has none. */
  installerUrl: string | null;
}
let latest: Release | null = null;
let checkedAt: string | null = null;
let checkError: string | null = null;

/** Asks GitHub for the newest release. Errors are kept and shown, never thrown. */
export async function checkLatestRelease(): Promise<Release | null> {
  if (!updateCheckEnabled()) return null;
  try {
    const res = await fetchWithTimeout(RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Guiderr-update-check' },
    });
    if (!res.ok) throw new Error(`GitHub: HTTP ${res.status}`);
    const data = (await res.json()) as { tag_name?: string; html_url?: string; published_at?: string; assets?: Array<{ name?: string; browser_download_url?: string }> };
    const version = String(data.tag_name || '').replace(/^v/, '');
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`GitHub: ${trSystem('updateNoVersion')}`);
    latest = {
      version,
      url: data.html_url || 'https://github.com/Emigrante/guiderr/releases',
      publishedAt: data.published_at || null,
      installerUrl: data.assets?.find((a) => /^Guiderr-Setup-.*\.exe$/i.test(a.name || ''))?.browser_download_url || null,
    };
    checkError = null;
  } catch (err) {
    checkError = err instanceof Error ? err.message : String(err);
  }
  checkedAt = new Date().toISOString();
  return latest;
}

/** Checks GitHub unless that was done since the start (the first admin page may come before the timer). */
export async function ensureChecked(): Promise<void> {
  if (!checkedAt) await checkLatestRelease();
}

/** Checks now and then every 6 hours; onNewVersion runs for each check that finds a newer version. */
export function startUpdateChecks(onNewVersion: (version: string) => void): void {
  if (!updateCheckEnabled()) return;
  const run = async () => {
    const found = await checkLatestRelease();
    if (found && compareVersions(found.version, APP_INFO.version) > 0) onNewVersion(found.version);
  };
  setTimeout(() => void run(), 30 * 1000).unref();
  setInterval(() => void run(), CHECK_EVERY_MS).unref();
}

// --- How Guiderr is installed ------------------------------------------------------

/** Output without terminal colours and blank lines. */
const cleanOutput = (text: string) =>
  text
    // eslint-disable-next-line no-control-regex
    .replace(/\u001b\[[0-9;]*[A-Za-z]/g, '')
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .join('\n');

/** The lines that say what went wrong: from the first error line, else the last lines. */
function errorLines(out: string): string {
  const lines = out.split('\n');
  const first = lines.findIndex((l) => /error/i.test(l));
  return (first >= 0 ? lines.slice(first, first + 12) : lines.slice(-12)).join('\n');
}

/** Runs a program in the install folder; resolves with its output, rejects with the output on failure. */
function runIn(cmd: string, args: string[], timeoutMs = 10 * 60 * 1000): Promise<string> {
  return new Promise((resolve, reject) => {
    // Programs started by npm (vite) must find the same Node.js as Guiderr, also when it is not on PATH.
    const env = { ...process.env, PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH || ''}` };
    execFile(cmd, args, { cwd: ROOT, env, timeout: timeoutMs, maxBuffer: 20 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      const out = cleanOutput(`${stdout || ''}${stderr || ''}`);
      if (err) reject(new Error(errorLines(out) || err.message));
      else resolve(out);
    });
  });
}

/** npm that belongs to the Node.js running Guiderr (works without npm on PATH, e.g. the install script's own Node.js). */
function npm(args: string[]): Promise<string> {
  const dir = path.dirname(process.execPath);
  const cli = [path.join(dir, 'node_modules', 'npm', 'bin', 'npm-cli.js'), path.join(dir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js')].find(
    (p) => fs.existsSync(p)
  );
  if (cli) return runIn(process.execPath, [cli, ...args]);
  return runIn(process.platform === 'win32' ? 'npm.cmd' : 'npm', args);
}

const git = (...args: string[]) => runIn('git', args, 2 * 60 * 1000);

/** Installed with the Windows installer, which sets this for the service. */
const windowsInstaller = () => process.env.GUIDERR_INSTALLER === 'windows';

/** Why this installation cannot update itself, or null when it can. */
async function selfUpdateBlocker(): Promise<UpdateInfo['blocker']> {
  if (runningInDocker()) return 'docker';
  if (windowsInstaller()) return 'windows';
  if (/^(0|false|no|off)$/i.test(String(process.env.GUIDERR_SELF_UPDATE || '').trim())) return 'disabled';
  if (!fs.existsSync(path.join(ROOT, '.git'))) return 'noGit';
  try {
    await git('--version');
  } catch {
    return 'noGit';
  }
  if (process.env.NODE_ENV !== 'production') return 'development';
  try {
    fs.accessSync(ROOT, fs.constants.W_OK);
  } catch {
    return 'readOnly';
  }
  const branch = await git('rev-parse', '--abbrev-ref', 'HEAD').catch(() => '');
  if (branch !== 'main') return 'branch';
  const changed = await git('status', '--porcelain', '--untracked-files=no').catch(() => 'x');
  if (changed) return 'localChanges';
  return null;
}

/** How the running Guiderr is restarted after an update. */
function restartMode(): UpdateInfo['restart'] {
  if (process.env.INVOCATION_ID) return 'systemd';
  if (process.env.pm_id !== undefined) return 'pm2';
  return 'self';
}

export async function updateInfo(): Promise<UpdateInfo> {
  const blocker = await selfUpdateBlocker();
  return {
    current: APP_INFO.version,
    latest: latest?.version ?? null,
    available: Boolean(latest && compareVersions(latest.version, APP_INFO.version) > 0),
    releaseUrl: latest?.url ?? null,
    installerUrl: latest?.installerUrl ?? null,
    publishedAt: latest?.publishedAt ?? null,
    checkedAt,
    checkError,
    checkEnabled: updateCheckEnabled(),
    install: runningInDocker() ? 'docker' : windowsInstaller() ? 'windows' : blocker === 'noGit' ? 'source' : 'git',
    canUpdate: blocker === null,
    blocker,
    restart: restartMode(),
    job: job ? { ...job, log: [...job.log] } : null,
  };
}

// --- Updating a git install ---------------------------------------------------------

let job: UpdateJob | null = null;
let httpServer: Server | null = null;

export function setHttpServer(server: Server): void {
  httpServer = server;
}

const say = (line: string) => {
  if (!job) return;
  job.log.push(line);
  console.log(`[update] ${line}`);
};

/** Starts the restarted Guiderr: systemd and pm2 do it when this one exits; otherwise a copy is started here. */
function restart(): void {
  const mode = restartMode();
  const done = () => {
    if (mode === 'self') {
      // Same Node.js, same arguments, same output; it takes over the port once this one has let go of it.
      // On Windows the copy only outlives this process when it is detached; its output still goes to the same place.
      const child = spawn(process.execPath, [...process.execArgv, ...process.argv.slice(1)], {
        cwd: ROOT,
        env: process.env,
        stdio: 'inherit',
        detached: process.platform === 'win32',
        windowsHide: true,
      });
      child.unref();
    }
    process.exit(0);
  };
  if (!httpServer) return done();
  httpServer.close(() => done());
  httpServer.closeAllConnections?.();
  // Never hang on a connection that will not close.
  setTimeout(done, 5000).unref();
}

/**
 * Updates to the newest version on main: fetch, reset, install packages, build, restart. On failure the
 * previous version is put back and built again, so the running Guiderr is never left without a frontend.
 */
export async function startSelfUpdate(onDone: (ok: boolean, message: string) => void): Promise<UpdateJob> {
  if (job?.state === 'running') return job;
  const blocker = await selfUpdateBlocker();
  if (blocker) throw new Error(trSystem(`updateBlocked_${blocker}` as Parameters<typeof trSystem>[0]));
  job = { state: 'running', step: 'fetch', from: APP_INFO.version, to: latest?.version ?? null, startedAt: new Date().toISOString(), log: [], error: null };
  const current = job;
  void (async () => {
    const before = await git('rev-parse', 'HEAD');
    try {
      current.step = 'fetch';
      say('git fetch origin main');
      await git('fetch', '--depth', '1', 'origin', 'main');
      const target = await git('rev-parse', 'FETCH_HEAD');
      if (target === before) {
        current.state = 'done';
        current.step = 'done';
        say(trSystem('updateAlreadyNewest'));
        onDone(true, trSystem('updateAlreadyNewest'));
        return;
      }
      say(`git reset --hard ${target.slice(0, 7)}`);
      await git('reset', '--hard', target);
      const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { version?: string };
      current.to = pkg.version || current.to;

      current.step = 'install';
      say('npm ci');
      await npm(['ci', '--no-audit', '--no-fund', '--loglevel=error']);

      current.step = 'build';
      say('npm run build');
      await npm(['run', 'build']);

      current.step = 'restart';
      current.state = 'restarting';
      say(trSystem('updateRestarting'));
      onDone(true, '');
      setTimeout(restart, 500);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      current.error = message;
      say(message);
      // Still running while the previous version is put back: the page may be without its files meanwhile.
      current.step = 'rollback';
      say(trSystem('updateRollingBack'));
      try {
        await git('reset', '--hard', before);
        await npm(['ci', '--no-audit', '--no-fund', '--loglevel=error']);
        await npm(['run', 'build']);
        say(trSystem('updateRolledBack'));
      } catch (rollbackErr) {
        say(rollbackErr instanceof Error ? rollbackErr.message : String(rollbackErr));
      }
      current.state = 'failed';
      onDone(false, message.split('\n')[0]);
    }
  })();
  return job;
}
