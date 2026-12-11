import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { AccessService } from '../../../core/auth/access.service';
import { Icon } from '../../../shared/ui/icon';
import { LoadError } from '../../../shared/ui/load-error';
import { ToastService } from '../../../shared/ui/toast.service';
import { fmt } from '../../../shared/utils/format';
import { DevelopersApi } from '../../developers/data-access/developers.api';
import { ApiKey, Developers, Webhook } from '../../developers/data-access/developers.models';
import { CreateApiKeyDialog } from './create-api-key-dialog';
import { DeleteWebhookDialog } from './delete-webhook-dialog';
import { RevokeApiKeyDialog } from './revoke-api-key-dialog';
import { WebhookDeliveriesDialog } from './webhook-deliveries-dialog';
import { WebhookDialog } from './webhook-dialog';

@Component({
  selector: 'app-developers-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    Icon,
    LoadError,
    CreateApiKeyDialog,
    RevokeApiKeyDialog,
    WebhookDialog,
    DeleteWebhookDialog,
    WebhookDeliveriesDialog,
  ],
  template: `
    <div class="space-y-6">
      @if (resource.error(); as err) {
        <app-load-error [message]="message(err)" (retry)="resource.reload()" />
      }

      @if (!canManage()) {
        <p class="flex items-start gap-2 rounded-lg bg-surface-2 px-4 py-3 text-sm text-ink-2">
          <app-icon name="lock" [size]="16" class="mt-0.5 shrink-0" />
          Only Owners and Admins can manage API keys and webhooks.
        </p>
      }

      @if (data(); as dev) {
        <!-- API keys -->
        <section class="card" aria-labelledby="keys-title">
          <div class="card-header">
            <div>
              <h2 id="keys-title" class="card-title">API keys</h2>
              <p class="text-xs text-muted">
                Use API keys to read or change your workspace data from your own code.
              </p>
            </div>
            @if (canManage()) {
              <button type="button" class="btn-primary" (click)="creating.set(true)">
                <app-icon name="plus" [size]="16" /> Create API key
              </button>
            }
          </div>

          <!-- Phones: one card per key -->
          <ul class="divide-y divide-line sm:hidden" role="list" aria-label="API keys">
            @for (k of dev.keys; track k.id) {
              <li class="space-y-3 px-5 py-4">
                <div class="min-w-0">
                  <p class="truncate font-medium">{{ k.name }}</p>
                  <p class="font-mono text-xs text-muted">{{ k.prefix }}••••</p>
                </div>
                <dl class="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div>
                    <dt class="text-xs text-muted">Access</dt>
                    <dd><ng-container *ngTemplateOutlet="accessCell; context: { $implicit: k }" /></dd>
                  </div>
                  <div>
                    <dt class="text-xs text-muted">Last used</dt>
                    <dd class="text-ink-2">{{ lastUsed(k) }}</dd>
                  </div>
                  <div class="col-span-2">
                    <dt class="text-xs text-muted">Expires</dt>
                    <dd><ng-container *ngTemplateOutlet="expiresCell; context: { $implicit: k }" /></dd>
                  </div>
                </dl>
                @if (canManage()) {
                  <div><ng-container *ngTemplateOutlet="revokeButton; context: { $implicit: k }" /></div>
                }
              </li>
            } @empty {
              <li class="px-5 py-4 text-sm text-muted">No API keys yet.</li>
            }
          </ul>

          <!-- Table (from 640px) -->
          <div class="hidden overflow-x-auto sm:block">
            <table class="table min-w-[720px]">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Key</th>
                  <th>Access</th>
                  <th>Last used</th>
                  <th>Expires</th>
                  <th class="w-28"><span class="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                @for (k of dev.keys; track k.id) {
                  <tr>
                    <td class="font-medium">{{ k.name }}</td>
                    <td class="font-mono text-xs">{{ k.prefix }}••••</td>
                    <td><ng-container *ngTemplateOutlet="accessCell; context: { $implicit: k }" /></td>
                    <td class="text-ink-2">{{ lastUsed(k) }}</td>
                    <td><ng-container *ngTemplateOutlet="expiresCell; context: { $implicit: k }" /></td>
                    <td class="text-right">
                      @if (canManage()) {
                        <ng-container *ngTemplateOutlet="revokeButton; context: { $implicit: k }" />
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="6" class="text-muted">No API keys yet.</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        <!-- Webhooks -->
        <section class="card" aria-labelledby="webhooks-title">
          <div class="card-header">
            <div>
              <h2 id="webhooks-title" class="card-title">Webhooks</h2>
              <p class="text-xs text-muted">Send events to your own endpoints as they happen.</p>
            </div>
            @if (canManage()) {
              <button type="button" class="btn-primary" (click)="editing.set('new')">
                <app-icon name="plus" [size]="16" /> Add endpoint
              </button>
            }
          </div>

          <ul class="divide-y divide-line" role="list" aria-label="Webhook endpoints">
            @for (w of dev.webhooks; track w.id) {
              <li class="space-y-3 px-5 py-4">
                <div class="flex items-start gap-3">
                  <div class="min-w-0 flex-1">
                    <p class="truncate font-mono text-sm" [title]="w.url">{{ w.url }}</p>
                    @if (w.description) {
                      <p class="truncate text-sm text-ink-2">{{ w.description }}</p>
                    }
                    <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      <span class="tabular">{{ eventsLabel(w) }}</span>
                      @if (w.enabled) {
                        <span class="badge bg-good-soft text-good">Active</span>
                      } @else {
                        <span class="badge bg-surface-2 text-ink-2">Disabled</span>
                      }
                      @if (w.lastDelivery; as last) {
                        @if (last.status === 'succeeded') {
                          <span class="tabular inline-flex items-center gap-1 text-good">
                            <app-icon name="check" [size]="12" /> {{ last.statusCode }}
                            <span class="text-muted">· {{ relative(last.at) }}</span>
                          </span>
                        } @else {
                          <span class="tabular inline-flex items-center gap-1 text-bad">
                            <app-icon name="x" [size]="12" /> {{ last.statusCode }}
                            <span class="text-muted">· {{ relative(last.at) }}</span>
                          </span>
                        }
                      } @else {
                        <span>No deliveries yet</span>
                      }
                    </p>
                  </div>
                  @if (canManage()) {
                    <input
                      type="checkbox"
                      role="switch"
                      class="switch mt-0.5 shrink-0"
                      [attr.aria-label]="'Enable ' + w.url"
                      [checked]="w.enabled"
                      [disabled]="busy()"
                      (change)="toggle(w, $any($event.target))"
                    />
                  }
                </div>
                <div class="flex flex-wrap gap-1">
                  @if (canManage()) {
                    <button
                      type="button"
                      class="btn-secondary h-8"
                      [attr.aria-label]="'Send test event to ' + w.url"
                      [disabled]="busy()"
                      (click)="sendTest(w)"
                    >
                      Send test
                    </button>
                  }
                  <button
                    type="button"
                    class="btn-secondary h-8"
                    [attr.aria-label]="'Deliveries of ' + w.url"
                    (click)="viewing.set(w)"
                  >
                    Deliveries
                  </button>
                  @if (canManage()) {
                    <button
                      type="button"
                      class="btn-ghost h-8"
                      [attr.aria-label]="'Edit ' + w.url"
                      [disabled]="busy()"
                      (click)="editing.set(w)"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      class="btn-ghost h-8 text-bad hover:bg-bad-soft hover:text-bad"
                      [attr.aria-label]="'Delete ' + w.url"
                      [disabled]="busy()"
                      (click)="deleting.set(w)"
                    >
                      <app-icon name="trash" [size]="14" /> Delete
                    </button>
                  }
                </div>
              </li>
            } @empty {
              <li class="px-5 py-4 text-sm text-muted">No endpoints yet.</li>
            }
          </ul>
        </section>
      } @else if (resource.isLoading()) {
        <div class="space-y-6" aria-busy="true" aria-label="Loading API keys and webhooks">
          <div class="card h-60 animate-pulse bg-surface-2/50"></div>
          <div class="card h-48 animate-pulse bg-surface-2/50"></div>
        </div>
      }
    </div>

    <ng-template #accessCell let-k>
      <span class="badge bg-surface-2 text-ink-2">{{
        k.access === 'write' ? 'Read & write' : 'Read only'
      }}</span>
    </ng-template>

    <ng-template #expiresCell let-k>
      @if (isExpired(k)) {
        <span class="badge bg-bad-soft text-bad"
          ><app-icon name="circle-alert" [size]="12" /> Expired</span
        >
      } @else {
        <span class="text-ink-2">{{ k.expiresAt ? date(k.expiresAt) : 'Never' }}</span>
      }
    </ng-template>

    <ng-template #revokeButton let-k>
      <button
        type="button"
        class="btn-ghost h-8 text-bad hover:bg-bad-soft hover:text-bad"
        [attr.aria-label]="'Revoke ' + k.name"
        [disabled]="busy()"
        (click)="revoking.set(k)"
      >
        <app-icon name="trash" [size]="14" /> Revoke
      </button>
    </ng-template>

    @if (creating()) {
      <app-create-api-key-dialog (created)="data.set($event)" (closed)="creating.set(false)" />
    }

    @if (revoking(); as key) {
      <app-revoke-api-key-dialog
        [apiKey]="key"
        (revoked)="revoked(key, $event)"
        (closed)="revoking.set(null)"
      />
    }

    @if (editing(); as target) {
      <app-webhook-dialog
        [webhook]="target === 'new' ? null : target"
        (saved)="saved($event)"
        (closed)="editing.set(null)"
      />
    }

    @if (deleting(); as hook) {
      <app-delete-webhook-dialog
        [webhook]="hook"
        (deleted)="deleted($event)"
        (closed)="deleting.set(null)"
      />
    }

    @if (viewing(); as hook) {
      <app-webhook-deliveries-dialog
        [webhook]="hook"
        (changed)="refresh()"
        (closed)="viewing.set(null)"
      />
    }
  `,
})
export class DevelopersSettings {
  private readonly api = inject(DevelopersApi);
  private readonly toast = inject(ToastService);
  protected readonly access = inject(AccessService);

  protected readonly message = errorMessage;
  protected readonly relative = fmt.relative;
  protected readonly date = fmt.date;

  protected readonly resource = rxResource({ stream: () => this.api.get() });
  protected readonly data = linkedSignal<Developers | undefined>(() =>
    this.resource.hasValue() ? this.resource.value() : undefined,
  );
  protected readonly busy = signal(false);
  protected readonly creating = signal(false);
  protected readonly revoking = signal<ApiKey | null>(null);
  /** 'new' = add dialog, a webhook = edit dialog. */
  protected readonly editing = signal<Webhook | 'new' | null>(null);
  protected readonly deleting = signal<Webhook | null>(null);
  protected readonly viewing = signal<Webhook | null>(null);

  protected readonly canManage = computed(() => this.access.can('developers.manage'));

  protected lastUsed(key: ApiKey): string {
    return key.lastUsedAt ? fmt.relative(key.lastUsedAt) : 'Never';
  }

  protected isExpired(key: ApiKey): boolean {
    return !!key.expiresAt && new Date(key.expiresAt).getTime() <= Date.now();
  }

  protected eventsLabel(webhook: Webhook): string {
    const n = webhook.events.length;
    return `${n} ${n === 1 ? 'event' : 'events'}`;
  }

  protected revoked(key: ApiKey, developers: Developers): void {
    this.revoking.set(null);
    this.data.set(developers);
    this.toast.success(`API key "${key.name}" revoked.`);
  }

  protected saved({ developers, edited }: { developers: Developers; edited: boolean }): void {
    this.editing.set(null);
    this.data.set(developers);
    this.toast.success(edited ? 'Endpoint updated.' : 'Endpoint added.');
  }

  protected deleted(developers: Developers): void {
    this.deleting.set(null);
    this.data.set(developers);
    this.toast.success('Endpoint deleted.');
  }

  /** Fetches the endpoints again (new last delivery) without blanking the page. */
  protected async refresh(): Promise<void> {
    try {
      this.data.set(await firstValueFrom(this.api.get()));
    } catch {
      /* the list stays as it was: the next load will catch up */
    }
  }

  /** Enables or disables right away; if the server refuses, the switch goes back to the current state. */
  protected async toggle(webhook: Webhook, input: HTMLInputElement): Promise<void> {
    const enabled = input.checked;
    this.busy.set(true);
    try {
      this.data.set(await firstValueFrom(this.api.updateWebhook(webhook.id, { enabled })));
      this.toast.success(enabled ? 'Endpoint enabled.' : 'Endpoint disabled.');
    } catch (e) {
      input.checked = webhook.enabled;
      this.toast.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async sendTest(webhook: Webhook): Promise<void> {
    this.busy.set(true);
    try {
      const delivery = await firstValueFrom(this.api.testWebhook(webhook.id));
      if (delivery.status === 'succeeded') this.toast.success(`Test event sent: ${delivery.statusCode} OK.`);
      else this.toast.error(`Test event failed: the endpoint answered ${delivery.statusCode}.`);
      await this.refresh();
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
