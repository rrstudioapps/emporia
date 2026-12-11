import { UserRole } from '../../../core/auth/auth.models';

/** A person who works in this workspace (not a store customer). */
export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string;
  /** ISO date; null if the member never signed in. */
  lastActiveAt: string | null;
  joinedAt: string;
  twoFactorEnabled: boolean;
}

export interface TeamInvite {
  id: string;
  email: string;
  /** Never 'owner': ownership is not granted by invitation. */
  role: Exclude<UserRole, 'owner'>;
  /** Name of the member who sent it. */
  invitedBy: string;
  sentAt: string;
  expiresAt: string;
}

export interface TeamSeats {
  /** Members plus pending invites. */
  used: number;
  /** null = unlimited (Emporia has no seat limit). */
  limit: number | null;
}

export interface Team {
  members: TeamMember[];
  invites: TeamInvite[];
  seats: TeamSeats;
}

export interface InviteMemberRequest {
  email: string;
  role: Exclude<UserRole, 'owner'>;
}

export interface UpdateMemberRequest {
  role: Exclude<UserRole, 'owner'>;
}
