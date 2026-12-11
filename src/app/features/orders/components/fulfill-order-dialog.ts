import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormField, FormRoot, form, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { FieldError } from '../../../shared/ui/field-error';
import { Icon } from '../../../shared/ui/icon';
import { OrdersApi } from '../data-access/orders.api';
import { CARRIERS, FulfillRequest, OrderDetail } from '../data-access/orders.models';

/** Marks a paid order as shipped: carrier, tracking number and customer notification. */
@Component({
  selector: 'app-fulfill-order-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, FormRoot, FormField, FieldError, Icon],
  template: `
    <app-dialog [title]="'Fulfill order #' + order().number" (closed)="closed.emit()">
      <form id="fulfill-order-form" [formRoot]="fulfillForm" class="space-y-4">
        <p>
          Ship {{ order().itemCount }} {{ order().itemCount === 1 ? 'item' : 'items' }} to
          {{ order().shippingAddress.name }}.
        </p>

        <div>
          <label class="label" for="fulfill-carrier">Carrier</label>
          <select id="fulfill-carrier" class="input" [formField]="fulfillForm.carrier">
            @for (c of carriers; track c) {
              <option [value]="c">{{ c }}</option>
            }
          </select>
        </div>

        <div>
          <label class="label" for="fulfill-tracking">Tracking number</label>
          <input
            id="fulfill-tracking"
            class="input"
            autocomplete="off"
            [formField]="fulfillForm.trackingNumber"
            [attr.aria-invalid]="
              fulfillForm.trackingNumber().touched() && fulfillForm.trackingNumber().invalid()
            "
          />
          <app-field-error [field]="fulfillForm.trackingNumber" />
        </div>

        <label class="flex items-center justify-between gap-3">
          <span>
            <span class="block font-medium text-ink">Notify customer</span>
            <span class="block text-xs text-muted"
              >Email {{ order().customerEmail }} with the tracking link.</span
            >
          </span>
          <input
            type="checkbox"
            role="switch"
            class="switch shrink-0"
            [formField]="fulfillForm.notifyCustomer"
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
          form="fulfill-order-form"
          class="btn-primary"
          [disabled]="fulfillForm().submitting()"
        >
          {{ fulfillForm().submitting() ? 'Saving…' : 'Mark as fulfilled' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class FulfillOrderDialog {
  private readonly api = inject(OrdersApi);

  readonly order = input.required<OrderDetail>();
  readonly done = output<OrderDetail>();
  readonly closed = output<void>();

  protected readonly carriers = CARRIERS;
  protected readonly error = signal<string | null>(null);

  private readonly model = signal<FulfillRequest>({
    carrier: CARRIERS[0],
    trackingNumber: '',
    notifyCustomer: true,
  });

  protected readonly fulfillForm = form(
    this.model,
    (f) => {
      required(f.trackingNumber, { message: 'Enter the tracking number' });
    },
    {
      submission: {
        action: async (f) => {
          this.error.set(null);
          try {
            this.done.emit(await firstValueFrom(this.api.fulfill(this.order().id, f().value())));
          } catch (e) {
            this.error.set(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );
}
