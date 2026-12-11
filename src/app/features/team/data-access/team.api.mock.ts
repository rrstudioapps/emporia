import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AccessService } from '../../../core/auth/access.service';
import { AuthService } from '../../../core/auth/auth.service';
import { mockForbidden } from '../../../core/mock/mock-access';
import { mockError, mockResponse } from '../../../core/mock/mock-response';
import { INVITE_TTL_MS, loadTeam, ownerMember, saveTeam, teamSeats } from '../../../core/mock/team-roster';
import { TeamApi } from './team.api';
import { InviteMemberRequest, Team, UpdateMemberRequest } from './team.models';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Fake team backend on the shared roster (core/mock/team-roster.ts), persisted in localStorage.
 * It applies the rules a real server would: role permissions (403), duplicates (409),
 * owner and self-changes (422).
 */
@Injectable()
export class MockTeamApi extends TeamApi {
  private readonly auth = inject(AuthService);
  private readonly access = inject(AccessService);

  get(): Observable<Team> {
    return mockResponse(() => this.snapshot());
  }

  invite({ email, role }: InviteMemberRequest): Observable<Team> {
    const denied = mockForbidden(this.access, 'team.manage');
    if (denied) return denied;
    const address = email.trim().toLowerCase();
    if (!EMAIL.test(address)) return mockError('Enter a valid email address.', 422);
    if ((role as string) === 'owner') return mockError('Ownership cannot be granted by invitation.', 422);
    const team = loadTeam();
    const owner = ownerMember(this.auth.user());
    if ([owner, ...team.members].some((m) => m.email.toLowerCase() === address)) {
      return mockError('This person is already a member of the team.', 409);
    }
    if (team.invites.some((i) => i.email.toLowerCase() === address)) {
      return mockError('This email already has a pending invitation.', 409);
    }
    return mockResponse(() => {
      const now = Date.now();
      team.invites.push({
        id: `inv_${now.toString(36)}`,
        email: address,
        role,
        invitedBy: this.auth.user()?.name ?? owner.name,
        sentAt: new Date(now).toISOString(),
        expiresAt: new Date(now + INVITE_TTL_MS).toISOString(),
      });
      saveTeam(team);
      return this.snapshot();
    });
  }

  resendInvite(id: string): Observable<Team> {
    const denied = mockForbidden(this.access, 'team.manage');
    if (denied) return denied;
    const team = loadTeam();
    const invite = team.invites.find((i) => i.id === id);
    if (!invite) return mockError('This invitation no longer exists.', 404);
    return mockResponse(() => {
      const now = Date.now();
      invite.sentAt = new Date(now).toISOString();
      invite.expiresAt = new Date(now + INVITE_TTL_MS).toISOString();
      saveTeam(team);
      return this.snapshot();
    });
  }

  revokeInvite(id: string): Observable<Team> {
    const denied = mockForbidden(this.access, 'team.manage');
    if (denied) return denied;
    const team = loadTeam();
    if (!team.invites.some((i) => i.id === id)) return mockError('This invitation no longer exists.', 404);
    return mockResponse(() => {
      saveTeam({ ...team, invites: team.invites.filter((i) => i.id !== id) });
      return this.snapshot();
    });
  }

  updateMember(id: string, { role }: UpdateMemberRequest): Observable<Team> {
    const denied = this.memberChange(id, 'change the role of');
    if (denied) return denied;
    if ((role as string) === 'owner') return mockError('There is one owner per workspace; ownership cannot be assigned here.', 422);
    const team = loadTeam();
    return mockResponse(() => {
      saveTeam({ ...team, members: team.members.map((m) => (m.id === id ? { ...m, role } : m)) });
      return this.snapshot();
    });
  }

  removeMember(id: string): Observable<Team> {
    const denied = this.memberChange(id, 'remove');
    if (denied) return denied;
    const team = loadTeam();
    return mockResponse(() => {
      saveTeam({ ...team, members: team.members.filter((m) => m.id !== id) });
      return this.snapshot();
    });
  }

  /** Shared checks for changing or removing a member; null when allowed. */
  private memberChange(id: string, action: string): Observable<never> | null {
    const denied = mockForbidden(this.access, 'team.manage');
    if (denied) return denied;
    const owner = ownerMember(this.auth.user());
    if (id === owner.id) return mockError(`You can't ${action} the workspace owner.`, 422);
    if (!loadTeam().members.some((m) => m.id === id)) return mockError('This member no longer exists.', 404);
    return null;
  }

  private snapshot(): Team {
    const team = loadTeam();
    return { members: [ownerMember(this.auth.user()), ...team.members], invites: team.invites, seats: teamSeats() };
  }
}
