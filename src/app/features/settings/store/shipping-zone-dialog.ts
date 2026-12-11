import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import { FormField, FormRoot, form, validate } from '@angular/forms/signals';
import { Dialog } from '../../../shared/ui/dialog';
import { FieldError } from '../../../shared/ui/field-error';
import { countryName } from '../../../shared/utils/country-name';
import { SHIPPING_COUNTRIES, STORE_LIMITS, ShippingZone } from '../../store/data-access/store-settings.models';

/** Adds or edits a zone: name and countries (or "rest of world"). Rates are managed separately. */
@Component({
  selector: 'app-shipping-zone-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, FormRoot, FormField, FieldError],
  template: `
    <app-dialog [title]="zone() ? 'Edit zone' : 'Add zone'" (closed)="closed.emit()">
      <form id="zone-form" [formRoot]="zoneForm" class="space-y-4" novalidate>
        <div>
          <label class="label" for="zone-name">Zone name</label>
          <input id="zone-name" class="input" autocomplete="off" placeholder="Italy"
            [formField]="zoneForm.name"
            [attr.aria-invalid]="zoneForm.name().touched() && zoneForm.name().invalid()" />
          <app-field-error [field]="zoneForm.name" />
        </div>

        <label class="flex cursor-pointer items-start gap-2.5 text-sm text-ink" [class.opacity-60]="!canBeRest()">
          <input type="checkbox" class="checkbox mt-0.5" [checked]="model().restOfWorld" [disabled]="!canBeRest()"
            (change)="model.update(m => ({ ...m, restOfWorld: !m.restOfWorld }))" />
          <span>
            Rest of world
            <span class="block text-xs text-muted">
              {{ canBeRest() ? 'Covers every country that is not in another zone.' : 'Another zone already covers the rest of the world.' }}
            </span>
          </span>
        </label>

        @if (!model().restOfWorld) {
          <fieldset>
            <legend class="label">Countries</legend>
            <div class="grid max-h-60 gap-x-4 gap-y-1 overflow-y-auto rounded-lg border border-line p-3 sm:grid-cols-2">
              @for (c of countries; track c) {
                <label class="flex items-center gap-2.5 py-1 text-sm" [class.opacity-50]="takenBy().has(c)"
                  [class.cursor-pointer]="!takenBy().has(c)">
                  <input type="checkbox" class="checkbox" [checked]="model().countries.includes(c)"
                    [disabled]="takenBy().has(c)" (change)="toggle(c)" />
                  <span class="min-w-0 truncate">
                    {{ name(c) }}
                    @if (takenBy().get(c); as other) {
                      <span class="text-xs text-muted">(in {{ other }})</span>
                    }
                  </span>
                </label>
              }
            </div>
            <p class="mt-1.5 text-xs text-muted">{{ model().countries.length }} selected.</p>
            @if (showCountriesError() && !model().countries.length) {
              <p class="field-error" role="alert">Choose at least one country.</p>
            }
          </fieldset>
        }
      </form>

      <ng-container dialog-actions>
        <button type="button" class="btn-ghost" (click)="closed.emit()">Cancel</button>
        <button type="submit" form="zone-form" class="btn-primary" (click)="showCountriesError.set(true)">
          {{ zone() ? 'Save zone' : 'Add zone' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class ShippingZoneDialog {
  /** The zone to edit; absent for a new one. */
  readonly zone = input<ShippingZone>();
  /** The other zones: they say which countries are already taken and whether "rest of world" is already assigned. */
  readonly others = input.required<ShippingZone[]>();
  readonly newId = input.required<string>();
  readonly done = output<ShippingZone>();
  readonly closed = output<void>();

  protected readonly countries = SHIPPING_COUNTRIES;
  protected readonly name = countryName;
  protected readonly showCountriesError = linkedSignal<unknown, boolean>({ source: () => this.zone(), computation: () => false });

  protected readonly model = linkedSignal(() => {
    const z = this.zone();
    return { name: z?.name ?? '', restOfWorld: z?.restOfWorld ?? false, countries: [...(z?.countries ?? [])] };
  });

  protected readonly takenBy = computed(() => {
    const map = new Map<string, string>();
    for (const z of this.others()) for (const c of z.countries) map.set(c, z.name);
    return map;
  });
  protected readonly canBeRest = computed(() => !this.others().some((z) => z.restOfWorld));

  protected readonly zoneForm = form(
    this.model,
    (f) => {
      validate(f.name, ({ value }) => {
        const n = value().trim();
        if (!n) return { kind: 'required', message: 'Enter a zone name' };
        if (n.length > STORE_LIMITS.zoneNameMax) return { kind: 'max', message: `Use at most ${STORE_LIMITS.zoneNameMax} characters` };
        return this.others().some((z) => z.name.trim().toLowerCase() === n.toLowerCase())
          ? { kind: 'duplicate', message: 'There is already a zone with this name' }
          : undefined;
      });
    },
    {
      submission: {
        action: async (f) => {
          const v = f().value();
          if (!v.restOfWorld && !v.countries.length) return undefined;
          const current = this.zone();
          this.done.emit({
            id: current?.id ?? this.newId(),
            name: v.name.trim(),
            restOfWorld: v.restOfWorld,
            countries: v.restOfWorld ? [] : v.countries,
            rates: current?.rates ?? [],
          });
          return undefined;
        },
      },
    },
  );

  protected toggle(country: string): void {
    this.model.update((m) => ({
      ...m,
      countries: m.countries.includes(country) ? m.countries.filter((c) => c !== country) : [...m.countries, country],
    }));
  }
}
