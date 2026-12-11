import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { FieldError } from '../../../shared/ui/field-error';
import { Icon } from '../../../shared/ui/icon';
import { formatPrice } from '../../../shared/utils/money';
import { OrdersApi } from '../data-access/orders.api';
import { CancelRequest, OrderDetail } from '../data-access/orders.models';

/** Asks for confirmation before cancelling an order not yet shipped. */
@Component({
  selector: 'app-cancel-order-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, FormRoot, FormField, FieldError, Icon],
  template: `
    <app-dialog [title]="'Cancel order #' + order().number + '?'" (closed)="closed.emit()">
      <form id="cancel-order-form" [formRoot]="cancelForm" class="space-y-4">
        <p>
          The order won't be shipped.
          @if (order().paymentStatus === 'paid') {
            The customer is refunded <b class="text-ink">{{ refund() }}</b> in full.
          } @else {
            Nothing was charged, so there is nothing to refund.
          }
          This can't be undone.
        </p>

        <div>
          <label class="label" for="cancel-reason">Reason (optional)</label>
          <input
            id="cancel-reason"
            class="input"
            autocomplete="off"
            [formField]="cancelForm.reason"
          />
          <app-field-error [field]="cancelForm.reason" />
        </div>

        <label class="flex items-center justify-between gap-3">
          <span>
            <span class="block font-medium text-ink">Restock items</span>
            <span class="block text-xs text-muted">Put the items back in stock.</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            class="switch shrink-0"
            [formField]="cancelForm.restock"
          />
        </label>

        @if (error(); as err) {
          <div
            class="flex items-start gap-2 rounded-lg bg-bad-soft px-3.5 py-3 text-bad"
            role="alert"
          >
            <app-icon name="circle-alert" [size]="16" class="mt-0.5" />
            {{ err }}
          </div>
        }
      </form>

      <ng-container dialog-actions>
        <button type="button" class="btn-ghost" (click)="closed.emit()">Keep order</button>
        <button
          type="submit"
          form="cancel-order-form"
          class="btn-danger"
          [disabled]="cancelForm().submitting()"
        >
          {{ cancelForm().submitting() ? 'Cancelling…' : 'Cancel order' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class CancelOrderDialog {
  private readonly api = inject(OrdersApi);

  readonly order = input.required<OrderDetail>();
  readonly done = output<OrderDetail>();
  readonly closed = output<void>();

  protected readonly error = signal<string | null>(null);
  protected readonly refund = () => formatPrice(this.order().refundable);

  private readonly model = signal<CancelRequest>({ reason: '', restock: true });

  protected readonly cancelForm = form(
    this.model,
    (f) => {
      maxLength(f.reason, 200, { message: 'Use at most 200 characters' });
    },
    {
      submission: {
        action: async (f) => {
          this.error.set(null);
          try {
            this.done.emit(await firstValueFrom(this.api.cancel(this.order().id, f().value())));
          } catch (e) {
            this.error.set(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );
}
