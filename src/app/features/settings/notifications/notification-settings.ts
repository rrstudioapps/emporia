import { ChangeDetectionStrategy, Component, inject, linkedSignal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FieldTree, FormField, FormRoot, form, min } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { FieldError } from '../../../shared/ui/field-error';
import { ToastService } from '../../../shared/ui/toast.service';
import { SettingsApi } from '../data-access/settings.api';
import { NotificationPrefs } from '../data-access/settings.models';
import { SettingsCard } from '../settings-card';
import { LoadError } from '../../../shared/ui/load-error';

type ToggleKey =
  'weeklyReport' | 'lowStockAlerts' | 'refundAlerts' | 'newOrders' | 'productUpdates';

const DEFAULTS: NotificationPrefs = {
  weeklyReport: false,
  lowStockAlerts: false,
  refundAlerts: false,
  newOrders: false,
  productUpdates: false,
  lowStockThreshold: 0,
  channel: 'email',
};

@Component({
  selector: 'app-notification-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, FormRoot, FieldError, SettingsCard, LoadError],
  template: `
    @if (prefs.error(); as err) {
      <app-load-error [message]="message(err)" (retry)="prefs.reload()" />
    } @else {
      <form [formRoot]="prefsForm" class="space-y-6">
        <app-settings-card
          title="Email & alerts"
          description="Choose what Emporia should tell you about."
        >
          <ul class="-my-3 divide-y divide-line">
            @for (item of toggles; track item.key) {
              <li class="flex items-start justify-between gap-6 py-3">
                <label [for]="item.key" class="cursor-pointer">
                  <span class="block text-sm font-medium">{{ item.label }}</span>
                  <span class="block text-xs text-muted">{{ item.hint }}</span>
                </label>
                <input
                  [id]="item.key"
                  type="checkbox"
                  class="switch mt-0.5"
                  [formField]="toggleField(item.key)"
                />
              </li>
            }
          </ul>
        </app-settings-card>

        <app-settings-card
          title="Delivery"
          description="Where alerts are sent and when they trigger."
        >
          <div class="grid gap-5 sm:grid-cols-2">
            <div>
              <label class="label" for="channel">Channel</label>
              <select id="channel" class="input" [formField]="prefsForm.channel">
                <option value="email">Email</option>
                <option value="slack">Slack</option>
                <option value="both">Email + Slack</option>
              </select>
            </div>
            <div>
              <label class="label" for="threshold">Low-stock threshold (units)</label>
              <input
                id="threshold"
                type="number"
                class="input"
                [formField]="prefsForm.lowStockThreshold"
                [attr.aria-invalid]="prefsForm.lowStockThreshold().invalid()"
              />
              <app-field-error [field]="prefsForm.lowStockThreshold" />
              <p class="mt-1.5 text-xs text-muted">
                Alert when a variant has this many units left or fewer.
              </p>
            </div>
          </div>

          <div card-footer class="flex justify-end gap-2 border-t border-line px-5 py-4">
            <button
              type="submit"
              class="btn-primary"
              [disabled]="!prefsForm().dirty() || prefsForm().submitting()"
            >
              {{ prefsForm().submitting() ? 'Saving…' : 'Save preferences' }}
            </button>
          </div>
        </app-settings-card>
      </form>
    }
  `,
})
export class NotificationSettings {
  private readonly api = inject(SettingsApi);
  private readonly toast = inject(ToastService);

  protected readonly toggles: { key: ToggleKey; label: string; hint: string }[] = [
    {
      key: 'weeklyReport',
      label: 'Weekly report',
      hint: 'Revenue, orders and best sellers every Monday.',
    },
    { key: 'lowStockAlerts', label: 'Low-stock alerts', hint: 'When a product runs low on stock.' },
    { key: 'refundAlerts', label: 'Refunds', hint: 'When an order is refunded.' },
    { key: 'newOrders', label: 'New orders', hint: 'A daily digest of the orders placed.' },
    {
      key: 'productUpdates',
      label: 'Product updates',
      hint: 'New Emporia features, at most once a month.',
    },
  ];

  protected readonly message = errorMessage;
  protected readonly prefs = rxResource({ stream: () => this.api.getNotifications() });
  private readonly model = linkedSignal<NotificationPrefs>(() =>
    this.prefs.hasValue() ? this.prefs.value() : DEFAULTS,
  );

  protected readonly prefsForm = form(
    this.model,
    (p) => {
      min(p.lowStockThreshold, 0, { message: 'Must be zero or more' });
    },
    {
      submission: {
        action: async (f) => {
          try {
            const saved = await firstValueFrom(this.api.updateNotifications(f().value()));
            f().reset(saved);
            this.toast.success('Notification preferences saved.');
          } catch (e) {
            this.toast.error(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );

  /** Explicit return type keeps template type-checking cheap. */
  protected toggleField(key: ToggleKey): FieldTree<boolean> {
    return this.prefsForm[key];
  }
}
