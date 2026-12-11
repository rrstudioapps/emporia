import { Observable } from 'rxjs';
import { InviteMemberRequest, Team, UpdateMemberRequest } from './team.models';

/**
 * Contract for the workspace team. Every change returns the whole team, so the page,
 * the seat counter and the pending invites stay in sync with one response.
 * Errors the UI expects: 403 (role not allowed), 409 (already a member / already invited),
 * 422 (rule broken: no seats left, owner role, changing or removing yourself).
 */
export abstract class TeamApi {
  abstract get(): Observable<Team>;
  abstract invite(request: InviteMemberRequest): Observable<Team>;
  abstract resendInvite(id: string): Observable<Team>;
  abstract revokeInvite(id: string): Observable<Team>;
  abstract updateMember(id: string, changes: UpdateMemberRequest): Observable<Team>;
  abstract removeMember(id: string): Observable<Team>;
}
