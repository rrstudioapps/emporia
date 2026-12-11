import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormField, FormRoot, form, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { FieldError } from '../../../shared/ui/field-error';
import { Icon } from '../../../shared/ui/icon';
import { CustomersApi } from '../data-access/customers.api';
import { CustomerBulkResult, SUGGESTED_TAGS } from '../data-access/customers.models';
import { validateTag } from '../data-access/customers.validation';

/** Bulk action: the same tag for all selected customers. */
@Component({
  selector: 'app-add-tag-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, FormRoot, FormField, FieldError, Icon],
  template: `
    <app-dialog title="Add tag" (closed)="closed.emit()">
      <form id="add-tag-form" [formRoot]="tagForm" class="space-y-4">
        <p>
          Add a tag to
          <b class="text-ink">{{ ids().length }} {{ ids().length === 1 ? 'customer' : 'customers' }}</b>.
        </p>

        <div>
          <label class="label" for="bulk-tag">Tag</label>
          <input
            id="bulk-tag"
            class="input"
            list="bulk-tag-suggestions"
            autocomplete="off"
            placeholder="e.g. wholesale"
            [formField]="tagForm.tag"
            [attr.aria-invalid]="tagForm.tag().touched() && tagForm.tag().invalid()"
          />
          <datalist id="bulk-tag-suggestions">
            @for (t of suggestions; track t) {
              <option [value]="t"></option>
            }
          </datalist>
          <app-field-error [field]="tagForm.tag" />
        </div>

        @if (error(); as err) {
          <div class="flex items-start gap-2 rounded-lg bg-bad-soft px-3.5 py-3 text-bad" role="alert">
            <app-icon name="circle-alert" [size]="16" class="mt-0.5" />
            {{ err }}
          </div>
        }
      </form>

      <ng-container dialog-actions>
        <button type="button" class="btn-ghost" (click)="closed.emit()">Cancel</button>
        <button type="submit" form="add-tag-form" class="btn-primary" [disabled]="tagForm().submitting()">
          {{ tagForm().submitting() ? 'Adding…' : 'Add tag' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class AddTagDialog {
  private readonly api = inject(CustomersApi);

  readonly ids = input.required<string[]>();
  readonly done = output<{ result: CustomerBulkResult; tag: string }>();
  readonly closed = output<void>();

  protected readonly suggestions = SUGGESTED_TAGS;
  protected readonly error = signal<string | null>(null);
  private readonly model = signal({ tag: '' });

  protected readonly tagForm = form(
    this.model,
    (f) => {
      validate(f.tag, ({ value }) => {
        const message = validateTag(value());
        return message ? { kind: 'tag', message: message.replace(/\.$/, '') } : undefined;
      });
    },
    {
      submission: {
        action: async (f) => {
          this.error.set(null);
          const tag = f().value().tag.trim().toLowerCase();
          try {
            this.done.emit({ result: await firstValueFrom(this.api.addTagMany({ ids: this.ids(), tag })), tag });
          } catch (e) {
            this.error.set(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );
}
