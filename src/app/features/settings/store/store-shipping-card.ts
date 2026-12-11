import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Icon } from '../../../shared/ui/icon';
import { ToastService } from '../../../shared/ui/toast.service';
import { countryName } from '../../../shared/utils/country-name';
import { formatPrice } from '../../../shared/utils/money';
import { StoreSettingsApi } from '../../store/data-access/store-settings.api';
import { STORE_LIMITS, ShippingRate, ShippingSettings, ShippingZone } from '../../store/data-access/store-settings.models';
import { validateShipping } from '../../store/data-access/store-settings.validation';
import { SettingsCard } from '../settings-card';
import { ShippingDeleteDialog } from './shipping-delete-dialog';
import { ShippingRateDialog } from './shipping-rate-dialog';
import { ShippingZoneDialog } from './shipping-zone-dialog';

type Editing =
  | { kind: 'zone'; zone?: ShippingZone }
  | { kind: 'rate'; zoneId: string; rate?: ShippingRate }
  | { kind: 'delete-zone'; zone: ShippingZone }
  | { kind: 'delete-rate'; zone: ShippingZone; rate: ShippingRate };

/**
 * Shipping zones with countries and rates. Zones and rates are changed in dialogs on the card's draft;
 * "Save shipping" sends everything together.
 */
@Component({
  selector: 'app-store-shipping-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, SettingsCard, ShippingZoneDialog, ShippingRateDialog, ShippingDeleteDialog],
  template: `
    <app-settings-card title="Shipping" description="Where you ship and what it costs. Each zone has one or more rates.">
      <ul class="space-y-4" aria-label="Shipping zones">
        @for (z of zones(); track z.id) {
          <li class="rounded-lg border border-line" [attr.aria-label]="'Zone ' + z.name">
            <div class="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
              <div class="min-w-0">
                <h3 class="text-sm font-semibold">{{ z.name }}</h3>
                <p class="mt-0.5 text-xs text-muted">{{ countriesText(z) }}</p>
              </div>
              @if (editable()) {
                <div class="flex shrink-0 gap-1">
                  <button type="button" class="btn-icon" [attr.aria-label]="'Edit zone ' + z.name" (click)="editing.set({ kind: 'zone', zone: z })">
                    <app-icon name="pencil" [size]="16" />
                  </button>
                  <button type="button" class="btn-icon" [attr.aria-label]="'Delete zone ' + z.name" (click)="editing.set({ kind: 'delete-zone', zone: z })">
                    <app-icon name="trash" [size]="16" />
                  </button>
                </div>
              }
            </div>
            <ul class="divide-y divide-line" [attr.aria-label]="'Rates of ' + z.name">
              @for (r of z.rates; track r.id) {
                <li class="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span class="min-w-0">
                    <span class="block truncate font-medium">{{ r.name }}</span>
                    @if (r.freeOver !== null) {
                      <span class="block text-xs text-muted">Free over {{ price(r.freeOver) }}</span>
                    }
                  </span>
                  <span class="flex shrink-0 items-center gap-1">
                    <span class="tabular font-medium">{{ r.price === 0 ? 'Free' : price(r.price) }}</span>
                    @if (editable()) {
                      <button type="button" class="btn-icon" [attr.aria-label]="'Edit rate ' + r.name + ' in ' + z.name" (click)="editing.set({ kind: 'rate', zoneId: z.id, rate: r })">
                        <app-icon name="pencil" [size]="16" />
                      </button>
                      <button type="button" class="btn-icon" [attr.aria-label]="'Delete rate ' + r.name + ' in ' + z.name" (click)="editing.set({ kind: 'delete-rate', zone: z, rate: r })">
                        <app-icon name="trash" [size]="16" />
                      </button>
                    }
                  </span>
                </li>
              } @empty {
                <li class="px-4 py-3 text-sm text-warn">No rates yet: customers in this zone can't check out. Add one.</li>
              }
            </ul>
            @if (editable() && z.rates.length < limits.ratesMax) {
              <div class="border-t border-line px-4 py-2.5">
                <button type="button" class="btn-ghost h-8" (click)="editing.set({ kind: 'rate', zoneId: z.id })">
                  <app-icon name="plus" [size]="14" /> Add rate<span class="sr-only"> to {{ z.name }}</span>
                </button>
              </div>
            }
          </li>
        } @empty {
          <li class="rounded-lg border border-dashed border-line px-4 py-8 text-center text-sm text-muted">No shipping zones yet. Add one to start shipping.</li>
        }
      </ul>

      @if (editable()) {
        @if (zones().length < limits.zonesMax) {
          <button type="button" class="btn-secondary mt-4" (click)="editing.set({ kind: 'zone' })">
            <app-icon name="plus" [size]="16" /> Add zone
          </button>
        }
        @if (problem(); as p) {
          @if (dirty()) {
            <p class="field-error mt-4" role="alert">{{ p }}</p>
          }
        }
      }

      @if (editable()) {
        <div card-footer class="flex items-center justify-end gap-3 border-t border-line px-5 py-4">
          @if (dirty()) {
            <span class="text-xs text-muted">Unsaved changes</span>
          }
          <button type="button" class="btn-primary" [disabled]="!dirty() || saving()" (click)="save()">
            {{ saving() ? 'Saving…' : 'Save shipping' }}
          </button>
        </div>
      }
    </app-settings-card>

    @switch (editing()?.kind) {
      @case ('zone') {
        <app-shipping-zone-dialog
          [zone]="zoneEditing()"
          [others]="otherZones()"
          [newId]="newId('zone')"
          (done)="zoneDone($event)"
          (closed)="editing.set(null)"
        />
      }
      @case ('rate') {
        <app-shipping-rate-dialog
          [zoneName]="rateZone()?.name ?? ''"
          [rate]="rateEditing()"
          [taken]="takenRateNames()"
          [newId]="newId('rate')"
          (done)="rateDone($event)"
          (closed)="editing.set(null)"
        />
      }
      @case ('delete-zone') {
        <app-shipping-delete-dialog
          title="Delete zone?"
          [message]="'The zone ' + deleteName() + ' and its rates will be removed.'"
          action="Delete zone"
          (confirmed)="confirmDelete()"
          (closed)="editing.set(null)"
        />
      }
      @case ('delete-rate') {
        <app-shipping-delete-dialog
          title="Delete rate?"
          [message]="'The rate ' + deleteName() + ' will be removed.'"
          action="Delete rate"
          (confirmed)="confirmDelete()"
          (closed)="editing.set(null)"
        />
      }
    }
  `,
})
export class StoreShippingCard {
  private readonly api = inject(StoreSettingsApi);
  private readonly toast = inject(ToastService);

  readonly value = input.required<ShippingSettings>();
  readonly editable = input.required<boolean>();
  readonly saved = output<ShippingSettings>();

  protected readonly limits = STORE_LIMITS;
  protected readonly price = formatPrice;
  protected readonly editing = signal<Editing | null>(null);
  protected readonly saving = signal(false);

  /** Draft of the zones: changes with the dialogs, sent with "Save shipping". */
  protected readonly zones = linkedSignal<ShippingZone[]>(() => structuredClone(this.value().zones));
  protected readonly dirty = computed(() => JSON.stringify(this.zones()) !== JSON.stringify(this.value().zones));
  protected readonly problem = computed(() => validateShipping({ zones: this.zones() }));

  // ── What the open dialog is editing ──
  protected readonly zoneEditing = computed(() => {
    const e = this.editing();
    return e?.kind === 'zone' ? e.zone : undefined;
  });
  protected readonly otherZones = computed(() => this.zones().filter((z) => z.id !== this.zoneEditing()?.id));
  protected readonly rateZone = computed(() => {
    const e = this.editing();
    return e?.kind === 'rate' ? this.zones().find((z) => z.id === e.zoneId) : undefined;
  });
  protected readonly rateEditing = computed(() => {
    const e = this.editing();
    return e?.kind === 'rate' ? e.rate : undefined;
  });
  protected readonly takenRateNames = computed(() =>
    (this.rateZone()?.rates ?? []).filter((r) => r.id !== this.rateEditing()?.id).map((r) => r.name),
  );
  protected readonly deleteName = computed(() => {
    const e = this.editing();
    return e?.kind === 'delete-zone' ? e.zone.name : e?.kind === 'delete-rate' ? e.rate.name : '';
  });

  protected countriesText(z: ShippingZone): string {
    if (z.restOfWorld) return 'Rest of world: every country not in another zone.';
    const names = z.countries.map(countryName);
    return names.length <= 4 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`;
  }

  /** New id (zone_… or rate_…), which does not exist yet. */
  protected newId(kind: 'zone' | 'rate'): string {
    const used = new Set(this.zones().flatMap((z) => [z.id, ...z.rates.map((r) => r.id)]));
    let n = 1;
    while (used.has(`${kind}_new${n}`)) n++;
    return `${kind}_new${n}`;
  }

  protected zoneDone(zone: ShippingZone): void {
    const existing = this.zones().some((z) => z.id === zone.id);
    this.zones.update((list) => (existing ? list.map((z) => (z.id === zone.id ? zone : z)) : [...list, zone]));
    // A new zone has no rates: we immediately move on to asking for one.
    this.editing.set(existing || zone.rates.length ? null : { kind: 'rate', zoneId: zone.id });
  }

  protected rateDone(rate: ShippingRate): void {
    const e = this.editing();
    if (e?.kind !== 'rate') return;
    this.zones.update((list) =>
      list.map((z) => {
        if (z.id !== e.zoneId) return z;
        const exists = z.rates.some((r) => r.id === rate.id);
        return { ...z, rates: exists ? z.rates.map((r) => (r.id === rate.id ? rate : r)) : [...z.rates, rate] };
      }),
    );
    this.editing.set(null);
  }

  protected confirmDelete(): void {
    const e = this.editing();
    if (e?.kind === 'delete-zone') this.zones.update((list) => list.filter((z) => z.id !== e.zone.id));
    else if (e?.kind === 'delete-rate')
      this.zones.update((list) => list.map((z) => (z.id === e.zone.id ? { ...z, rates: z.rates.filter((r) => r.id !== e.rate.id) } : z)));
    this.editing.set(null);
  }

  protected async save(): Promise<void> {
    const shipping: ShippingSettings = { zones: this.zones() };
    const problem = validateShipping(shipping);
    if (problem) {
      this.toast.error(problem);
      return;
    }
    this.saving.set(true);
    try {
      const saved = await firstValueFrom(this.api.updateShipping(shipping));
      this.saved.emit(saved);
      this.toast.success('Shipping settings saved.');
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }
}
