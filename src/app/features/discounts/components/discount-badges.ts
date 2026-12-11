import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DiscountStatus } from '../../../core/store/store.models';
import { Icon, IconName } from '../../../shared/ui/icon';

const STYLES: Record<DiscountStatus, { label: string; cls: string; icon: IconName }> = {
  active: { label: 'Active', cls: 'bg-good-soft text-good', icon: 'circle-check' },
  scheduled: { label: 'Scheduled', cls: 'bg-info-soft text-info', icon: 'clock' },
  expired: { label: 'Expired', cls: 'bg-surface-2 text-muted', icon: 'circle-x' },
  disabled: { label: 'Disabled', cls: 'bg-warn-soft text-warn', icon: 'circle-alert' },
};

/** The status is always icon + text, never color alone. */
@Component({
  selector: 'app-discount-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <span class="badge" [class]="style().cls">
      <app-icon [name]="style().icon" [size]="12" [strokeWidth]="2.5" />
      {{ style().label }}
    </span>
  `,
})
export class DiscountStatusBadge {
  readonly status = input.required<DiscountStatus>();
  protected readonly style = computed(() => STYLES[this.status()]);
}

/** The code in monospace with the button that copies it to the clipboard. */
@Component({
  selector: 'app-discount-code',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, RouterLink],
  template: `
    <span class="inline-flex items-center gap-1">
      @if (link()) {
        <a [routerLink]="['/discounts', code()]" [state]="state()" class="hover:underline">
          <code class="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[13px] font-medium text-ink">{{ code() }}</code>
        </a>
      } @else {
        <code class="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[13px] font-medium text-ink">{{ code() }}</code>
      }
      <button
        type="button"
        class="grid size-6 cursor-pointer place-items-center rounded text-muted hover:text-ink"
        [attr.aria-label]="(copied() ? 'Copied ' : 'Copy code ') + code()"
        (click)="copy()"
      >
        <app-icon [name]="copied() ? 'check' : 'copy'" [size]="14" />
      </button>
    </span>
  `,
})
export class DiscountCode {
  readonly code = input.required<string>();
  /** The code opens the detail page. */
  readonly link = input(false);
  /** Navigation state towards the detail page (the list filters, for "Back to discounts"). */
  readonly state = input<object>();
  protected readonly copied = signal(false);

  protected copy(): void {
    void navigator.clipboard?.writeText(this.code()).then(
      () => {
        this.copied.set(true);
        setTimeout(() => this.copied.set(false), 1500);
      },
      () => undefined,
    );
  }
}
