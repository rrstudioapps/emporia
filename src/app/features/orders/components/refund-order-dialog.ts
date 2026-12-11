import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormField, FormRoot, form, maxLength, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { FieldError } from '../../../shared/ui/field-error';
import { Icon } from '../../../shared/ui/icon';
import { centsToInput, formatPrice, inputToCents } from '../../../shared/utils/money';
import { OrdersApi } from '../data-access/orders.api';
import { OrderDetail } from '../data-access/orders.models';

/** Full or partial refund: the amount starts at the refundable total and can be lowered. */
@Component({
  selector: 'app-refund-order-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, FormRoot, FormField, FieldError, Icon],
  template: `
    <app-dialog [title]="'Refund order #' + order().number" (closed)="closed.emit()">
      <form id="refund-order-form" [formRoot]="refundForm" class="space-y-4">
        <p>
          Up to <b class="text-ink">{{ refundable() }}</b> can still be refunded to the customer.
          Lower the amount for a partial refund.
        </p>

        <div>
          <label class="label" for="refund-amount">Amount (EUR)</label>
          <input
            id="refund-amount"
            class="input tabular"
            inputmode="decimal"
            autocomplete="off"
            [formField]="refundForm.amount"
            [attr.aria-invalid]="refundForm.amount().touched() && refundForm.amount().invalid()"
          />
          <app-field-error [field]="refundForm.amount" />
        </div>

        <div>
          <label class="label" for="refund-reason">Reason (optional)</label>
          <input
            id="refund-reason"
            class="input"
            autocomplete="off"
            [formField]="refundForm.reason"
          />
          <app-field-error [field]="refundForm.reason" />
        </div>

        <label class="flex items-center justify-between gap-3">
          <span>
            <span class="block font-medium text-ink">Restock items</span>
            <span class="block text-xs text-muted">Put the refunded items back in stock.</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            class="switch shrink-0"
            [formField]="refundForm.restock"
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
        <button type="button" class="btn-ghost" (click)="closed.emit()">Cancel</button>
        <button
          type="submit"
          form="refund-order-form"
          class="btn-primary"
          [disabled]="refundForm().submitting()"
        >
          {{ refundForm().submitting() ? 'Refunding…' : 'Refund' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class RefundOrderDialog implements OnInit {
  private readonly api = inject(OrdersApi);

  readonly order = input.required<OrderDetail>();
  readonly done = output<OrderDetail>();
  readonly closed = output<void>();

  protected readonly error = signal<string | null>(null);
  protected readonly refundable = () => formatPrice(this.order().refundable);

  // The amount field is text (so "12,50" can be typed): converted to cents on submit.
  private readonly model = signal({ amount: '', reason: '', restock: true });

  protected readonly refundForm = form(
    this.model,
    (f) => {
      maxLength(f.reason, 200, { message: 'Use at most 200 characters' });
      validate(f.amount, ({ value }) => {
        const cents = inputToCents(value());
        if (Number.isNaN(cents) || cents <= 0)
          return { kind: 'amount', message: 'Enter an amount greater than zero' };
        if (cents > this.order().refundable)
          return { kind: 'amount', message: `The amount can't exceed ${this.refundable()}` };
        return undefined;
      });
    },
    {
      submission: {
        action: async (f) => {
          this.error.set(null);
          const { amount, reason, restock } = f().value();
          try {
            this.done.emit(
              await firstValueFrom(
                this.api.refund(this.order().id, { amount: inputToCents(amount), reason, restock }),
              ),
            );
          } catch (e) {
            this.error.set(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );

  ngOnInit(): void {
    // Amount prefilled with the refundable total (the order is an input: it is only available from ngOnInit onwards).
    this.model.update((m) => ({ ...m, amount: centsToInput(this.order().refundable) }));
  }
}
