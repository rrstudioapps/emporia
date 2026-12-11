import { ChangeDetectionStrategy, Component, inject, input, linkedSignal, output } from '@angular/core';
import { FormField, FormRoot, form, maxLength, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { FieldError } from '../../../shared/ui/field-error';
import { ToastService } from '../../../shared/ui/toast.service';
import { StoreSettingsApi } from '../../store/data-access/store-settings.api';
import { STORE_LIMITS, StoreDetails, TIMEZONES } from '../../store/data-access/store-settings.models';
import { validateDetails } from '../../store/data-access/store-settings.validation';
import { SettingsCard } from '../settings-card';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Name, email, currency (fixed), time zone and order number prefix. */
@Component({
  selector: 'app-store-details-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, FormRoot, FieldError, SettingsCard],
  template: `
    <form [formRoot]="detailsForm" novalidate>
      <app-settings-card title="Store details" description="How your store introduces itself to customers.">
        <fieldset class="m-0 grid min-w-0 gap-5 border-0 p-0 sm:grid-cols-2" [disabled]="!editable()">
          <legend class="sr-only">Store details</legend>
          <div>
            <label class="label" for="store-name">Store name</label>
            <input
              id="store-name"
              class="input"
              autocomplete="organization"
              [formField]="detailsForm.name"
              [attr.aria-invalid]="detailsForm.name().touched() && detailsForm.name().invalid()"
            />
            <app-field-error [field]="detailsForm.name" />
          </div>
          <div>
            <label class="label" for="store-email">Contact email</label>
            <input
              id="store-email"
              type="email"
              class="input"
              autocomplete="email"
              [formField]="detailsForm.contactEmail"
              [attr.aria-invalid]="detailsForm.contactEmail().touched() && detailsForm.contactEmail().invalid()"
            />
            <app-field-error [field]="detailsForm.contactEmail" />
            <p class="mt-1.5 text-xs text-muted">Customers reply to this address.</p>
          </div>
          <div>
            <label class="label" for="store-currency">Currency</label>
            <input id="store-currency" class="input" value="EUR · Euro" readonly aria-describedby="store-currency-note" />
            <p id="store-currency-note" class="mt-1.5 text-xs text-muted">
              This template sells in euro only. Prices and totals are always in EUR.
            </p>
          </div>
          <div>
            <label class="label" for="store-timezone">Time zone</label>
            <select id="store-timezone" class="input" [formField]="detailsForm.timezone">
              @for (tz of timezones; track tz) {
                <option [value]="tz">{{ tz }}</option>
              }
            </select>
            <p class="mt-1.5 text-xs text-muted">Used for reports and the times you see in the dashboard.</p>
          </div>
          <div class="sm:max-w-xs">
            <label class="label" for="store-prefix">Order number prefix</label>
            <input
              id="store-prefix"
              class="input"
              autocomplete="off"
              [formField]="detailsForm.orderPrefix"
              [attr.aria-invalid]="detailsForm.orderPrefix().touched() && detailsForm.orderPrefix().invalid()"
            />
            <app-field-error [field]="detailsForm.orderPrefix" />
            <p class="mt-1.5 text-xs text-muted" aria-live="polite">
              Orders are numbered {{ model().orderPrefix }}1001, {{ model().orderPrefix }}1002…
            </p>
          </div>
        </fieldset>

        @if (editable()) {
          <div card-footer class="flex justify-end gap-2 border-t border-line px-5 py-4">
            <button type="submit" class="btn-primary" [disabled]="!detailsForm().dirty() || detailsForm().submitting()">
              {{ detailsForm().submitting() ? 'Saving…' : 'Save details' }}
            </button>
          </div>
        }
      </app-settings-card>
    </form>
  `,
})
export class StoreDetailsCard {
  private readonly api = inject(StoreSettingsApi);
  private readonly toast = inject(ToastService);

  readonly value = input.required<StoreDetails>();
  readonly editable = input.required<boolean>();
  readonly saved = output<StoreDetails>();

  protected readonly timezones = TIMEZONES;
  protected readonly model = linkedSignal<StoreDetails>(() => ({ ...this.value() }));

  protected readonly detailsForm = form(
    this.model,
    (f) => {
      validate(f.name, ({ value }) => (value().trim() ? undefined : { kind: 'required', message: 'Enter the store name' }));
      maxLength(f.name, STORE_LIMITS.nameMax, { message: `Use at most ${STORE_LIMITS.nameMax} characters` });
      validate(f.contactEmail, ({ value }) => {
        const email = value().trim();
        if (!email) return { kind: 'required', message: 'Enter a contact email' };
        return EMAIL.test(email) ? undefined : { kind: 'email', message: 'Enter a valid email address' };
      });
      validate(f.orderPrefix, ({ value }) => {
        if (value().length > STORE_LIMITS.prefixMax)
          return { kind: 'prefix', message: `Use at most ${STORE_LIMITS.prefixMax} characters` };
        return /^[#A-Za-z0-9-]*$/.test(value())
          ? undefined
          : { kind: 'prefix', message: 'Use letters, numbers, # and dashes' };
      });
    },
    {
      submission: {
        action: async (f) => {
          const details = f().value();
          const problem = validateDetails(details);
          if (problem) {
            this.toast.error(problem);
            return undefined;
          }
          try {
            const saved = await firstValueFrom(this.api.updateDetails(details));
            f().reset({ ...saved });
            this.saved.emit(saved);
            this.toast.success('Store details saved.');
          } catch (e) {
            this.toast.error(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );
}
