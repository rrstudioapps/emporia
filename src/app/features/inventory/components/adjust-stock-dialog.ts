import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormField, FormRoot, form, maxLength, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { FieldError } from '../../../shared/ui/field-error';
import { Icon } from '../../../shared/ui/icon';
import { Segmented } from '../../../shared/ui/segmented';
import { InventoryApi } from '../data-access/inventory.api';
import {
  ADJUST_MODES,
  ADJUST_REASONS,
  AdjustMode,
  AdjustReason,
  INVENTORY_LIMITS,
  InventoryItem,
  adjustedStock,
} from '../data-access/inventory.models';

/** Stock correction of a variant: Add, Remove or Set to, with reason and note, and a "12 → 20" preview. */
@Component({
  selector: 'app-adjust-stock-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, FormRoot, FormField, FieldError, Icon, Segmented],
  template: `
    <app-dialog title="Adjust stock" (closed)="closed.emit()">
      <form id="adjust-stock-form" [formRoot]="adjustForm" class="space-y-4">
        <p>
          <b class="text-ink">{{ item().productName }}</b>
          @if (item().variantTitle !== 'Default') {
            <span> · {{ item().variantTitle }}</span>
          }
          <span class="block text-xs text-muted">{{ item().sku }}</span>
        </p>

        <div>
          <span class="label" id="adjust-mode-label">Action</span>
          <app-segmented
            [options]="modes"
            [value]="mode()"
            (valueChange)="setMode($event)"
            aria-labelledby="adjust-mode-label"
          />
        </div>

        <div>
          <label class="label" for="adjust-quantity">{{ quantityLabel() }}</label>
          <input
            id="adjust-quantity"
            class="input tabular"
            inputmode="numeric"
            autocomplete="off"
            [formField]="adjustForm.quantity"
            [attr.aria-invalid]="adjustForm.quantity().touched() && adjustForm.quantity().invalid()"
          />
          <app-field-error [field]="adjustForm.quantity" />
        </div>

        <p
          class="tabular flex items-center gap-2 rounded-lg bg-surface-2 px-3.5 py-2.5 text-ink"
          aria-live="polite"
          data-testid="adjust-preview"
        >
          <span class="text-muted">Available</span>
          <b>{{ item().available }}</b>
          <span aria-hidden="true">→</span>
          <span class="sr-only">becomes</span>
          <b [class]="preview() === null ? 'text-muted' : (preview() ?? 0) <= 0 ? 'text-bad' : ''">{{
            preview() ?? '–'
          }}</b>
        </p>

        <div>
          <label class="label" for="adjust-reason">Reason</label>
          <select id="adjust-reason" class="input" [formField]="adjustForm.reason">
            @for (r of reasons; track r.value) {
              <option [value]="r.value">{{ r.label }}</option>
            }
          </select>
        </div>

        <div>
          <label class="label" for="adjust-note">Note (optional)</label>
          <input id="adjust-note" class="input" autocomplete="off" [formField]="adjustForm.note" />
          <app-field-error [field]="adjustForm.note" />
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
        <button type="submit" form="adjust-stock-form" class="btn-primary" [disabled]="adjustForm().submitting()">
          {{ adjustForm().submitting() ? 'Saving…' : 'Save' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class AdjustStockDialog {
  private readonly api = inject(InventoryApi);

  readonly item = input.required<InventoryItem>();
  readonly done = output<InventoryItem>();
  readonly closed = output<void>();

  protected readonly modes = [...ADJUST_MODES];
  protected readonly reasons = ADJUST_REASONS;
  protected readonly error = signal<string | null>(null);

  // The quantity is text (as in the refund dialog): converted to a number for the preview and on submit.
  private readonly model = signal<{ mode: AdjustMode; quantity: string; reason: AdjustReason; note: string }>({
    mode: 'add',
    quantity: '',
    reason: 'received',
    note: '',
  });
  protected readonly mode = computed(() => this.model().mode);
  protected readonly quantityLabel = computed(() =>
    this.mode() === 'set' ? 'New quantity' : this.mode() === 'add' ? 'Quantity to add' : 'Quantity to remove',
  );

  /** Stock after the correction, or null until the quantity is valid. */
  protected readonly preview = computed(() => {
    const text = this.model().quantity.trim();
    if (!/^\d+$/.test(text)) return null;
    return adjustedStock(this.item().available, this.mode(), Number(text));
  });

  protected readonly adjustForm = form(
    this.model,
    (f) => {
      maxLength(f.note, INVENTORY_LIMITS.noteMax, { message: `Use at most ${INVENTORY_LIMITS.noteMax} characters` });
      validate(f.quantity, ({ value, valueOf }) => {
        const text = value().trim();
        if (!/^\d+$/.test(text)) return { kind: 'quantity', message: 'Enter a whole number of units' };
        const quantity = Number(text);
        const mode = valueOf(f.mode);
        if (mode !== 'set' && quantity === 0) return { kind: 'quantity', message: 'Enter a quantity greater than zero' };
        if (quantity > INVENTORY_LIMITS.quantityMax)
          return { kind: 'quantity', message: `Use at most ${INVENTORY_LIMITS.quantityMax.toLocaleString('en-US')} units` };
        const next = adjustedStock(this.item().available, mode, quantity);
        if (next !== null && next < 0)
          return { kind: 'quantity', message: `Only ${this.item().available} in stock: you can't remove ${quantity}` };
        if (next === this.item().available) return { kind: 'quantity', message: 'This leaves the stock unchanged' };
        return undefined;
      });
    },
    {
      submission: {
        action: async (f) => {
          this.error.set(null);
          const { mode, quantity, reason, note } = f().value();
          try {
            this.done.emit(
              await firstValueFrom(
                this.api.adjust(this.item().sku, { mode, quantity: Number(quantity), reason, note: note.trim() }),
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

  protected setMode(mode: AdjustMode): void {
    this.model.update((m) => ({ ...m, mode }));
  }
}
