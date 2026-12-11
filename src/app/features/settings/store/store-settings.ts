import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { AccessService } from '../../../core/auth/access.service';
import { errorMessage } from '../../../core/api/api-error';
import { Icon } from '../../../shared/ui/icon';
import { LoadError } from '../../../shared/ui/load-error';
import { StoreSettingsApi } from '../../store/data-access/store-settings.api';
import { StoreSettings as StoreSettingsData } from '../../store/data-access/store-settings.models';
import { StoreCheckoutCard } from './store-checkout-card';
import { StoreDetailsCard } from './store-details-card';
import { StorePaymentsCard } from './store-payments-card';
import { StoreShippingCard } from './store-shipping-card';
import { StoreTaxesCard } from './store-taxes-card';

/**
 * "Store" tab of the settings: five cards, each with its own Save. Like Team and Developers it is
 * visible to all roles; whoever lacks `store.manage` (everyone except the owner) can only read it.
 */
@Component({
  selector: 'app-store-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, LoadError, StoreDetailsCard, StoreShippingCard, StoreTaxesCard, StorePaymentsCard, StoreCheckoutCard],
  template: `
    <div class="space-y-6">
      @if (resource.error(); as err) {
        <app-load-error [message]="message(err)" (retry)="resource.reload()" />
      }

      @if (!canManage()) {
        <p class="flex items-start gap-2 rounded-lg bg-surface-2 px-4 py-3 text-sm text-ink-2">
          <app-icon name="lock" [size]="16" class="mt-0.5 shrink-0" />
          Only the Owner can change store settings.
        </p>
      }

      @if (settings(); as s) {
        <app-store-details-card [value]="s.details" [editable]="canManage()" (saved)="patch('details', $event)" />
        <app-store-shipping-card [value]="s.shipping" [editable]="canManage()" (saved)="patch('shipping', $event)" />
        <app-store-taxes-card [value]="s.taxes" [editable]="canManage()" (saved)="patch('taxes', $event)" />
        <app-store-payments-card [value]="s.payments" [editable]="canManage()" (saved)="patch('payments', $event)" />
        <app-store-checkout-card [value]="s.checkout" [editable]="canManage()" (saved)="patch('checkout', $event)" />
      } @else if (!resource.error()) {
        <div class="space-y-6" aria-busy="true" aria-label="Loading store settings">
          @for (i of [1, 2, 3]; track i) {
            <div class="h-44 animate-pulse rounded-xl bg-surface-2"></div>
          }
        </div>
      }
    </div>
  `,
})
export class StoreSettings {
  private readonly api = inject(StoreSettingsApi);
  private readonly access = inject(AccessService);

  protected readonly message = errorMessage;
  protected readonly canManage = computed(() => this.access.can('store.manage'));

  protected readonly resource = rxResource({ stream: () => this.api.get() });
  protected readonly settings = linkedSignal<StoreSettingsData | undefined, StoreSettingsData | undefined>({
    source: () => (this.resource.hasValue() ? this.resource.value() : undefined),
    computation: (next) => next,
  });

  /** A card saved its section: we keep it here without reloading everything. */
  protected patch<K extends keyof StoreSettingsData>(section: K, value: StoreSettingsData[K]): void {
    this.settings.update((s) => (s ? { ...s, [section]: value } : s));
  }
}
