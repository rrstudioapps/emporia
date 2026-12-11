import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/api/api.config';
import { TeamApi } from './team.api';
import { InviteMemberRequest, Team, UpdateMemberRequest } from './team.models';

/**
 * Expects (each returns the updated Team):
 *   GET    {baseUrl}/team
 *   POST   {baseUrl}/team/invites              InviteMemberRequest
 *   POST   {baseUrl}/team/invites/:id/resend
 *   DELETE {baseUrl}/team/invites/:id
 *   PATCH  {baseUrl}/team/members/:id          UpdateMemberRequest
 *   DELETE {baseUrl}/team/members/:id
 * The server must enforce the same role rules as the UI (see core/auth/permissions.ts).
 */
@Injectable()
export class HttpTeamApi extends TeamApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  get(): Observable<Team> {
    return this.http.get<Team>(`${this.baseUrl}/team`);
  }

  invite(request: InviteMemberRequest): Observable<Team> {
    return this.http.post<Team>(`${this.baseUrl}/team/invites`, request);
  }

  resendInvite(id: string): Observable<Team> {
    return this.http.post<Team>(`${this.baseUrl}/team/invites/${encodeURIComponent(id)}/resend`, {});
  }

  revokeInvite(id: string): Observable<Team> {
    return this.http.delete<Team>(`${this.baseUrl}/team/invites/${encodeURIComponent(id)}`);
  }

  updateMember(id: string, changes: UpdateMemberRequest): Observable<Team> {
    return this.http.patch<Team>(`${this.baseUrl}/team/members/${encodeURIComponent(id)}`, changes);
  }

  removeMember(id: string): Observable<Team> {
    return this.http.delete<Team>(`${this.baseUrl}/team/members/${encodeURIComponent(id)}`);
  }
}
