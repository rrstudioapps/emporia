import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { AccessService } from '../../../core/auth/access.service';
import { Dialog } from '../../../shared/ui/dialog';
import { Icon } from '../../../shared/ui/icon';
import { LoadError } from '../../../shared/ui/load-error';
import { ToastService } from '../../../shared/ui/toast.service';
import { fmt } from '../../../shared/utils/format';
import { DevelopersApi } from '../../developers/data-access/developers.api';
import { Webhook, WebhookDelivery } from '../../developers/data-access/developers.models';

/** Recent deliveries of an endpoint (newest first), with "Redeliver" on the failed ones. */
@Component({
  selector: 'app-webhook-deliveries-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, Icon, LoadError],
  template: `
    <app-dialog title="Deliveries" (closed)="closed.emit()">
      <div class="space-y-3">
        <p class="break-all font-mono text-xs" [title]="webhook().url">{{ webhook().url }}</p>

        @if (resource.error(); as err) {
          <app-load-error [message]="message(err)" (retry)="resource.reload()" />
        }

        @if (items(); as list) {
          <ul class="-mx-1 divide-y divide-line" role="list" aria-label="Deliveries">
            @for (d of list; track d.id) {
              <li class="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-1 py-2.5">
                <div class="min-w-0 flex-1 basis-40">
                  <p class="truncate font-mono text-xs text-ink">{{ d.event }}</p>
                  <p class="tabular text-xs text-muted">{{ d.durationMs }} ms · {{ relative(d.at) }}</p>
                </div>
                @if (d.status === 'succeeded') {
                  <span class="badge bg-good-soft text-good"
                    ><app-icon name="check" [size]="12" /> {{ d.statusCode }}</span
                  >
                } @else {
                  <span class="badge bg-bad-soft text-bad"
                    ><app-icon name="x" [size]="12" /> {{ d.statusCode }} Failed</span
                  >
                  @if (canManage()) {
                    <button
                      type="button"
                      class="btn-secondary h-8"
                      [attr.aria-label]="'Redeliver ' + d.event + ' from ' + relative(d.at)"
                      [disabled]="busy()"
                      (click)="redeliver(d)"
                    >
                      Redeliver
                    </button>
                  }
                }
              </li>
            } @empty {
              <li class="py-3 text-sm text-muted">No deliveries yet. Send a test event to see one here.</li>
            }
          </ul>
        } @else if (resource.isLoading()) {
          <div class="space-y-2" aria-busy="true" aria-label="Loading deliveries">
            <div class="h-10 animate-pulse rounded-lg bg-surface-2/50"></div>
            <div class="h-10 animate-pulse rounded-lg bg-surface-2/50"></div>
            <div class="h-10 animate-pulse rounded-lg bg-surface-2/50"></div>
          </div>
        }
      </div>

      <ng-container dialog-actions>
        <button type="button" class="btn-primary" (click)="closed.emit()">Close</button>
      </ng-container>
    </app-dialog>
  `,
})
export class WebhookDeliveriesDialog {
  private readonly api = inject(DevelopersApi);
  private readonly toast = inject(ToastService);
  private readonly access = inject(AccessService);

  readonly webhook = input.required<Webhook>();
  /** The list changed (a delivery was resent): the page refreshes the endpoint's last delivery. */
  readonly changed = output<void>();
  readonly closed = output<void>();

  protected readonly message = errorMessage;
  protected readonly relative = fmt.relative;
  protected readonly busy = signal(false);
  protected readonly canManage = computed(() => this.access.can('developers.manage'));

  protected readonly resource = rxResource({
    params: () => this.webhook().id,
    stream: ({ params }) => this.api.deliveries(params),
  });
  protected readonly items = computed<WebhookDelivery[] | undefined>(() =>
    this.resource.hasValue() ? this.resource.value() : undefined,
  );

  protected async redeliver(delivery: WebhookDelivery): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.redeliver(this.webhook().id, delivery.id));
      this.toast.success('Delivery resent.');
      this.resource.reload();
      this.changed.emit();
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
