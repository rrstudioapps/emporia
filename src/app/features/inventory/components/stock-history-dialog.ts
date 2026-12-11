import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { Icon } from '../../../shared/ui/icon';
import { LoadError } from '../../../shared/ui/load-error';
import { InventoryApi } from '../data-access/inventory.api';
import { ADJUST_REASONS, InventoryItem, StockMovement } from '../data-access/inventory.models';
import { StockLevelBadge } from './stock-level-badge';

/** Movement history of a variant: corrections, sales, refunds and cancellations with restock. */
@Component({
  selector: 'app-stock-history-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, Icon, LoadError, RouterLink, DatePipe, StockLevelBadge],
  template: `
    <app-dialog title="Stock history" (closed)="closed.emit()">
      <p class="mb-3">
        <b class="text-ink">{{ item().productName }}</b>
        @if (item().variantTitle !== 'Default') {
          <span> · {{ item().variantTitle }}</span>
        }
        <span class="block text-xs text-muted">{{ item().sku }}</span>
      </p>

      @if (history.error(); as err) {
        <app-load-error [message]="message(err)" (retry)="history.reload()" />
      } @else if (history.value(); as h) {
        <p class="tabular mb-3 flex items-center gap-2">
          <span class="text-muted">Available now</span>
          <b class="text-ink">{{ h.item.available }}</b>
          <app-stock-level-badge [level]="h.item.level" />
        </p>
        <ul class="-mx-5 max-h-80 divide-y divide-line overflow-y-auto border-y border-line" aria-label="Stock movements">
          @for (m of h.movements; track m.id) {
            <li class="flex items-start justify-between gap-3 px-5 py-2.5">
              <span class="min-w-0">
                <span class="block font-medium text-ink">
                  {{ title(m) }}
                  @if (m.orderId) {
                    <a [routerLink]="['/orders', m.orderId]" class="hover:underline">#{{ m.orderNumber }}</a>
                  }
                </span>
                <span class="block text-xs text-muted">
                  {{ m.at | date: 'MMM d, y, h:mm a' }}
                  @if (m.user) {
                    · {{ m.user }}
                  }
                </span>
                @if (m.note) {
                  <span class="block text-xs text-ink-2">{{ m.note }}</span>
                }
              </span>
              <span class="tabular shrink-0 font-semibold" [class]="m.delta > 0 ? 'text-good' : 'text-bad'">
                <span class="sr-only">{{ m.delta > 0 ? 'Added' : 'Removed' }}</span>
                {{ m.delta > 0 ? '+' : '−' }}{{ abs(m.delta) }}
              </span>
            </li>
          } @empty {
            <li class="px-5 py-8 text-center text-muted">No movements yet.</li>
          }
        </ul>
        @if (h.total > h.movements.length) {
          <p class="mt-3 text-xs text-muted">Showing the latest {{ h.movements.length }} of {{ h.total }} movements.</p>
        }
      } @else {
        <div class="space-y-2" aria-hidden="true">
          @for (i of [1, 2, 3, 4]; track i) {
            <div class="h-10 animate-pulse rounded-md bg-surface-2"></div>
          }
        </div>
      }
      <ng-container dialog-actions>
        <button type="button" class="btn-secondary" (click)="closed.emit()">
          <app-icon name="x" [size]="16" /> Close
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class StockHistoryDialog {
  private readonly api = inject(InventoryApi);

  readonly item = input.required<InventoryItem>();
  readonly closed = output<void>();

  protected readonly message = errorMessage;
  protected readonly abs = Math.abs;
  protected readonly history = rxResource({
    params: () => this.item().sku,
    stream: ({ params }) => this.api.history(params),
  });

  protected title(m: StockMovement): string {
    switch (m.kind) {
      case 'sale':
        return 'Sale · order';
      case 'refund':
        return 'Refund restock · order';
      case 'cancellation':
        return 'Cancellation restock · order';
      case 'adjustment':
        return `Adjustment · ${ADJUST_REASONS.find((r) => r.value === m.reason)?.label ?? 'Other'}`;
    }
  }
}
