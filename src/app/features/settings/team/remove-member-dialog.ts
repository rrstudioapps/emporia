import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { Icon } from '../../../shared/ui/icon';
import { TeamApi } from '../../team/data-access/team.api';
import { Team, TeamMember } from '../../team/data-access/team.models';

/** Asks for confirmation, then removes a member from the workspace. */
@Component({
  selector: 'app-remove-member-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, Icon],
  template: `
    <app-dialog [title]="'Remove ' + member().name + ' from the team?'" (closed)="closed.emit()">
      <div class="space-y-3">
        <p>
          <b>{{ member().name }}</b> ({{ member().email }}) loses access to this workspace
          immediately.
        </p>
        @if (error(); as err) {
          <div
            class="flex items-start gap-2 rounded-lg bg-bad-soft px-3.5 py-3 text-bad"
            role="alert"
          >
            <app-icon name="circle-alert" [size]="16" class="mt-0.5" />
            {{ err }}
          </div>
        }
      </div>

      <ng-container dialog-actions>
        <button type="button" class="btn-ghost" (click)="closed.emit()">Cancel</button>
        <button type="button" class="btn-danger" [disabled]="busy()" (click)="confirm()">
          <app-icon name="trash" [size]="16" />
          {{ busy() ? 'Removing…' : 'Remove member' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class RemoveMemberDialog {
  private readonly api = inject(TeamApi);

  readonly member = input.required<TeamMember>();
  readonly removed = output<Team>();
  readonly closed = output<void>();

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async confirm(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.removed.emit(await firstValueFrom(this.api.removeMember(this.member().id)));
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
