import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { Icon } from '../../../shared/ui/icon';
import { ProductsApi } from '../data-access/products.api';

/** Asks for confirmation before deleting one or more products. Orders already placed stay as they were. */
@Component({
  selector: 'app-delete-products-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, Icon],
  template: `
    <app-dialog [title]="title()" (closed)="closed.emit()">
      <div class="space-y-3">
        @if (products().length === 1) {
          <p>
            <b class="text-ink">{{ products()[0].name }}</b> will be removed from your catalog.
          </p>
        } @else {
          <p>These {{ products().length }} products will be removed from your catalog.</p>
        }
        @if (ordersCount() > 0) {
          <p class="flex items-start gap-2 rounded-lg bg-warn-soft px-3.5 py-3 text-warn" role="note">
            <app-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />
            <span>
              It appears in {{ ordersCount() }} {{ ordersCount() === 1 ? 'order' : 'orders' }}. Past
              orders keep what was bought, but the product can't be sold again.
            </span>
          </p>
        } @else {
          <p>Orders already placed keep the items that were bought.</p>
        }
        <p class="text-muted">This can't be undone. To keep it, archive it instead.</p>
        @if (error(); as err) {
          <div class="flex items-start gap-2 rounded-lg bg-bad-soft px-3.5 py-3 text-bad" role="alert">
            <app-icon name="circle-alert" [size]="16" class="mt-0.5" />
            {{ err }}
          </div>
        }
      </div>

      <ng-container dialog-actions>
        <button type="button" class="btn-ghost" (click)="closed.emit()">Keep</button>
        <button type="button" class="btn-danger" [disabled]="busy()" (click)="confirm()">
          <app-icon name="trash" [size]="16" />
          {{ busy() ? 'Deleting…' : products().length === 1 ? 'Delete product' : 'Delete ' + products().length + ' products' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class DeleteProductsDialog {
  private readonly api = inject(ProductsApi);

  readonly products = input.required<{ id: string; name: string }[]>();
  /** How many orders contain the product (if known): used for the warning. */
  readonly ordersCount = input(0);
  readonly deleted = output<string[]>();
  readonly closed = output<void>();

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly title = computed(() =>
    this.products().length === 1 ? 'Delete product?' : `Delete ${this.products().length} products?`,
  );

  protected async confirm(): Promise<void> {
    const ids = this.products().map((p) => p.id);
    this.busy.set(true);
    this.error.set(null);
    try {
      if (ids.length === 1) await firstValueFrom(this.api.delete(ids[0]));
      else await firstValueFrom(this.api.deleteMany(ids));
      this.deleted.emit(ids);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
