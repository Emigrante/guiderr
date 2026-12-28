// Tests Guiderr against a real Jellyfin or Emby server (see .github/workflows/test-media-servers.yml).
//
//   node .github/scripts/media-server-test.mjs setup <jellyfin|emby> <server url>
//       finishes the server's first-run wizard, creates an admin and an ordinary user, and adds a library with a
//       movie and a series. MEDIA_DIR is a folder the server can read (default /media), where "movies" and "shows"
//       have been made with `files`
//   node .github/scripts/media-server-test.mjs files <folder>
//       makes the movie and the series: folders with the TMDB and TVDB id in the name, and files that are not videos
//   node .github/scripts/media-server-test.mjs guiderr <jellyfin|emby> <server url> <guiderr url>
//       signs in to a fresh Guiderr in every way and checks the answers
//
// Needs Node 22 or newer (fetch).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/** On the server, and looked up by Guiderr: the movie by TMDB id, the series by TVDB id only. */
const MOVIE = { tmdbId: 603, file: 'movies/The Matrix (1999) [tmdbid=603]/The Matrix (1999) [tmdbid=603].mkv' };
const SERIES = { tmdbId: 1396, tvdbId: 81189, file: 'shows/Breaking Bad (2008) [tvdbid=81189]/Season 01/Breaking Bad S01E01.mkv' };

const [, , step, type, serverUrl, guiderrUrl] = process.argv;
if (step === 'files' && type) {
  for (const { file } of [MOVIE, SERIES]) {
    fs.mkdirSync(path.dirname(path.join(type, file)), { recursive: true });
    fs.writeFileSync(path.join(type, file), 'not a video');
  }
  process.exit(0);
}
if (!['setup', 'guiderr'].includes(step) || !['jellyfin', 'emby'].includes(type) || !serverUrl) {
  console.error('usage: media-server-test.mjs setup|guiderr jellyfin|emby <server url> [guiderr url]');
  process.exit(2);
}
const ADMIN = { name: 'ci-admin', password: 'admin-pass-1' };
const VIEWER = { name: 'ci-viewer', password: 'viewer-pass-1' };
const api = type === 'emby' ? `${serverUrl.replace(/\/+$/, '')}/emby` : serverUrl.replace(/\/+$/, '');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
async function check(name, fn) {
  process.stdout.write(`• ${name} … `);
  try {
    await fn();
    passed++;
    console.log('ok');
  } catch (err) {
    console.log('FAILED');
    throw err;
  }
}

// --- The media server's own API ---

function serverHeaders(device, token) {
  const client = `Client="Guiderr CI", Device="CI", DeviceId="${device}", Version="1.0.0"`;
  return type === 'emby'
    ? { 'X-Emby-Authorization': `Emby UserId="", ${client}`, ...(token ? { 'X-Emby-Token': token } : {}) }
    : { Authorization: `MediaBrowser ${client}${token ? `, Token="${token}"` : ''}` };
}

async function server(path, { method = 'GET', body, token, device = 'ci-setup' } = {}) {
  const res = await fetch(`${api}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...serverHeaders(device, token),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, ok: res.ok, data };
}

async function must(path, opts) {
  const r = await server(path, opts);
  if (!r.ok) throw new Error(`${opts?.method || 'GET'} ${path}: HTTP ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
}

async function waitForServer() {
  for (let i = 0; i < 180; i++) {
    try {
      const r = await server('/System/Info/Public');
      if (r.ok && r.data?.Id) return r.data;
    } catch {
      // not listening yet
    }
    await sleep(1000);
  }
  throw new Error(`${type} did not start`);
}

async function signInToServer(user, device) {
  const r = await server('/Users/AuthenticateByName', {
    method: 'POST',
    device,
    body: { Username: user.name, Pw: user.password },
  });
  if (!r.ok) throw new Error(`sign-in ${user.name}: HTTP ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
}

async function setup() {
  const info = await waitForServer();
  console.log(`${type} ${info.Version} is up (wizard done: ${info.StartupWizardCompleted})`);
  // The first-run wizard, as the web page does it. Jellyfin needs the GET of the user first.
  const lang = { UICulture: 'en-US', MetadataCountryCode: 'US', PreferredMetadataLanguage: 'en' };
  for (let i = 0; i < 30; i++) {
    const r = await server('/Startup/Configuration');
    if (r.ok) break;
    await sleep(1000); // Jellyfin answers 503 while it is still starting
  }
  await must('/Startup/Configuration', { method: 'POST', body: lang });
  await must('/Startup/User');
  await must('/Startup/User', { method: 'POST', body: { Name: ADMIN.name, Password: ADMIN.password } });
  if (type === 'jellyfin') {
    await must('/Startup/RemoteAccess', { method: 'POST', body: { EnableRemoteAccess: true, EnableAutomaticPortMapping: false } });
  }
  await must('/Startup/Complete', { method: 'POST' });

  let admin;
  for (let i = 0; i < 30 && !admin; i++) {
    try {
      admin = await signInToServer(ADMIN, 'ci-setup');
    } catch (err) {
      if (i === 29) throw err;
      await sleep(1000);
    }
  }
  assert.equal(admin.User.Policy.IsAdministrator, true, 'the wizard user is an administrator');
  const token = admin.AccessToken;

  const viewer = await must('/Users/New', { method: 'POST', token, body: { Name: VIEWER.name, Password: VIEWER.password } });
  if (type === 'emby') {
    // Emby ignores the password in /Users/New.
    await must(`/Users/${viewer.Id}/Password`, { method: 'POST', token, body: { Id: viewer.Id, CurrentPw: '', NewPw: VIEWER.password } });
  }
  await signInToServer(VIEWER, 'ci-check');

  if (type === 'jellyfin') {
    const config = await must('/System/Configuration', { token });
    if (config.QuickConnectAvailable !== true) {
      await must('/System/Configuration', { method: 'POST', token, body: { ...config, QuickConnectAvailable: true } });
    }
  }
  const media = process.env.MEDIA_DIR || '/media';
  // Both libraries first, and the scan after. When each started its own scan, the second library could be added
  // while the first one was being scanned: it was left out of that scan and not scanned on its own either.
  for (const [name, kind, dir] of [['Movies', 'movies', 'movies'], ['Shows', 'tvshows', 'shows']]) {
    const folder = `${media}/${dir}`;
    const query = new URLSearchParams({ name, collectionType: kind, paths: folder, refreshLibrary: 'false' });
    await must(`/Library/VirtualFolders?${query}`, {
      method: 'POST',
      token,
      // Without internet providers: the ids in the folder names are all the test needs.
      body: {
        Name: name,
        CollectionType: kind,
        Paths: [folder],
        RefreshLibrary: false,
        LibraryOptions: {
          PathInfos: [{ Path: folder }],
          TypeOptions: ['Movie', 'Series', 'Season', 'Episode'].map((Type) => ({ Type, MetadataFetchers: [], ImageFetchers: [] })),
        },
      },
    });
  }
  let items = [];
  for (let i = 0; i < 120 && items.length < 2; i++) {
    // A scan asked for while another one runs (the server's own, after the wizard) may be dropped: ask again
    // every 15 seconds until both titles are found.
    if (i % 15 === 0) await must('/Library/Refresh', { method: 'POST', token });
    else await sleep(1000);
    items = (await must('/Items?Recursive=true&IncludeItemTypes=Movie,Series&Fields=ProviderIds', { token })).Items;
  }
  assert.equal(items.length, 2, `the scan finds the movie and the series: ${JSON.stringify(items)}`);
  console.log(`${type}: admin "${ADMIN.name}", user "${VIEWER.name}" and the library are ready`);
}

// --- Guiderr ---

async function guiderr(path, { method = 'GET', body, session } = {}) {
  const res = await fetch(`${guiderrUrl.replace(/\/+$/, '')}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(session ? { 'x-session-id': session } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

const login = (user, extra = {}) =>
  guiderr('/api/auth/media/login', { method: 'POST', body: { type, username: user.name, password: user.password, ...extra } });

async function testGuiderr() {
  assert.ok(guiderrUrl, 'guiderr url');
  const boot0 = await guiderr('/api/bootstrap');
  await check('a fresh install has no owner and no media server', () => {
    assert.equal(boot0.status, 200);
    assert.equal(boot0.data.ownerClaimed, false);
    assert.equal(boot0.data.mediaServer, null);
    assert.equal(boot0.data.currentUser, null);
  });

  await check('the first sign-in needs the server address', async () => {
    const r = await login(ADMIN);
    assert.equal(r.status, 400, JSON.stringify(r.data));
    assert.equal(r.data.code, 'url');
  });

  await check('an address with nothing on it is reported as unreachable', async () => {
    const r = await login(ADMIN, { url: 'http://127.0.0.1:9' });
    assert.equal(r.status, 502, JSON.stringify(r.data));
    assert.equal(r.data.code, 'unreachable');
  });

  await check('a wrong password is refused', async () => {
    const r = await login({ ...ADMIN, password: 'wrong' }, { url: serverUrl });
    assert.equal(r.status, 401, JSON.stringify(r.data));
    assert.equal(r.data.code, 'credentials');
  });

  await check('an ordinary user cannot become the first admin', async () => {
    const r = await login(VIEWER, { url: serverUrl });
    assert.equal(r.status, 403, JSON.stringify(r.data));
    assert.equal(r.data.code, 'notAdmin');
    assert.equal((await guiderr('/api/bootstrap')).data.ownerClaimed, false);
  });

  let adminSession;
  await check('the server administrator becomes the owner (language from the sign-in)', async () => {
    const r = await login(ADMIN, { url: serverUrl, lang: 'no' });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.authenticated, true);
    assert.equal(r.data.user.role, 'admin');
    adminSession = r.data.sessionId;
    const boot = await guiderr('/api/bootstrap', { session: adminSession });
    assert.equal(boot.data.ownerClaimed, true);
    assert.equal(boot.data.mediaServer, type);
    assert.equal(boot.data.settings.defaultLanguage, 'no');
    assert.equal(boot.data.currentUser.username, ADMIN.name);
    assert.equal(boot.data.integrations[type].url, serverUrl);
    assert.equal(boot.data.integrations[type].hasSecret, true);
    assert.ok(boot.data.branding.serverName, 'server name taken from the server');
  });

  await check('Plex sign-in is closed on this installation', async () => {
    const r = await guiderr('/api/auth/plex/pin', { method: 'POST' });
    assert.equal(r.status, 409, JSON.stringify(r.data));
    assert.equal(r.data.code, 'wrong_media_server');
  });

  await check('the other server type is closed too', async () => {
    const other = type === 'jellyfin' ? 'emby' : 'jellyfin';
    const r = await guiderr('/api/auth/media/login', { method: 'POST', body: { type: other, username: VIEWER.name, password: VIEWER.password } });
    assert.equal(r.status, 409, JSON.stringify(r.data));
    assert.equal(r.data.code, 'wrong_media_server');
  });

  let viewerSession;
  let viewerId;
  await check('an ordinary user signs in without giving the address', async () => {
    const r = await login(VIEWER);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.user.role, 'user');
    viewerSession = r.data.sessionId;
    viewerId = r.data.user.id;
  });

  await check('the same user signs in again as the same Guiderr user', async () => {
    const r = await login(VIEWER);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.user.id, viewerId);
  });

  await check('a user who is not on the server is refused', async () => {
    const r = await login({ name: 'nobody', password: 'x' });
    assert.equal(r.status, 401, JSON.stringify(r.data));
  });

  await check('the connection test works with the token from the first sign-in', async () => {
    const r = await guiderr(`/api/admin/integrations/${type}/test`, { method: 'POST', session: adminSession, body: {} });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.ok, true, JSON.stringify(r.data));
  });

  await check('the admin signing in again does not end Guiderr’s server connection', async () => {
    const again = await login(ADMIN);
    assert.equal(again.status, 200, JSON.stringify(again.data));
    assert.equal(again.data.user.role, 'admin');
    const r = await guiderr(`/api/admin/integrations/${type}/test`, { method: 'POST', session: adminSession, body: {} });
    assert.equal(r.data.ok, true, JSON.stringify(r.data));
  });

  await check('sign-ins of ordinary users are logged out on the server again', async () => {
    const admin = await signInToServer(ADMIN, 'ci-sessions');
    const sessions = await must('/Sessions', { token: admin.AccessToken });
    const left = (Array.isArray(sessions) ? sessions : []).filter(
      (s) => /-login$/.test(String(s.DeviceId || '')) && s.UserName === VIEWER.name
    );
    assert.equal(left.length, 0, JSON.stringify(left));
  });

  await check('an ordinary user cannot use the admin API', async () => {
    const r = await guiderr(`/api/admin/integrations/${type}/test`, { method: 'POST', session: viewerSession, body: {} });
    assert.equal(r.status, 403, JSON.stringify(r.data));
  });

  const links = async (session, titles) => {
    const r = await guiderr('/api/media/links', { method: 'POST', session, body: { titles } });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    return r.data.links;
  };
  const onServer = [
    { type: 'movie', tmdbId: MOVIE.tmdbId },
    { type: 'series', tmdbId: SERIES.tmdbId, tvdbId: SERIES.tvdbId },
  ];
  const saveServer = (patch) =>
    guiderr('/api/admin/integrations', { method: 'PATCH', session: adminSession, body: { [type]: { enabled: true, url: serverUrl, ...patch } } });

  await check('no links while the address is only the one Guiderr itself uses', async () => {
    assert.deepEqual(await links(viewerSession, onServer), {});
  });

  await check('an address for users that is not a web address is refused', async () => {
    const r = await saveServer({ publicUrl: 'javascript:alert(1)' });
    assert.equal(r.status, 400, JSON.stringify(r.data));
  });

  const checkLinks = async () => {
    const found = await links(viewerSession, [...onServer, { type: 'movie', tmdbId: 999999999 }, { type: 'series', tmdbId: MOVIE.tmdbId }]);
    assert.deepEqual(Object.keys(found).sort(), [`movie:${MOVIE.tmdbId}`, `series:${SERIES.tmdbId}`], JSON.stringify(found));
    const info = await must('/System/Info/Public');
    const viewer = await signInToServer(VIEWER, 'ci-links');
    for (const [key, name] of [[`movie:${MOVIE.tmdbId}`, /Matrix/], [`series:${SERIES.tmdbId}`, /Breaking Bad/]]) {
      const page = type === 'emby' ? '#!/item' : '#/details';
      assert.ok(found[key].startsWith(`https://media.example.com/tv/web/index.html${page}?`), found[key]);
      const query = new URLSearchParams(found[key].split('?')[1]);
      assert.equal(query.get('serverId'), info.Id);
      const item = await must(`/Users/${viewer.User.Id}/Items/${query.get('id')}`, { token: viewer.AccessToken });
      assert.match(item.Name, name);
    }
  };
  await check('titles on the server get a link to their page there, other titles none', async () => {
    const r = await saveServer({ publicUrl: ' https://media.example.com/tv/web/index.html#/home ' });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data[type].extra.publicUrl, 'https://media.example.com/tv');
    await checkLinks();
  });

  await check('links need a sign-in', async () => {
    assert.equal((await guiderr('/api/media/links', { method: 'POST', body: { titles: onServer } })).status, 401);
  });

  await check('an ordinary user on the server can be an administrator in Guiderr, also after signing in again', async () => {
    const role = async (id, value) => (await guiderr(`/api/admin/users/${id}`, { method: 'PATCH', session: adminSession, body: { role: value } })).data;
    const asAdmin = () => guiderr(`/api/admin/integrations/${type}/test`, { method: 'POST', session: viewerSession, body: {} });
    assert.equal((await role(viewerId, 'admin')).role, 'admin');
    assert.equal((await asAdmin()).status, 200);
    const again = await login(VIEWER);
    assert.equal(again.data.user.role, 'admin', JSON.stringify(again.data));
    assert.equal((await signInToServer(VIEWER, 'ci-role')).User.Policy.IsAdministrator, false, 'no more rights on the server');
    // The owner cannot lose the role, also not to another administrator.
    const owner = (await guiderr('/api/bootstrap', { session: adminSession })).data.currentUser;
    assert.equal(owner.isOwner, true);
    const kept = await guiderr(`/api/admin/users/${owner.id}`, { method: 'PATCH', session: viewerSession, body: { role: 'user' } });
    assert.equal(kept.data.role, 'admin', JSON.stringify(kept.data));
    assert.equal((await role(viewerId, 'user')).role, 'user');
    assert.equal((await asAdmin()).status, 403);
  });

  await check('a name changed on the server is changed in Guiderr at the next sign-in', async () => {
    const { AccessToken: token, User: admin } = await signInToServer(ADMIN, 'ci-rename');
    const rename = async (Name) => must(`/Users/${admin.Id}`, { method: 'POST', token, body: { ...(await must(`/Users/${admin.Id}`, { token })), Name } });
    const before = (await guiderr('/api/bootstrap', { session: adminSession })).data.currentUser;
    await rename('ci-renamed');
    const r = await login({ ...ADMIN, name: 'ci-renamed' });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.user.id, before.id);
    assert.equal(r.data.user.username, 'ci-renamed');
    assert.equal(r.data.user.isOwner, true);
    // A name chosen in Guiderr stays, until it is emptied.
    const name = async (username) => (await guiderr(`/api/admin/users/${before.id}`, { method: 'PATCH', session: adminSession, body: { username } })).data.username;
    assert.equal(await name('Chosen Name'), 'Chosen Name');
    await rename(ADMIN.name);
    assert.equal((await login(ADMIN)).data.user.username, 'Chosen Name');
    assert.equal(await name(''), ADMIN.name);
  });

  await check('a wrong API key is reported, without saving it', async () => {
    const r = await guiderr(`/api/admin/integrations/${type}/test`, {
      method: 'POST',
      session: adminSession,
      body: { apiKey: 'not-a-real-key' },
    });
    assert.equal(r.data.ok, false, JSON.stringify(r.data));
    assert.equal(r.data.unsaved, true, JSON.stringify(r.data));
  });

  await check('a real API key can replace the sign-in token', async () => {
    const admin = await signInToServer(ADMIN, 'ci-apikey');
    await must('/Auth/Keys?App=GuiderrCI', { method: 'POST', token: admin.AccessToken });
    const keys = await must('/Auth/Keys', { token: admin.AccessToken });
    const key = (keys.Items || []).find((k) => k.AppName === 'GuiderrCI')?.AccessToken;
    assert.ok(key, 'API key created');
    const saved = await guiderr('/api/admin/integrations', {
      method: 'PATCH',
      session: adminSession,
      body: { [type]: { enabled: true, url: serverUrl, apiKey: key, serverName: 'CI server' } },
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    const r = await guiderr(`/api/admin/integrations/${type}/test`, { method: 'POST', session: adminSession, body: {} });
    assert.equal(r.data.ok, true, JSON.stringify(r.data));
    const boot = await guiderr('/api/bootstrap', { session: adminSession });
    assert.equal(boot.data.branding.serverName, 'CI server');
  });

  await check('the links work with the API key too', checkLinks);

  await check('the admin enters a user’s e-mail address, and it survives the next sign-in', async () => {
    const bad = await guiderr(`/api/admin/users/${viewerId}`, { method: 'PATCH', session: adminSession, body: { email: 'not-an-address' } });
    assert.equal(bad.status, 400, JSON.stringify(bad.data));
    assert.equal(bad.data.code, 'invalid_email');
    const ok = await guiderr(`/api/admin/users/${viewerId}`, { method: 'PATCH', session: adminSession, body: { email: ' viewer@example.com ' } });
    assert.equal(ok.status, 200, JSON.stringify(ok.data));
    assert.equal(ok.data.email, 'viewer@example.com');
    const again = await login(VIEWER);
    assert.equal(again.data.user.email, 'viewer@example.com', JSON.stringify(again.data));
    const cleared = await guiderr(`/api/admin/users/${viewerId}`, { method: 'PATCH', session: adminSession, body: { email: '' } });
    assert.equal(cleared.data.email, '');
    await guiderr(`/api/admin/users/${viewerId}`, { method: 'PATCH', session: adminSession, body: { email: 'viewer@example.com' } });
  });

  await check('an ordinary user cannot change e-mail addresses', async () => {
    const r = await guiderr(`/api/admin/users/${viewerId}`, { method: 'PATCH', session: viewerSession, body: { email: 'x@example.com' } });
    assert.equal(r.status, 403, JSON.stringify(r.data));
  });

  if (type === 'jellyfin') {
    await check('Quick Connect: a code approved in Jellyfin signs the user in', async () => {
      const start = await guiderr('/api/auth/media/quickconnect', { method: 'POST', body: { type } });
      assert.equal(start.status, 200, JSON.stringify(start.data));
      assert.ok(start.data.secret && start.data.code, JSON.stringify(start.data));
      const waiting = await guiderr(`/api/auth/media/quickconnect/${encodeURIComponent(start.data.secret)}`);
      assert.equal(waiting.data.authenticated, false, JSON.stringify(waiting.data));
      // What the user does in a Jellyfin app where they are signed in.
      const viewer = await signInToServer(VIEWER, 'ci-phone');
      await must(`/QuickConnect/Authorize?code=${encodeURIComponent(start.data.code)}`, { method: 'POST', token: viewer.AccessToken });
      const done = await guiderr(`/api/auth/media/quickconnect/${encodeURIComponent(start.data.secret)}`);
      assert.equal(done.status, 200, JSON.stringify(done.data));
      assert.equal(done.data.authenticated, true, JSON.stringify(done.data));
      assert.equal(done.data.user.id, viewerId);
    });

    await check('Quick Connect: an unknown code has expired', async () => {
      const r = await guiderr('/api/auth/media/quickconnect/not-a-secret');
      assert.equal(r.status, 404);
      assert.equal(r.data.code, 'expired');
    });
  } else {
    await check('Quick Connect is offered for Jellyfin only', async () => {
      const r = await guiderr('/api/auth/media/quickconnect', { method: 'POST', body: { type } });
      assert.equal(r.status, 400, JSON.stringify(r.data));
    });
  }

  await check('the library scan is accepted by the server', async () => {
    const { loadStore } = await import('../../server/store.ts');
    const { refreshJellyfinLikeLibraries } = await import('../../server/jellyfin.ts');
    assert.equal(await refreshJellyfinLikeLibraries(loadStore(), type), true);
  });

  await check('turning off a user’s access ends their session and stops sign-in', async () => {
    const r = await guiderr(`/api/admin/users/${viewerId}`, { method: 'PATCH', session: adminSession, body: { hasServerAccess: false } });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    const boot = await guiderr('/api/bootstrap?auto=0', { session: viewerSession });
    assert.equal(boot.data.currentUser, null);
    const again = await login(VIEWER);
    assert.equal(again.status, 403, JSON.stringify(again.data));
    assert.equal(again.data.code, 'no_server_access');
  });

  await check('the owner’s access cannot be turned off', async () => {
    const boot = await guiderr('/api/bootstrap', { session: adminSession });
    const r = await guiderr(`/api/admin/users/${boot.data.currentUser.id}`, {
      method: 'PATCH',
      session: adminSession,
      body: { hasServerAccess: false },
    });
    const after = await guiderr('/api/bootstrap', { session: adminSession });
    assert.ok(after.data.currentUser, `owner still signed in (PATCH answered ${r.status})`);
  });

  console.log(`\n${passed} checks passed against ${type}.`);
}

try {
  if (step === 'setup') await setup();
  else await testGuiderr();
} catch (err) {
  console.error(err);
  process.exit(1);
}
