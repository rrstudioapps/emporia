import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormField, FormRoot, form, validate } from '@angular/forms/signals';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { Dialog } from '../../../shared/ui/dialog';
import { FieldError } from '../../../shared/ui/field-error';
import { Icon } from '../../../shared/ui/icon';
import { CustomersApi } from '../data-access/customers.api';
import { CUSTOMER_LIMITS, CustomerDetail, CustomerInput } from '../data-access/customers.models';
import { isValidEmail } from '../data-access/customers.validation';

/** Edit name, email and country. Server errors (invalid email, email already in use) appear in the dialog. */
@Component({
  selector: 'app-edit-customer-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, FormRoot, FormField, FieldError, Icon],
  template: `
    <app-dialog title="Edit customer" (closed)="closed.emit()">
      <form id="edit-customer-form" [formRoot]="editForm" class="space-y-4">
        <div>
          <label class="label" for="customer-name">Name</label>
          <input
            id="customer-name"
            class="input"
            autocomplete="off"
            [formField]="editForm.name"
            [attr.aria-invalid]="editForm.name().touched() && editForm.name().invalid()"
          />
          <app-field-error [field]="editForm.name" />
        </div>

        <div>
          <label class="label" for="customer-email">Email</label>
          <input
            id="customer-email"
            class="input"
            type="text"
            inputmode="email"
            autocomplete="off"
            [formField]="editForm.email"
            [attr.aria-invalid]="editForm.email().touched() && editForm.email().invalid()"
          />
          <app-field-error [field]="editForm.email" />
        </div>

        <div>
          <label class="label" for="customer-country">Country</label>
          <select id="customer-country" class="input" [formField]="editForm.country">
            @for (c of countries.value() ?? []; track c) {
              <option [value]="c">{{ countryName(c) }}</option>
            }
          </select>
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
        <button type="submit" form="edit-customer-form" class="btn-primary" [disabled]="editForm().submitting()">
          {{ editForm().submitting() ? 'Saving…' : 'Save changes' }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class EditCustomerDialog implements OnInit {
  private readonly api = inject(CustomersApi);

  readonly customer = input.required<CustomerDetail>();
  readonly done = output<CustomerDetail>();
  readonly closed = output<void>();

  protected readonly error = signal<string | null>(null);
  protected readonly countries = rxResource({ stream: () => this.api.countries() });
  private readonly regions = new Intl.DisplayNames(['en'], { type: 'region' });
  protected readonly countryName = (code: string) => this.regions.of(code) ?? code;

  private readonly model = signal<CustomerInput>({ name: '', email: '', country: '' });

  protected readonly editForm = form(
    this.model,
    (f) => {
      // Same rules as the server (customers.validation.ts), so the error shows before submitting.
      validate(f.name, ({ value }) => {
        const name = value().trim();
        if (!name) return { kind: 'required', message: 'Enter the customer name' };
        return name.length > CUSTOMER_LIMITS.nameMax
          ? { kind: 'max', message: `Use at most ${CUSTOMER_LIMITS.nameMax} characters` }
          : undefined;
      });
      validate(f.email, ({ value }) => {
        if (!value().trim()) return { kind: 'required', message: 'Enter an email address' };
        return isValidEmail(value()) ? undefined : { kind: 'email', message: 'Enter a valid email address' };
      });
    },
    {
      submission: {
        action: async (f) => {
          this.error.set(null);
          const { name, email, country } = f().value();
          try {
            this.done.emit(await firstValueFrom(this.api.update(this.customer().id, { name, email, country })));
          } catch (e) {
            this.error.set(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );

  ngOnInit(): void {
    // The customer is an input: it is only available from ngOnInit onwards.
    const c = this.customer();
    this.model.set({ name: c.name, email: c.email, country: c.country });
  }
}
