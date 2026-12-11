import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { AccessService } from '../../../core/auth/access.service';
import { ASSIGNABLE_ROLES, ROLE_OPTIONS, roleLabel } from '../../../core/auth/permissions';
import { AuthService } from '../../../core/auth/auth.service';
import { Avatar } from '../../../shared/ui/avatar';
import { Icon } from '../../../shared/ui/icon';
import { LoadError } from '../../../shared/ui/load-error';
import { ToastService } from '../../../shared/ui/toast.service';
import { fmt } from '../../../shared/utils/format';
import { TeamApi } from '../../team/data-access/team.api';
import { Team, TeamInvite, TeamMember } from '../../team/data-access/team.models';
import { SettingsCard } from '../settings-card';
import { InviteMemberDialog } from './invite-member-dialog';
import { RemoveMemberDialog } from './remove-member-dialog';

const DAY = 24 * 60 * 60 * 1000;

@Component({
  selector: 'app-team-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    Avatar,
    Icon,
    LoadError,
    SettingsCard,
    InviteMemberDialog,
    RemoveMemberDialog,
  ],
  template: `
    <div class="space-y-6">
      @if (resource.error(); as err) {
        <app-load-error [message]="message(err)" (retry)="resource.reload()" />
      }

      @if (!canManage()) {
        <p class="flex items-start gap-2 rounded-lg bg-surface-2 px-4 py-3 text-sm text-ink-2">
          <app-icon name="lock" [size]="16" class="mt-0.5 shrink-0" />
          Only Owners and Admins can invite or change members.
        </p>
      }

      @if (team(); as data) {
        <!-- Members -->
        <section class="card" aria-labelledby="members-title">
          <div class="card-header">
            <div>
              <h2 id="members-title" class="card-title">Members</h2>
              <p class="tabular text-xs text-muted">{{ seatsLabel(data) }}</p>
            </div>
            @if (canManage()) {
              <button type="button" class="btn-primary" (click)="inviting.set(true)">
                <app-icon name="user-plus" [size]="16" /> Invite members
              </button>
            }
          </div>

          <!-- Phones: one card per member -->
          <ul class="divide-y divide-line sm:hidden" role="list" aria-label="Team members">
            @for (m of data.members; track m.id) {
              <li class="space-y-3 px-5 py-4">
                <div class="flex items-center gap-3">
                  <app-avatar [name]="m.name" [src]="m.avatarUrl" />
                  <div class="min-w-0 flex-1">
                    <p class="truncate font-medium">
                      {{ m.name }}
                      @if (isMe(m)) {
                        <span class="badge bg-accent-soft text-accent">You</span>
                      }
                    </p>
                    <p class="truncate text-xs text-muted">{{ m.email }}</p>
                  </div>
                </div>
                <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div>
                    <dt class="text-xs text-muted">Role</dt>
                    <dd>
                      <ng-container *ngTemplateOutlet="roleCell; context: { $implicit: m }" />
                    </dd>
                  </div>
                  <div>
                    <dt class="text-xs text-muted">2FA</dt>
                    <dd>
                      <ng-container *ngTemplateOutlet="twoFactorCell; context: { $implicit: m }" />
                    </dd>
                  </div>
                  <div class="col-span-2">
                    <dt class="text-xs text-muted">Last active</dt>
                    <dd class="text-ink-2">{{ lastActive(m) }}</dd>
                  </div>
                </dl>
                @if (canEdit(m)) {
                  <div>
                    <ng-container *ngTemplateOutlet="removeButton; context: { $implicit: m }" />
                  </div>
                }
              </li>
            }
          </ul>

          <!-- Table (from 640px) -->
          <div class="hidden overflow-x-auto sm:block">
            <table class="table min-w-[720px]">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Role</th>
                  <th>2FA</th>
                  <th>Last active</th>
                  <th class="w-28"><span class="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                @for (m of data.members; track m.id) {
                  <tr>
                    <td>
                      <div class="flex items-center gap-3">
                        <app-avatar [name]="m.name" [src]="m.avatarUrl" />
                        <div class="min-w-0">
                          <p class="truncate font-medium">
                            {{ m.name }}
                            @if (isMe(m)) {
                              <span class="badge ml-1 bg-accent-soft text-accent">You</span>
                            }
                          </p>
                          <p class="truncate text-xs text-muted">{{ m.email }}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <ng-container *ngTemplateOutlet="roleCell; context: { $implicit: m }" />
                    </td>
                    <td>
                      <ng-container *ngTemplateOutlet="twoFactorCell; context: { $implicit: m }" />
                    </td>
                    <td class="text-ink-2">{{ lastActive(m) }}</td>
                    <td class="text-right">
                      @if (canEdit(m)) {
                        <ng-container *ngTemplateOutlet="removeButton; context: { $implicit: m }" />
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        <!-- Pending invitations -->
        <app-settings-card
          title="Pending invitations"
          description="People who were invited but have not joined yet. They stay here until they join or you revoke the invitation."
        >
          <ul class="-my-3 divide-y divide-line" role="list" aria-label="Pending invitations">
            @for (inv of data.invites; track inv.id) {
              <li class="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span
                  class="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-2 text-ink-2"
                >
                  <app-icon name="mail" />
                </span>
                <div class="min-w-0 flex-1 basis-56">
                  <p class="truncate text-sm font-medium">
                    {{ inv.email }}
                    <span class="badge ml-1 bg-surface-2 text-ink-2">{{ roleName(inv.role) }}</span>
                  </p>
                  <p class="text-xs text-muted">
                    Invited by {{ inv.invitedBy }} · sent {{ relative(inv.sentAt) }}
                  </p>
                  <p class="mt-1 text-xs">
                    @if (isExpired(inv)) {
                      <span class="badge bg-warn-soft text-warn"
                        ><app-icon name="circle-alert" [size]="12" /> Expired</span
                      >
                    } @else {
                      <span class="inline-flex items-center gap-1.5 text-ink-2">
                        <app-icon name="clock" [size]="12" /> {{ expiresIn(inv) }}
                      </span>
                    }
                  </p>
                </div>
                @if (canManage()) {
                  <div class="flex gap-1">
                    <button
                      type="button"
                      class="btn-secondary h-8"
                      [attr.aria-label]="'Resend invitation to ' + inv.email"
                      [disabled]="busy()"
                      (click)="resend(inv)"
                    >
                      Resend
                    </button>
                    <button
                      type="button"
                      class="btn-ghost h-8 text-bad hover:bg-bad-soft hover:text-bad"
                      [attr.aria-label]="'Revoke invitation to ' + inv.email"
                      [disabled]="busy()"
                      (click)="revoke(inv)"
                    >
                      Revoke
                    </button>
                  </div>
                }
              </li>
            } @empty {
              <li class="py-3 text-sm text-muted">No pending invitations.</li>
            }
          </ul>
        </app-settings-card>

        <!-- Roles legend -->
        <app-settings-card title="Roles" description="What each role is meant for.">
          <dl class="grid gap-4 sm:grid-cols-2">
            @for (r of roleOptions; track r.value) {
              <div>
                <dt class="text-sm font-medium">{{ r.label }}</dt>
                <dd class="mt-0.5 text-sm text-ink-2">{{ r.description }}</dd>
              </div>
            }
          </dl>
        </app-settings-card>
      } @else if (resource.isLoading()) {
        <div class="space-y-6" aria-busy="true" aria-label="Loading team">
          <div class="card h-72 animate-pulse bg-surface-2/50"></div>
          <div class="card h-40 animate-pulse bg-surface-2/50"></div>
        </div>
      }
    </div>

    <ng-template #roleCell let-m>
      @if (canEdit(m)) {
        <select
          class="input w-32"
          [attr.aria-label]="'Role for ' + m.name"
          [disabled]="busy()"
          (change)="changeRole(m, $any($event.target))"
        >
          @for (r of assignable; track r.value) {
            <option [value]="r.value" [selected]="r.value === m.role">{{ r.label }}</option>
          }
        </select>
      } @else {
        <span class="badge bg-surface-2 text-ink-2">{{ roleName(m.role) }}</span>
      }
    </ng-template>

    <ng-template #twoFactorCell let-m>
      @if (m.twoFactorEnabled) {
        <span class="inline-flex items-center gap-1.5 text-sm text-good"
          ><app-icon name="shield" [size]="14" /> Enabled</span
        >
      } @else {
        <span class="inline-flex items-center gap-1.5 text-sm text-warn"
          ><app-icon name="circle-alert" [size]="14" /> Not enabled</span
        >
      }
    </ng-template>

    <ng-template #removeButton let-m>
      <button
        type="button"
        class="btn-ghost h-8 text-bad hover:bg-bad-soft hover:text-bad"
        [attr.aria-label]="'Remove ' + m.name"
        [disabled]="busy()"
        (click)="removing.set(m)"
      >
        <app-icon name="trash" [size]="14" /> Remove
      </button>
    </ng-template>

    @if (inviting()) {
      <app-invite-member-dialog (invited)="invited($event)" (closed)="inviting.set(false)" />
    }

    @if (removing(); as member) {
      <app-remove-member-dialog
        [member]="member"
        (removed)="removed(member, $event)"
        (closed)="removing.set(null)"
      />
    }
  `,
})
export class TeamSettings {
  private readonly api = inject(TeamApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  protected readonly access = inject(AccessService);

  protected readonly message = errorMessage;
  protected readonly relative = fmt.relative;
  protected readonly roleName = roleLabel;
  protected readonly roleOptions = ROLE_OPTIONS;
  protected readonly assignable = ASSIGNABLE_ROLES;

  protected readonly resource = rxResource({ stream: () => this.api.get() });
  protected readonly team = linkedSignal<Team | undefined>(() =>
    this.resource.hasValue() ? this.resource.value() : undefined,
  );
  protected readonly busy = signal(false);
  protected readonly inviting = signal(false);
  protected readonly removing = signal<TeamMember | null>(null);

  protected readonly canManage = computed(() => this.access.can('team.manage'));

  protected isMe(member: TeamMember): boolean {
    return member.id === this.auth.user()?.id;
  }

  /** Roles and removal can be changed for everyone but the owner and yourself. */
  protected canEdit(member: TeamMember): boolean {
    return this.canManage() && member.role !== 'owner' && !this.isMe(member);
  }

  protected lastActive(member: TeamMember): string {
    return member.lastActiveAt ? fmt.relative(member.lastActiveAt) : 'Never';
  }

  protected seatsLabel({ seats }: Team): string {
    return `${seats.used} ${seats.used === 1 ? 'person' : 'people'} · members and pending invitations`;
  }

  protected isExpired(invite: TeamInvite): boolean {
    return new Date(invite.expiresAt).getTime() <= Date.now();
  }

  protected expiresIn(invite: TeamInvite): string {
    const days = Math.ceil((new Date(invite.expiresAt).getTime() - Date.now()) / DAY);
    return days <= 1 ? 'Expires in less than a day' : `Expires in ${days} days`;
  }

  protected invited({ team, email }: { team: Team; email: string }): void {
    this.inviting.set(false);
    this.team.set(team);
    this.toast.success(`Invitation sent to ${email}.`);
  }

  protected removed(member: TeamMember, team: Team): void {
    this.removing.set(null);
    this.team.set(team);
    this.toast.success(`${member.name} was removed from the team.`);
  }

  protected resend(invite: TeamInvite): Promise<boolean> {
    return this.run(
      () => this.api.resendInvite(invite.id),
      `Invitation resent to ${invite.email}.`,
    );
  }

  protected revoke(invite: TeamInvite): Promise<boolean> {
    return this.run(
      () => this.api.revokeInvite(invite.id),
      `Invitation to ${invite.email} revoked.`,
    );
  }

  /** Applies the new role right away; if the server refuses, the select goes back to the current one. */
  protected async changeRole(member: TeamMember, select: HTMLSelectElement): Promise<void> {
    const role = select.value as Exclude<TeamMember['role'], 'owner'>;
    const ok = await this.run(
      () => this.api.updateMember(member.id, { role }),
      `${member.name} is now ${roleLabel(role)}.`,
    );
    if (!ok) select.value = member.role;
  }

  private async run(call: () => ReturnType<TeamApi['get']>, success: string): Promise<boolean> {
    this.busy.set(true);
    try {
      this.team.set(await firstValueFrom(call()));
      this.toast.success(success);
      return true;
    } catch (e) {
      this.toast.error(errorMessage(e));
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
