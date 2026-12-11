import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { FormField, FormRoot, form, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { ToastService } from '../../../shared/ui/toast.service';
import { countryName } from '../../../shared/utils/country-name';
import { StoreSettingsApi } from '../../store/data-access/store-settings.api';
import { STORE_LIMITS, TaxSettings } from '../../store/data-access/store-settings.models';
import { validateTaxes } from '../../store/data-access/store-settings.validation';
import { SettingsCard } from '../settings-card';

/** Rates as text while typing ("22", "7.5"); converted to numbers on save. */
interface TaxesModel {
  pricesIncludeTax: boolean;
  rates: { country: string; rate: string }[];
}

const toModel = (t: TaxSettings): TaxesModel => ({
  pricesIncludeTax: t.pricesIncludeTax,
  rates: t.rates.map((r) => ({ country: r.country, rate: String(r.rate) })),
});

const parseRate = (text: string): number => {
  const t = text.trim().replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : Number.NaN;
};

/** VAT included or not, and rate per country. Totals of orders already placed do not change. */
@Component({
  selector: 'app-store-taxes-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, FormRoot, SettingsCard],
  template: `
    <form [formRoot]="taxesForm" novalidate>
      <app-settings-card title="Taxes" description="How VAT is shown and which rate applies in each country.">
        <fieldset class="m-0 min-w-0 border-0 p-0" [disabled]="!editable()">
          <legend class="sr-only">Taxes</legend>
          <div class="flex items-start justify-between gap-6">
            <label for="tax-included" class="cursor-pointer">
              <span class="block text-sm font-medium">Prices include tax</span>
              <span class="block text-xs text-muted">
                On: the catalog prices already contain VAT. Off: VAT is added at checkout.
              </span>
            </label>
            <input id="tax-included" type="checkbox" class="switch mt-0.5" [formField]="taxesForm.pricesIncludeTax" />
          </div>

          <div class="mt-5 border-t border-line pt-5">
            <h3 class="text-sm font-medium" id="tax-rates-title">Tax rate by country</h3>
            <ul class="mt-3 divide-y divide-line rounded-lg border border-line" aria-labelledby="tax-rates-title">
              @for (r of model().rates; track r.country; let i = $index) {
                <li class="flex items-center justify-between gap-4 px-4 py-2">
                  <label class="text-sm" [for]="'tax-' + r.country">{{ country(r.country) }}</label>
                  <span class="flex items-center gap-2">
                    <input
                      [id]="'tax-' + r.country"
                      class="input tabular h-8 w-24 text-right"
                      inputmode="decimal"
                      autocomplete="off"
                      [formField]="taxesForm.rates[i].rate"
                      [attr.aria-invalid]="rateProblems().has(r.country)"
                    />
                    <span class="text-sm text-muted" aria-hidden="true">%</span>
                  </span>
                </li>
              }
            </ul>
            @if (firstProblem(); as problem) {
              <p class="field-error mt-2" role="alert">{{ problem }}</p>
            }
            <p class="mt-3 text-xs text-muted">
              Changing rates affects new orders only. The totals of orders already placed don't change.
            </p>
          </div>
        </fieldset>

        @if (editable()) {
          <div card-footer class="flex justify-end gap-2 border-t border-line px-5 py-4">
            <button type="submit" class="btn-primary" [disabled]="!taxesForm().dirty() || taxesForm().submitting()">
              {{ taxesForm().submitting() ? 'Saving…' : 'Save taxes' }}
            </button>
          </div>
        }
      </app-settings-card>
    </form>
  `,
})
export class StoreTaxesCard {
  private readonly api = inject(StoreSettingsApi);
  private readonly toast = inject(ToastService);

  readonly value = input.required<TaxSettings>();
  readonly editable = input.required<boolean>();
  readonly saved = output<TaxSettings>();

  protected readonly country = countryName;
  protected readonly model = linkedSignal<TaxesModel>(() => toModel(this.value()));

  /** Countries with an invalid rate, with the message. */
  protected readonly rateProblems = computed(() => {
    const out = new Map<string, string>();
    for (const r of this.model().rates) {
      const n = parseRate(r.rate);
      if (Number.isNaN(n) || n > STORE_LIMITS.taxMax)
        out.set(r.country, `${countryName(r.country)}: enter a rate from 0 to ${STORE_LIMITS.taxMax}%, like 22 or 7.5`);
    }
    return out;
  });
  protected readonly firstProblem = computed(() => (this.taxesForm().dirty() ? ([...this.rateProblems().values()][0] ?? null) : null));

  protected readonly taxesForm = form(
    this.model,
    (f) => {
      validate(f.rates, () => {
        const problem = [...this.rateProblems().values()][0];
        return problem ? { kind: 'rate', message: problem } : undefined;
      });
    },
    {
      submission: {
        action: async (f) => {
          const taxes: TaxSettings = {
            pricesIncludeTax: f().value().pricesIncludeTax,
            rates: f().value().rates.map((r) => ({ country: r.country, rate: parseRate(r.rate) })),
          };
          const problem = validateTaxes(taxes);
          if (problem) {
            this.toast.error(problem);
            return undefined;
          }
          try {
            const saved = await firstValueFrom(this.api.updateTaxes(taxes));
            f().reset(toModel(saved));
            this.saved.emit(saved);
            this.toast.success('Tax settings saved.');
          } catch (e) {
            this.toast.error(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );
}
