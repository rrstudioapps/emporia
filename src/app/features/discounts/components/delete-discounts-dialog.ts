import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { Icon } from '../../../shared/ui/icon';
import { DiscountsApi } from '../data-access/discounts.api';
import { DiscountBulkResult } from '../data-access/discounts.models';

/** Asks for confirmation before deleting one or more codes. Orders already placed keep the code used. */
@Component({
  selector: 'app-delete-discounts-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, Icon],
  template: `
    <app-dialog [title]="title()" (closed)="closed.emit()">
      <div class="space-y-3">
        @if (codes().length === 1) {
          <p>
            <b class="font-mono text-ink">{{ codes()[0] }}</b> will stop working at checkout.
          </p>
        } @else {
          <p>These {{ codes().length }} codes will stop working at checkout.</p>
        }
        <p>Orders that already used them keep the code and the discount.</p>
        <p class="text-muted">This can't be undone. To keep a code, disable it instead.</p>
        @if (error(); as err) {
          <div class="flex items-start gap-2 rounded-lg bg-bad-soft px-3.5 py-3 text-bad" role="alert">
            <app-icon name="circle-alert" [size]="16" class="mt-0.5" />
            {{ err }}
          </div>
        }
      </div>

      <ng-container dialog-actions>
        <button type="button" class="btn-ghost" (click)="closed.emit()">Keep</button>
        <button type="button" class="btn-danger" [disabled]="busy()" (click)="confirm()">
          <app-icon name="trash" [size]="16" />
          {{ busy() ? 'Deleting…' : codes().length === 1 ? 'Delete code' : 'Delete ' + codes().length + ' codes' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class DeleteDiscountsDialog {
  private readonly api = inject(DiscountsApi);

  readonly codes = input.required<string[]>();
  readonly deleted = output<DiscountBulkResult>();
  readonly closed = output<void>();

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly title = computed(() =>
    this.codes().length === 1 ? 'Delete discount code?' : `Delete ${this.codes().length} discount codes?`,
  );

  protected async confirm(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.deleted.emit(await firstValueFrom(this.api.bulk('delete', this.codes())));
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
