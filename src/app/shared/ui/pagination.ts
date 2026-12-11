import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { fmt } from '../utils/format';
import { Icon } from './icon';

/** Page navigator with page-size selector. Two-way bind [(page)] and [(pageSize)]. */
@Component({
  selector: 'app-pagination',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: { class: 'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between' },
  template: `
    <div class="flex items-center gap-3 text-sm text-muted">
      <span>
        @if (total() > 0) {
          Showing <span class="font-medium text-ink">{{ from() }}–{{ to() }}</span> of
          <span class="font-medium text-ink">{{ totalLabel() }}</span>
        } @else {
          No results
        }
      </span>
      <label class="flex items-center gap-2">
        <span class="sr-only sm:not-sr-only">Rows</span>
        <select class="input h-8 w-auto py-0 pr-8" [value]="pageSize()" (change)="setPageSize($event)">
          @for (size of pageSizes(); track size) {
            <option [value]="size">{{ size }}</option>
          }
        </select>
      </label>
    </div>

    <nav class="flex items-center gap-1" aria-label="Pagination">
      <button type="button" class="btn-icon size-8" [disabled]="page() <= 1" (click)="page.set(page() - 1)" aria-label="Previous page">
        <app-icon name="chevron-left" [size]="16" />
      </button>
      @for (p of pages(); track $index) {
        @if (p === null) {
          <span class="w-8 text-center text-sm text-muted">…</span>
        } @else {
          <button
            type="button"
            class="tabular grid size-8 cursor-pointer place-items-center rounded-lg text-sm transition-colors"
            [class]="p === page() ? 'bg-accent text-accent-ink font-medium' : 'text-ink-2 hover:bg-surface-2'"
            [attr.aria-current]="p === page() ? 'page' : null"
            (click)="page.set(p)"
          >
            {{ p }}
          </button>
        }
      }
      <button type="button" class="btn-icon size-8" [disabled]="page() >= pageCount()" (click)="page.set(page() + 1)" aria-label="Next page">
        <app-icon name="chevron-right" [size]="16" />
      </button>
    </nav>
  `,
})
export class Pagination {
  readonly page = model.required<number>();
  readonly pageSize = model.required<number>();
  readonly total = input.required<number>();
  readonly pageSizes = input([10, 25, 50]);

  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  protected readonly from = computed(() => (this.page() - 1) * this.pageSize() + 1);
  protected readonly to = computed(() => Math.min(this.page() * this.pageSize(), this.total()));
  protected readonly totalLabel = computed(() => fmt.number(this.total()));

  /** Compact list like 1 … 4 5 6 … 20 (null = ellipsis). */
  protected readonly pages = computed<(number | null)[]>(() => {
    const count = this.pageCount();
    const current = this.page();
    if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
    const pages = new Set([1, count, current, current - 1, current + 1]);
    if (current <= 3) [2, 3, 4].forEach((p) => pages.add(p));
    if (current >= count - 2) [count - 1, count - 2, count - 3].forEach((p) => pages.add(p));
    const sorted = [...pages].filter((p) => p >= 1 && p <= count).sort((a, b) => a - b);
    return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1] > 1 ? [null, p] : [p]));
  });

  protected setPageSize(event: Event): void {
    this.pageSize.set(Number((event.target as HTMLSelectElement).value));
    this.page.set(1);
  }
}
