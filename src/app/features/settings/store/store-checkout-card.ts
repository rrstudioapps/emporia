import { ChangeDetectionStrategy, Component, inject, input, linkedSignal, output } from '@angular/core';
import { FormField, FormRoot, form } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { ToastService } from '../../../shared/ui/toast.service';
import { StoreSettingsApi } from '../../store/data-access/store-settings.api';
import { CheckoutSettings } from '../../store/data-access/store-settings.models';
import { validateCheckout } from '../../store/data-access/store-settings.validation';
import { SettingsCard } from '../settings-card';

/** Customer accounts and order notes. The low-stock threshold lives in the notification preferences. */
@Component({
  selector: 'app-store-checkout-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, FormRoot, SettingsCard],
  template: `
    <form [formRoot]="checkoutForm" novalidate>
      <app-settings-card title="Checkout" description="What customers go through when they place an order.">
        <fieldset class="m-0 min-w-0 border-0 p-0" [disabled]="!editable()">
          <legend class="sr-only">Checkout</legend>
          <div class="grid gap-5 sm:grid-cols-2">
            <div>
              <label class="label" for="checkout-accounts">Customer accounts</label>
              <select id="checkout-accounts" class="input" [formField]="checkoutForm.customerAccounts">
                <option value="optional">Optional (guests can check out)</option>
                <option value="required">Required (an account is needed to order)</option>
              </select>
              <p class="mt-1.5 text-xs text-muted">With optional accounts customers can still order without signing up.</p>
            </div>
          </div>
          <ul class="mt-5 divide-y divide-line border-t border-line">
            <li class="flex items-start justify-between gap-6 pt-5">
              <label for="checkout-notes" class="cursor-pointer">
                <span class="block text-sm font-medium">Order notes</span>
                <span class="block text-xs text-muted">Let customers leave a note for you with their order.</span>
              </label>
              <input id="checkout-notes" type="checkbox" class="switch mt-0.5" [formField]="checkoutForm.orderNotes" />
            </li>
          </ul>
        </fieldset>

        @if (editable()) {
          <div card-footer class="flex justify-end gap-2 border-t border-line px-5 py-4">
            <button type="submit" class="btn-primary" [disabled]="!checkoutForm().dirty() || checkoutForm().submitting()">
              {{ checkoutForm().submitting() ? 'Saving…' : 'Save checkout' }}
            </button>
          </div>
        }
      </app-settings-card>
    </form>
  `,
})
export class StoreCheckoutCard {
  private readonly api = inject(StoreSettingsApi);
  private readonly toast = inject(ToastService);

  readonly value = input.required<CheckoutSettings>();
  readonly editable = input.required<boolean>();
  readonly saved = output<CheckoutSettings>();

  protected readonly model = linkedSignal<CheckoutSettings>(() => ({ ...this.value() }));

  protected readonly checkoutForm = form(this.model, () => undefined, {
    submission: {
      action: async (f) => {
        const checkout = f().value();
        const problem = validateCheckout(checkout);
        if (problem) {
          this.toast.error(problem);
          return undefined;
        }
        try {
          const saved = await firstValueFrom(this.api.updateCheckout(checkout));
          f().reset({ ...saved });
          this.saved.emit(saved);
          this.toast.success('Checkout settings saved.');
        } catch (e) {
          this.toast.error(errorMessage(e));
        }
        return undefined;
      },
    },
  });
}
