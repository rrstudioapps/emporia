import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { Icon } from '../../../shared/ui/icon';
import { DevelopersApi } from '../../developers/data-access/developers.api';
import { ApiKey, Developers } from '../../developers/data-access/developers.models';

/** Asks for confirmation, then revokes an API key for good. */
@Component({
  selector: 'app-revoke-api-key-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, Icon],
  template: `
    <app-dialog [title]="'Revoke ' + apiKey().name + '?'" (closed)="closed.emit()">
      <div class="space-y-3">
        <p>
          Revoke <b>{{ apiKey().name }}</b
          >? Apps using this key will stop working immediately.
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
          {{ busy() ? 'Revoking…' : 'Revoke key' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class RevokeApiKeyDialog {
  private readonly api = inject(DevelopersApi);

  readonly apiKey = input.required<ApiKey>();
  readonly revoked = output<Developers>();
  readonly closed = output<void>();

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async confirm(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.revoked.emit(await firstValueFrom(this.api.revokeKey(this.apiKey().id)));
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
