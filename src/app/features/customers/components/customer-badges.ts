import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../../../shared/ui/icon';

/** Marketing consent: always icon + text, never color alone. */
@Component({
  selector: 'app-marketing-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (subscribed()) {
      <span class="badge bg-good-soft text-good">
        <app-icon name="circle-check" [size]="12" [strokeWidth]="2.5" /> Subscribed
      </span>
    } @else {
      <span class="badge bg-surface-2 text-muted">
        <app-icon name="circle-x" [size]="12" [strokeWidth]="2.5" /> Not subscribed
      </span>
    }
  `,
})
export class MarketingBadge {
  readonly subscribed = input.required<boolean>();
}

/** Internal label of a customer. */
@Component({
  selector: 'app-tag-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge bg-accent-soft text-accent">{{ tag() }}</span>`,
})
export class TagChip {
  readonly tag = input.required<string>();
}
