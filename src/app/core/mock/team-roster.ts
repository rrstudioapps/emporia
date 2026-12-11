import { AccountUser } from '../auth/auth.models';
import { storage } from '../storage/local-storage';
import type { TeamInvite, TeamMember, TeamSeats } from '../../features/team/data-access/team.models';

/**
 * Single source of the mock workspace team. Persisted in localStorage.
 * The owner is always the signed-in account; the other members are stored here.
 */
const KEY = 'mock.team';
const DAY = 24 * 60 * 60 * 1000;
/** Invitations are valid for 7 days. */
export const INVITE_TTL_MS = 7 * DAY;

interface StoredTeam {
  members: TeamMember[];
  invites: TeamInvite[];
}

const ago = (days: number, hours = 0) => new Date(Date.now() - days * DAY - hours * 3_600_000).toISOString();
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

function seed(): StoredTeam {
  return {
    members: [
      { id: 'mem_priya', name: 'Priya Raman', email: 'priya.raman@emporia.app', role: 'admin', lastActiveAt: ago(0, 2), joinedAt: ago(410), twoFactorEnabled: true },
      { id: 'mem_daniel', name: 'Daniel Okafor', email: 'daniel.okafor@emporia.app', role: 'admin', lastActiveAt: ago(1, 5), joinedAt: ago(320), twoFactorEnabled: true },
      { id: 'mem_sofia', name: 'Sofia Marchetti', email: 'sofia.marchetti@emporia.app', role: 'staff', lastActiveAt: ago(0, 6), joinedAt: ago(190), twoFactorEnabled: false },
      { id: 'mem_lukas', name: 'Lukas Weber', email: 'lukas.weber@emporia.app', role: 'staff', lastActiveAt: ago(6), joinedAt: ago(95), twoFactorEnabled: true },
      { id: 'mem_hannah', name: 'Hannah Kim', email: 'hannah.kim@emporia.app', role: 'viewer', lastActiveAt: null, joinedAt: ago(3), twoFactorEnabled: false },
    ],
    invites: [
      { id: 'inv_jordan', email: 'jordan.lee@emporia.app', role: 'staff', invitedBy: 'Priya Raman', sentAt: ago(2), expiresAt: inDays(5) },
      { id: 'inv_emma', email: 'emma.novak@emporia.app', role: 'viewer', invitedBy: 'Daniel Okafor', sentAt: ago(9), expiresAt: ago(2) },
    ],
  };
}

export function loadTeam(): StoredTeam {
  return storage.get<StoredTeam>(KEY, seed());
}

export function saveTeam(team: StoredTeam): void {
  storage.set(KEY, team);
}

/** The signed-in account as the workspace owner. */
export function ownerMember(user: AccountUser | null): TeamMember {
  return {
    id: user?.id ?? 'usr_demo',
    name: user?.name ?? 'Alex Morgan',
    email: user?.email ?? 'demo@emporia.app',
    role: 'owner',
    avatarUrl: user?.avatarUrl,
    lastActiveAt: new Date().toISOString(),
    joinedAt: ago(540),
    twoFactorEnabled: true,
  };
}

/** Owner + stored members + pending invites. Emporia has no seat limit (limit: null = unlimited). */
export function teamSeats(): TeamSeats {
  const team = loadTeam();
  return { used: 1 + team.members.length + team.invites.length, limit: null };
}
