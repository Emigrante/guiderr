// Tests that a store from Guiderr 1.x (Plex only) carries over to 2.0.
//
//   node .github/scripts/migration-test.mjs make-old   turns data/store.json into the 1.x shape, with an owner
//   node .github/scripts/migration-test.mjs check <guiderr url>
//
// Run make-old while Guiderr is stopped, then start it and run check.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const STORE = 'data/store.json';
const SESSION = 'ci-old-session';
const OWNER = { id: 'usr-old-owner', plexId: 'plex-1234567', username: 'old-plex-admin' };
const USER = { id: 'usr-old-user', plexId: 'plex-7654321', username: 'old-plex-user' };
const [, , step, guiderrUrl] = process.argv;

if (step === 'make-old') {
  const db = JSON.parse(fs.readFileSync(STORE, 'utf8'));
  const person = (p, role, access) => ({
    id: p.id,
    plexId: p.plexId,
    username: p.username,
    email: '',
    avatarInitials: p.username.slice(0, 2).toUpperCase(),
    role,
    hasPlexServerAccess: access,
    language: null,
    movieQuota: { ...db.settings.defaultMovieQuota },
    tvQuota: { ...db.settings.defaultTvQuota },
    permissions: { ...db.settings.defaultPermissions },
    movieQuotaUsed: 0,
    tvQuotaUsed: 0,
    lastLoginAt: new Date().toISOString(),
  });
  db.ownerPlexId = OWNER.plexId;
  delete db.ownerUserId;
  delete db.mediaServer;
  delete db.integrations.jellyfin;
  delete db.integrations.emby;
  db.integrations.plex.url = 'http://192.168.1.10:32400';
  db.integrations.plex.extra.serverName = 'Old Plex';
  db.branding.serverName = 'Old Plex';
  db.users = [person(OWNER, 'admin', true), person(USER, 'user', false)];
  db.sessions = {
    [SESSION]: { userId: OWNER.id, createdAt: new Date().toISOString() },
    [`${SESSION}-user`]: { userId: USER.id, createdAt: new Date().toISOString() },
  };
  fs.writeFileSync(STORE, JSON.stringify(db, null, 2));
  console.log('store.json is now in the 1.x shape');
} else if (step === 'check') {
  const get = async (session) => {
    const res = await fetch(`${guiderrUrl}/api/bootstrap?auto=0`, { headers: session ? { 'x-session-id': session } : {} });
    assert.equal(res.status, 200);
    return res.json();
  };
  const boot = await get(SESSION);
  assert.equal(boot.ownerClaimed, true, 'the owner is kept');
  assert.equal(boot.mediaServer, 'plex', 'an old installation is a Plex installation');
  assert.equal(boot.currentUser?.username, OWNER.username, 'the owner is still signed in');
  assert.equal(boot.currentUser.role, 'admin');
  assert.equal(boot.integrations.plex.url, 'http://192.168.1.10:32400');
  assert.ok(boot.integrations.jellyfin && boot.integrations.emby, 'the new endpoints exist');
  assert.equal(boot.branding.serverName, 'Old Plex');
  const user = boot.users.find((u) => u.id === USER.id);
  assert.equal(user.hasServerAccess, false, 'turned-off access is kept');
  assert.equal((await get(`${SESSION}-user`)).currentUser, null, 'the user without access stays out');
  const db = JSON.parse(fs.readFileSync(STORE, 'utf8'));
  if (!('ownerPlexId' in db)) {
    // Written back once something was saved.
    assert.equal(db.ownerUserId, OWNER.plexId);
  }
  console.log('The 1.x store carried over to 2.0.');
} else {
  console.error('usage: migration-test.mjs make-old | check <guiderr url>');
  process.exit(2);
}
