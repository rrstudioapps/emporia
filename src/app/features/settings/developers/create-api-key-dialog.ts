import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormField, FormRoot, form, maxLength, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { FieldError } from '../../../shared/ui/field-error';
import { Icon } from '../../../shared/ui/icon';
import { ToastService } from '../../../shared/ui/toast.service';
import { DevelopersApi } from '../../developers/data-access/developers.api';
import { ApiKeyAccess, Developers } from '../../developers/data-access/developers.models';

const NAME_MESSAGE = 'Give the key a name (up to 40 characters).';

interface KeyForm {
  name: string;
  access: ApiKeyAccess;
  /** Validity days as text ('0' = never expires), because the select works with strings. */
  expires: string;
}

/** Creates an API key; on success the same dialog shows the secret once, ready to copy. */
@Component({
  selector: 'app-create-api-key-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, FormRoot, FormField, FieldError, Icon],
  template: `
    <app-dialog [title]="secret() ? 'API key created' : 'Create API key'" (closed)="closed.emit()">
      @if (secret(); as value) {
        <div class="space-y-3">
          <p>
            <b>Copy your key now. You won't be able to see it again.</b>
            Store it somewhere safe, like a password manager.
          </p>
          <div class="flex gap-2">
            <input
              #secretField
              type="text"
              readonly
              class="input font-mono text-xs"
              aria-label="Secret key"
              [value]="value"
              (focus)="secretField.select()"
            />
            <button type="button" class="btn-secondary shrink-0" (click)="copy(value)">
              <app-icon name="copy" [size]="16" /> Copy
            </button>
          </div>
        </div>
      } @else {
        <form id="create-api-key-form" [formRoot]="keyForm" class="space-y-4">
          <p>Use a name that tells you where the key is used, so you can revoke the right one later.</p>

          <div>
            <label class="label" for="key-name">Name</label>
            <input
              id="key-name"
              type="text"
              class="input"
              autocomplete="off"
              placeholder="e.g. Production backend"
              [formField]="keyForm.name"
              [attr.aria-invalid]="keyForm.name().touched() && keyForm.name().invalid()"
            />
            <app-field-error [field]="keyForm.name" />
          </div>

          <fieldset>
            <legend class="label">Access</legend>
            <div class="space-y-2">
              @for (o of accessOptions; track o.value) {
                <label class="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
                  <input
                    type="radio"
                    name="key-access"
                    class="size-4 accent-[var(--app-accent)]"
                    [value]="o.value"
                    [checked]="model().access === o.value"
                    (change)="setAccess(o.value)"
                  />
                  {{ o.label }}
                </label>
              }
            </div>
          </fieldset>

          <div>
            <label class="label" for="key-expires">Expiration</label>
            <select id="key-expires" class="input" [formField]="keyForm.expires">
              @for (o of expiryOptions; track o.value) {
                <option [value]="o.value">{{ o.label }}</option>
              }
            </select>
          </div>
        </form>
      }

      <ng-container dialog-actions>
        @if (secret()) {
          <button type="button" class="btn-primary" (click)="closed.emit()">Done</button>
        } @else {
          <button type="button" class="btn-ghost" (click)="closed.emit()">Cancel</button>
          <button
            type="submit"
            form="create-api-key-form"
            class="btn-primary"
            [disabled]="keyForm().submitting()"
          >
            {{ keyForm().submitting() ? 'Creating…' : 'Create key' }}
          </button>
        }
      </ng-container>
    </app-dialog>
  `,
})
export class CreateApiKeyDialog {
  private readonly api = inject(DevelopersApi);
  private readonly toast = inject(ToastService);
  private readonly secretField = viewChild<ElementRef<HTMLInputElement>>('secretField');

  /** Emitted as soon as the key exists, so the list behind the dialog is already up to date. */
  readonly created = output<Developers>();
  readonly closed = output<void>();

  protected readonly accessOptions: { value: ApiKeyAccess; label: string }[] = [
    { value: 'read', label: 'Read only — view data' },
    { value: 'write', label: 'Read & write — view and change data' },
  ];
  protected readonly expiryOptions = [
    { value: '0', label: 'Never' },
    { value: '30', label: '30 days' },
    { value: '90', label: '90 days' },
    { value: '365', label: '1 year' },
  ];

  /** The full secret: it only lives here, in memory, until the dialog closes. */
  protected readonly secret = signal<string | null>(null);

  protected readonly model = signal<KeyForm>({ name: '', access: 'read', expires: '0' });

  protected readonly keyForm = form(
    this.model,
    (f) => {
      required(f.name, { message: NAME_MESSAGE });
      maxLength(f.name, 40, { message: NAME_MESSAGE });
    },
    {
      submission: {
        action: async (f) => {
          const { name, access, expires } = f().value();
          const days = Number(expires);
          try {
            const result = await firstValueFrom(
              this.api.createKey({
                name,
                access,
                expiresInDays: days === 0 ? null : (days as 30 | 90 | 365),
              }),
            );
            this.created.emit(result.developers);
            this.secret.set(result.secret);
            return undefined;
          } catch (e) {
            // Duplicate name (409), limit reached or invalid name (422) are shown on the name field.
            return [{ fieldTree: f.name, kind: 'server', message: errorMessage(e) }];
          }
        },
      },
    },
  );

  protected setAccess(access: ApiKeyAccess): void {
    this.model.update((m) => ({ ...m, access }));
  }

  /** Copies the secret; if the clipboard is not available, selects it so Ctrl/⌘ C works. */
  protected async copy(value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.toast.success('API key copied.');
    } catch {
      this.secretField()?.nativeElement.select();
    }
  }
}
