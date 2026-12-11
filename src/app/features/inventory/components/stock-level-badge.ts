import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon, IconName } from '../../../shared/ui/icon';
import { STOCK_LEVEL_LABELS, StockLevel } from '../data-access/inventory.models';

const STYLES: Record<StockLevel, { cls: string; icon: IconName }> = {
  in_stock: { cls: 'bg-good-soft text-good', icon: 'circle-check' },
  low: { cls: 'bg-warn-soft text-warn', icon: 'circle-alert' },
  out: { cls: 'bg-bad-soft text-bad', icon: 'circle-x' },
};

/** The level is always icon + text, never color alone. */
@Component({
  selector: 'app-stock-level-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <span class="badge" [class]="style().cls">
      <app-icon [name]="style().icon" [size]="12" [strokeWidth]="2.5" />
      {{ label() }}
    </span>
  `,
})
export class StockLevelBadge {
  readonly level = input.required<StockLevel>();
  protected readonly style = computed(() => STYLES[this.level()]);
  protected readonly label = computed(() => STOCK_LEVEL_LABELS[this.level()]);
}
