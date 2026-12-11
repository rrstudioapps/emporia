import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ProductStatus } from '../../../core/store/store.models';
import { Icon, IconName } from '../../../shared/ui/icon';

const STYLES: Record<ProductStatus, { label: string; cls: string; icon: IconName }> = {
  active: { label: 'Active', cls: 'bg-good-soft text-good', icon: 'circle-check' },
  draft: { label: 'Draft', cls: 'bg-warn-soft text-warn', icon: 'file-text' },
  archived: { label: 'Archived', cls: 'bg-surface-2 text-muted', icon: 'circle-x' },
};

/** The status is always icon + text, never color alone. */
@Component({
  selector: 'app-product-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <span class="badge" [class]="style().cls">
      <app-icon [name]="style().icon" [size]="12" [strokeWidth]="2.5" />
      {{ style().label }}
    </span>
  `,
})
export class ProductStatusBadge {
  readonly status = input.required<ProductStatus>();
  protected readonly style = computed(() => STYLES[this.status()]);
}
