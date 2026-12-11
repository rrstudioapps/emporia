import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';
import { FormField, FormRoot, form, validate } from '@angular/forms/signals';
import { Dialog } from '../../../shared/ui/dialog';
import { FieldError } from '../../../shared/ui/field-error';
import { centsToInput, inputToCents } from '../../../shared/utils/money';
import { ShippingRate, STORE_LIMITS } from '../../store/data-access/store-settings.models';
import { validateRate } from '../../store/data-access/store-settings.validation';

/** Adds or edits a rate of a zone: name, price and optional "free above". */
@Component({
  selector: 'app-shipping-rate-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, FormRoot, FormField, FieldError],
  template: `
    <app-dialog [title]="rate() ? 'Edit rate' : 'Add rate'" (closed)="closed.emit()">
      <form id="rate-form" [formRoot]="rateForm" class="space-y-4" novalidate>
        <p>
          Zone: <b class="text-ink">{{ zoneName() }}</b>
        </p>
        <div>
          <label class="label" for="rate-name">Rate name</label>
          <input id="rate-name" class="input" autocomplete="off" placeholder="Standard" [formField]="rateForm.name"
            [attr.aria-invalid]="rateForm.name().touched() && rateForm.name().invalid()" />
          <app-field-error [field]="rateForm.name" />
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="label" for="rate-price">Price (EUR)</label>
            <input id="rate-price" class="input tabular" inputmode="decimal" autocomplete="off" placeholder="4.90"
              [formField]="rateForm.price"
              [attr.aria-invalid]="rateForm.price().touched() && rateForm.price().invalid()" />
            <app-field-error [field]="rateForm.price" />
          </div>
          <div>
            <label class="label" for="rate-free">Free over (EUR, optional)</label>
            <input id="rate-free" class="input tabular" inputmode="decimal" autocomplete="off" placeholder="75.00"
              [formField]="rateForm.freeOver"
              [attr.aria-invalid]="rateForm.freeOver().touched() && rateForm.freeOver().invalid()" />
            <app-field-error [field]="rateForm.freeOver" />
          </div>
        </div>
        <p class="text-xs text-muted">Orders above the "free over" amount ship at no cost with this rate. Use 0 as the price for a free rate.</p>
      </form>

      <ng-container dialog-actions>
        <button type="button" class="btn-ghost" (click)="closed.emit()">Cancel</button>
        <button type="submit" form="rate-form" class="btn-primary">{{ rate() ? 'Save rate' : 'Add rate' }}</button>
      </ng-container>
    </app-dialog>
  `,
})
export class ShippingRateDialog {
  readonly zoneName = input.required<string>();
  /** The rate to edit; absent for a new one. */
  readonly rate = input<ShippingRate>();
  /** Id to use for a new rate. */
  readonly newId = input.required<string>();
  /** Names of the zone's other rates, to avoid repeating them. */
  readonly taken = input<string[]>([]);
  readonly done = output<ShippingRate>();
  readonly closed = output<void>();

  protected readonly model = linkedSignal(() => {
    const r = this.rate();
    return r
      ? { name: r.name, price: centsToInput(r.price), freeOver: r.freeOver === null ? '' : centsToInput(r.freeOver) }
      : { name: '', price: '', freeOver: '' };
  });

  protected readonly rateForm = form(
    this.model,
    (f) => {
      validate(f.name, ({ value }) => {
        const n = value().trim();
        if (!n) return { kind: 'required', message: 'Enter a rate name' };
        if (n.length > STORE_LIMITS.rateNameMax) return { kind: 'max', message: `Use at most ${STORE_LIMITS.rateNameMax} characters` };
        return this.taken().some((t) => t.trim().toLowerCase() === n.toLowerCase())
          ? { kind: 'duplicate', message: 'This zone already has a rate with this name' }
          : undefined;
      });
      validate(f.price, ({ value }) => {
        const c = inputToCents(value());
        return Number.isNaN(c) || c > STORE_LIMITS.rateMax
          ? { kind: 'price', message: `Enter a price from 0 to ${STORE_LIMITS.rateMax / 100}, like 4.90` }
          : undefined;
      });
      validate(f.freeOver, ({ value }) => {
        if (!value().trim()) return undefined;
        const c = inputToCents(value());
        return Number.isNaN(c) || c < 1 ? { kind: 'free', message: 'Enter an amount greater than zero, or leave it empty' } : undefined;
      });
    },
    {
      submission: {
        action: async (f) => {
          const v = f().value();
          const rate: ShippingRate = {
            id: this.rate()?.id ?? this.newId(),
            name: v.name.trim(),
            price: inputToCents(v.price),
            freeOver: v.freeOver.trim() ? inputToCents(v.freeOver) : null,
          };
          if (validateRate(rate)) return undefined;
          this.done.emit(rate);
          return undefined;
        },
      },
    },
  );
}
