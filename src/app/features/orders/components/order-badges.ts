import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { OrderStatus, PaymentStatus } from '../../../core/store/store.models';
import { Icon, IconName } from '../../../shared/ui/icon';

interface BadgeStyle {
  label: string;
  cls: string;
  icon: IconName;
}

const PAYMENT: Record<PaymentStatus, BadgeStyle> = {
  pending: { label: 'Payment pending', cls: 'bg-warn-soft text-warn', icon: 'clock' },
  paid: { label: 'Paid', cls: 'bg-good-soft text-good', icon: 'circle-check' },
  refunded: { label: 'Refunded', cls: 'bg-info-soft text-info', icon: 'circle-check' },
  voided: { label: 'Voided', cls: 'bg-surface-2 text-muted', icon: 'circle-x' },
};

/** The status is always icon + text, never color alone. */
@Component({
  selector: 'app-payment-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <span class="badge" [class]="style().cls">
      <app-icon [name]="style().icon" [size]="12" [strokeWidth]="2.5" />
      {{ label() }}
    </span>
  `,
})
export class PaymentBadge {
  readonly status = input.required<PaymentStatus>();
  /** With a partial refund the order stays paid: it says "Partially refunded". */
  readonly partiallyRefunded = input(false);
  protected readonly style = computed(() =>
    this.partiallyRefunded()
      ? {
          label: 'Partially refunded',
          cls: 'bg-info-soft text-info',
          icon: 'circle-alert' as const,
        }
      : PAYMENT[this.status()],
  );
  protected readonly label = computed(() => this.style().label);
}

const FULFILLMENT: Partial<Record<OrderStatus, BadgeStyle>> = {
  paid: { label: 'Unfulfilled', cls: 'bg-warn-soft text-warn', icon: 'clock' },
  fulfilled: { label: 'Fulfilled', cls: 'bg-good-soft text-good', icon: 'circle-check' },
  cancelled: { label: 'Cancelled', cls: 'bg-surface-2 text-muted', icon: 'circle-x' },
};

/** Fulfillment status: for unpaid or refunded orders there is nothing to fulfill. */
@Component({
  selector: 'app-fulfillment-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (style(); as s) {
      <span class="badge" [class]="s.cls">
        <app-icon [name]="s.icon" [size]="12" [strokeWidth]="2.5" />
        {{ s.label }}
      </span>
    } @else if (showEmpty()) {
      <span class="text-muted" aria-label="Nothing to fulfill">–</span>
    }
  `,
})
export class FulfillmentBadge {
  readonly status = input.required<OrderStatus>();
  /** For orders without fulfillment it shows a dash; on mobile cards it is hidden (the payment badge is already there). */
  readonly showEmpty = input(true);
  protected readonly style = computed(() => FULFILLMENT[this.status()]);
}
