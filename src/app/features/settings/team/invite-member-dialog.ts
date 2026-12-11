import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { FormField, FormRoot, email, form, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { ASSIGNABLE_ROLES } from '../../../core/auth/permissions';
import { Dialog } from '../../../shared/ui/dialog';
import { FieldError } from '../../../shared/ui/field-error';
import { TeamApi } from '../../team/data-access/team.api';
import { InviteMemberRequest, Team } from '../../team/data-access/team.models';

/** Invites someone to the workspace by email, with the role they will have. */
@Component({
  selector: 'app-invite-member-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, FormRoot, FormField, FieldError],
  template: `
    <app-dialog title="Invite members" (closed)="closed.emit()">
      <form id="invite-member-form" [formRoot]="inviteForm" class="space-y-4">
        <p>
          They'll get an email with a link to join this workspace. The invitation is valid for 7
          days.
        </p>

        <div>
          <label class="label" for="member-email">Email</label>
          <input
            id="member-email"
            type="email"
            class="input"
            autocomplete="off"
            [formField]="inviteForm.email"
            [attr.aria-invalid]="inviteForm.email().touched() && inviteForm.email().invalid()"
          />
          <app-field-error [field]="inviteForm.email" />
        </div>

        <div>
          <label class="label" for="member-role">Role</label>
          <select
            id="member-role"
            class="input"
            aria-describedby="member-role-hint"
            [formField]="inviteForm.role"
          >
            @for (r of roles; track r.value) {
              <option [value]="r.value">{{ r.label }}</option>
            }
          </select>
          <p id="member-role-hint" class="mt-1.5 text-xs text-muted">{{ roleHint() }}</p>
        </div>
      </form>

      <ng-container dialog-actions>
        <button type="button" class="btn-ghost" (click)="closed.emit()">Cancel</button>
        <button
          type="submit"
          form="invite-member-form"
          class="btn-primary"
          [disabled]="inviteForm().submitting()"
        >
          {{ inviteForm().submitting() ? 'Sending…' : 'Send invitation' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class InviteMemberDialog {
  private readonly api = inject(TeamApi);

  readonly invited = output<{ team: Team; email: string }>();
  readonly closed = output<void>();

  protected readonly roles = ASSIGNABLE_ROLES;

  private readonly model = signal<InviteMemberRequest>({ email: '', role: 'staff' });
  protected readonly roleHint = computed(
    () => this.roles.find((r) => r.value === this.model().role)?.description ?? '',
  );

  protected readonly inviteForm = form(
    this.model,
    (f) => {
      required(f.email, { message: 'Email is required' });
      email(f.email, { message: 'Enter a valid email address' });
    },
    {
      submission: {
        action: async (f) => {
          const request = f().value();
          try {
            const team = await firstValueFrom(this.api.invite(request));
            this.invited.emit({ team, email: request.email.trim().toLowerCase() });
            return undefined;
          } catch (e) {
            // Duplicates (409) or a bad address (422) are shown on the email field.
            return [{ fieldTree: f.email, kind: 'server', message: errorMessage(e) }];
          }
        },
      },
    },
  );
}
