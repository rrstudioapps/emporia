import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { Icon } from '../../../shared/ui/icon';
import { DevelopersApi } from '../../developers/data-access/developers.api';
import { Developers, Webhook } from '../../developers/data-access/developers.models';

/** Asks for confirmation, then deletes a webhook endpoint and its delivery history. */
@Component({
  selector: 'app-delete-webhook-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, Icon],
  template: `
    <app-dialog title="Delete this endpoint?" (closed)="closed.emit()">
      <div class="space-y-3">
        <p>
          <b class="break-all font-mono text-xs">{{ webhook().url }}</b> stops receiving events
          immediately and its delivery history is removed.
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
          {{ busy() ? 'Deleting…' : 'Delete endpoint' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class DeleteWebhookDialog {
  private readonly api = inject(DevelopersApi);

  readonly webhook = input.required<Webhook>();
  readonly deleted = output<Developers>();
  readonly closed = output<void>();

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async confirm(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.deleted.emit(await firstValueFrom(this.api.deleteWebhook(this.webhook().id)));
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
