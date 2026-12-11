import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { FieldTree, FormField, FormRoot, form, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { FieldError } from '../../../shared/ui/field-error';
import { ToastService } from '../../../shared/ui/toast.service';
import { StoreSettingsApi } from '../../store/data-access/store-settings.api';
import { PAYMENT_METHODS, PaymentMethodKey, PaymentSettings, STORE_LIMITS } from '../../store/data-access/store-settings.models';
import { validatePayments } from '../../store/data-access/store-settings.validation';
import { SettingsCard } from '../settings-card';

/** Payment methods with one switch each and the bank transfer instructions. No real data. */
@Component({
  selector: 'app-store-payments-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, FormRoot, FieldError, SettingsCard],
  template: `
    <form [formRoot]="paymentsForm" novalidate>
      <app-settings-card
        title="Payments"
        description="The methods customers can choose at checkout. This template never handles real payment details."
      >
        <fieldset class="m-0 min-w-0 border-0 p-0" [disabled]="!editable()">
          <legend class="sr-only">Payment methods</legend>
          <ul class="-my-3 divide-y divide-line">
            @for (m of methods; track m.key) {
              <li class="flex items-start justify-between gap-6 py-3">
                <label [for]="'pay-' + m.key" class="cursor-pointer">
                  <span class="block text-sm font-medium">{{ m.label }}</span>
                  <span class="block text-xs text-muted">{{ m.hint }}</span>
                </label>
                <input [id]="'pay-' + m.key" type="checkbox" class="switch mt-0.5" [formField]="methodField(m.key)" />
              </li>
            }
          </ul>

          @if (model().bankTransfer) {
            <div class="mt-5 border-t border-line pt-5">
              <label class="label" for="pay-instructions">Bank transfer instructions</label>
              <textarea
                id="pay-instructions"
                rows="4"
                class="input h-auto py-2"
                [formField]="paymentsForm.bankTransferInstructions"
                [attr.aria-invalid]="paymentsForm.bankTransferInstructions().touched() && paymentsForm.bankTransferInstructions().invalid()"
              ></textarea>
              <app-field-error [field]="paymentsForm.bankTransferInstructions" />
              <p class="mt-1.5 text-xs text-muted">
                Shown to the customer after they place the order. Don't paste real account numbers into the demo.
              </p>
            </div>
          }

          @if (noMethod()) {
            <p class="field-error mt-4" role="alert">Turn on at least one payment method.</p>
          }
        </fieldset>

        @if (editable()) {
          <div card-footer class="flex justify-end gap-2 border-t border-line px-5 py-4">
            <button type="submit" class="btn-primary" [disabled]="!paymentsForm().dirty() || paymentsForm().submitting()">
              {{ paymentsForm().submitting() ? 'Saving…' : 'Save payments' }}
            </button>
          </div>
        }
      </app-settings-card>
    </form>
  `,
})
export class StorePaymentsCard {
  private readonly api = inject(StoreSettingsApi);
  private readonly toast = inject(ToastService);

  readonly value = input.required<PaymentSettings>();
  readonly editable = input.required<boolean>();
  readonly saved = output<PaymentSettings>();

  protected readonly methods = PAYMENT_METHODS;
  protected readonly model = linkedSignal<PaymentSettings>(() => ({ ...this.value() }));
  protected readonly noMethod = computed(() => {
    const m = this.model();
    return !m.card && !m.paypal && !m.bankTransfer && !m.cashOnDelivery;
  });

  protected readonly paymentsForm = form(
    this.model,
    (f) => {
      validate(f.bankTransferInstructions, ({ value }) => {
        const text = value().trim();
        if (text.length > STORE_LIMITS.instructionsMax)
          return { kind: 'max', message: `Use at most ${STORE_LIMITS.instructionsMax} characters` };
        return this.model().bankTransfer && !text
          ? { kind: 'required', message: 'Write the instructions for your customers' }
          : undefined;
      });
    },
    {
      submission: {
        action: async (f) => {
          const payments = f().value();
          const problem = validatePayments(payments);
          if (problem) {
            this.toast.error(problem);
            return undefined;
          }
          try {
            const saved = await firstValueFrom(this.api.updatePayments(payments));
            f().reset({ ...saved });
            this.saved.emit(saved);
            this.toast.success('Payment methods saved.');
          } catch (e) {
            this.toast.error(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );

  /** Explicit return type keeps template type-checking cheap. */
  protected methodField(key: PaymentMethodKey): FieldTree<boolean> {
    return this.paymentsForm[key];
  }
}
