import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { FieldError } from '../../../shared/ui/field-error';
import { Icon } from '../../../shared/ui/icon';
import { InventoryApi } from '../data-access/inventory.api';
import { ADJUST_REASONS, AdjustReason, INVENTORY_LIMITS, InventoryBulkResult } from '../data-access/inventory.models';

/** Bulk action: the same quantity, with the same reason, to all selected variants. */
@Component({
  selector: 'app-add-stock-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, FormRoot, FormField, FieldError, Icon],
  template: `
    <app-dialog title="Add stock" (closed)="closed.emit()">
      <form id="add-stock-form" [formRoot]="addForm" class="space-y-4">
        <p>
          Add the same quantity to
          <b class="text-ink">{{ skus().length }} {{ skus().length === 1 ? 'variant' : 'variants' }}</b>.
        </p>

        <div>
          <label class="label" for="add-quantity">Quantity to add to each</label>
          <input
            id="add-quantity"
            class="input tabular"
            inputmode="numeric"
            autocomplete="off"
            [formField]="addForm.quantity"
            [attr.aria-invalid]="addForm.quantity().touched() && addForm.quantity().invalid()"
          />
          <app-field-error [field]="addForm.quantity" />
        </div>

        <div>
          <label class="label" for="add-reason">Reason</label>
          <select id="add-reason" class="input" [formField]="addForm.reason">
            @for (r of reasons; track r.value) {
              <option [value]="r.value">{{ r.label }}</option>
            }
          </select>
        </div>

        <div>
          <label class="label" for="add-note">Note (optional)</label>
          <input id="add-note" class="input" autocomplete="off" [formField]="addForm.note" />
          <app-field-error [field]="addForm.note" />
        </div>

        @if (error(); as err) {
          <div class="flex items-start gap-2 rounded-lg bg-bad-soft px-3.5 py-3 text-bad" role="alert">
            <app-icon name="circle-alert" [size]="16" class="mt-0.5" />
            {{ err }}
          </div>
        }
      </form>

      <ng-container dialog-actions>
        <button type="button" class="btn-ghost" (click)="closed.emit()">Cancel</button>
        <button type="submit" form="add-stock-form" class="btn-primary" [disabled]="addForm().submitting()">
          {{ addForm().submitting() ? 'Adding…' : 'Add stock' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class AddStockDialog {
  private readonly api = inject(InventoryApi);

  readonly skus = input.required<string[]>();
  readonly done = output<InventoryBulkResult>();
  readonly closed = output<void>();

  protected readonly reasons = ADJUST_REASONS;
  protected readonly error = signal<string | null>(null);

  private readonly model = signal<{ quantity: string; reason: AdjustReason; note: string }>({
    quantity: '',
    reason: 'received',
    note: '',
  });

  protected readonly addForm = form(
    this.model,
    (f) => {
      maxLength(f.note, INVENTORY_LIMITS.noteMax, { message: `Use at most ${INVENTORY_LIMITS.noteMax} characters` });
      validate(f.quantity, ({ value }) => {
        const text = value().trim();
        if (!/^\d+$/.test(text) || Number(text) === 0) return { kind: 'quantity', message: 'Enter a quantity greater than zero' };
        if (Number(text) > INVENTORY_LIMITS.quantityMax)
          return { kind: 'quantity', message: `Use at most ${INVENTORY_LIMITS.quantityMax.toLocaleString('en-US')} units` };
        return undefined;
      });
    },
    {
      submission: {
        action: async (f) => {
          this.error.set(null);
          const { quantity, reason, note } = f().value();
          try {
            this.done.emit(
              await firstValueFrom(
                this.api.addStockMany({ skus: this.skus(), quantity: Number(quantity), reason, note: note.trim() }),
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
}
