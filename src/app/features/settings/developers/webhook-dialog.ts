import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormField, FormRoot, form, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { FieldError } from '../../../shared/ui/field-error';
import { DevelopersApi } from '../../developers/data-access/developers.api';
import {
  Developers,
  WEBHOOK_EVENTS,
  Webhook,
  WebhookEvent,
  WebhookRequest,
} from '../../developers/data-access/developers.models';

const GROUPS = ['Orders', 'Products', 'Inventory', 'Customers'] as const;

/** Adds a webhook endpoint, or edits the one passed in `webhook`. */
@Component({
  selector: 'app-webhook-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, FormRoot, FormField, FieldError],
  template: `
    <app-dialog [title]="webhook() ? 'Edit endpoint' : 'Add endpoint'" (closed)="closed.emit()">
      <form id="webhook-form" [formRoot]="hookForm" class="space-y-4">
        <p>We send a signed JSON request to this URL each time one of the chosen events happens.</p>

        <div>
          <label class="label" for="webhook-url">Endpoint URL</label>
          <input
            id="webhook-url"
            type="text"
            inputmode="url"
            class="input font-mono text-xs"
            autocomplete="off"
            placeholder="https://example.com/hooks/emporia"
            [formField]="hookForm.url"
            [attr.aria-invalid]="hookForm.url().touched() && hookForm.url().invalid()"
          />
          <app-field-error [field]="hookForm.url" />
        </div>

        <div>
          <label class="label" for="webhook-description">Description (optional)</label>
          <input
            id="webhook-description"
            type="text"
            class="input"
            autocomplete="off"
            [formField]="hookForm.description"
          />
        </div>

        <fieldset>
          <div class="mb-1.5 flex items-center justify-between gap-3">
            <legend class="label !mb-0">Events</legend>
            <label class="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
              <input
                type="checkbox"
                class="checkbox"
                [checked]="allSelected()"
                (change)="toggleAll($any($event.target).checked)"
              />
              Select all
            </label>
          </div>
          <div class="space-y-3">
            @for (g of groups; track g.name) {
              <div>
                <p class="mb-1 text-xs font-semibold text-muted">{{ g.name }}</p>
                <div class="space-y-1.5">
                  @for (e of g.events; track e.value) {
                    <label class="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
                      <input
                        type="checkbox"
                        class="checkbox mt-0.5"
                        [checked]="model().events.includes(e.value)"
                        (change)="toggle(e.value, $any($event.target).checked)"
                      />
                      <span>
                        <span class="font-mono text-xs">{{ e.value }}</span>
                        <span class="block text-xs text-muted">{{ e.description }}</span>
                      </span>
                    </label>
                  }
                </div>
              </div>
            }
          </div>
          @if (eventsError(); as msg) {
            <p class="field-error" role="alert">{{ msg }}</p>
          }
        </fieldset>
      </form>

      <ng-container dialog-actions>
        <button type="button" class="btn-ghost" (click)="closed.emit()">Cancel</button>
        <button
          type="submit"
          form="webhook-form"
          class="btn-primary"
          [disabled]="hookForm().submitting()"
        >
          {{ hookForm().submitting() ? 'Saving…' : webhook() ? 'Save changes' : 'Add endpoint' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class WebhookDialog {
  private readonly api = inject(DevelopersApi);

  /** Endpoint to edit; leave it out to add a new one. */
  readonly webhook = input<Webhook | null>(null);
  readonly saved = output<{ developers: Developers; edited: boolean }>();
  readonly closed = output<void>();

  protected readonly groups = GROUPS.map((name) => ({
    name,
    events: WEBHOOK_EVENTS.filter((e) => e.group === name),
  }));

  /** Starts from the values of the endpoint being edited, or empty for a new endpoint. */
  protected readonly model = linkedSignal<WebhookRequest>(() => {
    const current = this.webhook();
    return current
      ? { url: current.url, description: current.description, events: [...current.events] }
      : { url: '', description: '', events: [] };
  });
  protected readonly eventsError = signal<string | null>(null);
  protected readonly allSelected = computed(() => this.model().events.length === WEBHOOK_EVENTS.length);

  protected readonly hookForm = form(
    this.model,
    (f) => {
      required(f.url, { message: 'Endpoint URL is required' });
    },
    {
      submission: {
        action: async (f) => {
          const request = f().value();
          this.eventsError.set(null);
          const current = this.webhook();
          try {
            const developers = current
              ? await firstValueFrom(this.api.updateWebhook(current.id, request))
              : await firstValueFrom(this.api.createWebhook(request));
            this.saved.emit({ developers, edited: !!current });
            return undefined;
          } catch (e) {
            const message = errorMessage(e);
            if (message.startsWith('Choose at least')) {
              this.eventsError.set(message);
              return undefined;
            }
            // Invalid URL (422), duplicate (409) or too many endpoints (422) are shown on the URL field.
            return [{ fieldTree: f.url, kind: 'server', message }];
          }
        },
      },
    },
  );

  protected toggle(event: WebhookEvent, checked: boolean): void {
    this.model.update((m) => ({
      ...m,
      events: checked ? [...m.events, event] : m.events.filter((e) => e !== event),
    }));
  }

  protected toggleAll(checked: boolean): void {
    this.model.update((m) => ({ ...m, events: checked ? WEBHOOK_EVENTS.map((e) => e.value) : [] }));
  }
}
