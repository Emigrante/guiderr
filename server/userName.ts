import type { UserAccount } from '../src/types.ts';
import type { StoredDatabase } from './store.ts';

const MAX_NAME = 60;

/** The user's name on the media server, which can differ from the name an administrator gave them here. */
export function accountName(user: UserAccount): string {
  return user.serverUsername || user.username;
}

/** Wishes carry the name of who made them, so they get the new one too. */
function rename(db: StoredDatabase, user: UserAccount, name: string): void {
  user.username = name;
  user.avatarInitials = name.slice(0, 2).toUpperCase();
  for (const r of db.requests) if (r.userId === user.id) r.username = name;
}

/** At sign-in: a name changed on the media server is changed here as well, unless an administrator chose another. */
export function followServerName(db: StoredDatabase, user: UserAccount, name: string): void {
  if (!name) return;
  user.serverUsername = name;
  if (!user.customName && user.username !== name) rename(db, user, name);
}

/** An administrator names the user in Guiderr. Empty goes back to the name on the media server. */
export function setCustomName(db: StoredDatabase, user: UserAccount, input: string): void {
  const name = input.replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, MAX_NAME).trim();
  // Until the first name is chosen here, the one shown is the one from the media server.
  user.serverUsername ||= user.username;
  if (name && name !== user.serverUsername) user.customName = true;
  else delete user.customName;
  rename(db, user, user.customName ? name : user.serverUsername);
}
