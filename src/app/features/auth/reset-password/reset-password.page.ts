import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormField, FormRoot, form, minLength, required, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { FieldError } from '../../../shared/ui/field-error';
import { Icon } from '../../../shared/ui/icon';
import { PasswordStrength } from '../../../shared/ui/password-strength';

@Component({
  selector: 'app-reset-password-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, FormRoot, RouterLink, FieldError, Icon, PasswordStrength],
  template: `
    @if (done()) {
      <span class="grid size-12 place-items-center rounded-full bg-good-soft text-good">
        <app-icon name="circle-check" [size]="22" />
      </span>
      <h1 class="mt-5 text-2xl font-semibold tracking-tight">Password updated</h1>
      <p class="mt-1.5 text-sm text-muted">You can now sign in with your new password.</p>
      <a routerLink="/login" class="btn-primary mt-6 h-10 w-full">Continue to sign in</a>
    } @else if (!token()) {
      <span class="grid size-12 place-items-center rounded-full bg-bad-soft text-bad">
        <app-icon name="circle-x" [size]="22" />
      </span>
      <h1 class="mt-5 text-2xl font-semibold tracking-tight">Missing reset link</h1>
      <p class="mt-1.5 text-sm text-muted">Open this page from the link in your email, or request a new one.</p>
      <a routerLink="/forgot-password" class="btn-primary mt-6 h-10 w-full">Request a new link</a>
    } @else {
      <h1 class="text-2xl font-semibold tracking-tight">Set a new password</h1>
      <p class="mt-1.5 text-sm text-muted">Choose a password you don't use for other accounts.</p>

      <form [formRoot]="resetForm" class="mt-6 space-y-4">
        @if (serverError(); as err) {
          <div class="flex items-start gap-2 rounded-lg bg-bad-soft px-3.5 py-3 text-sm text-bad" role="alert">
            <app-icon name="circle-alert" [size]="16" class="mt-0.5" />
            <span>
              {{ err }}
              <a routerLink="/forgot-password" class="ml-1 font-medium underline underline-offset-2">Request a new link</a>
            </span>
          </div>
        }

        <div>
          <label class="label" for="password">New password</label>
          <input id="password" type="password" class="input" autocomplete="new-password"
            [formField]="resetForm.password"
            [attr.aria-invalid]="resetForm.password().touched() && resetForm.password().invalid()" />
          <app-password-strength [password]="model().password" />
          <p class="mt-1.5 text-xs text-muted">At least 8 characters.</p>
          <app-field-error [field]="resetForm.password" />
        </div>

        <div>
          <label class="label" for="confirm">Confirm new password</label>
          <input id="confirm" type="password" class="input" autocomplete="new-password"
            [formField]="resetForm.confirm"
            [attr.aria-invalid]="resetForm.confirm().touched() && resetForm.confirm().invalid()" />
          <app-field-error [field]="resetForm.confirm" />
        </div>

        <button type="submit" class="btn-primary h-10 w-full" [disabled]="resetForm().submitting()">
          @if (resetForm().submitting()) {
            <span class="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"></span>
            Updating…
          } @else {
            Update password
          }
        </button>
      </form>

      <p class="mt-6 text-center text-sm text-muted">
        <a routerLink="/login" class="font-medium text-accent hover:underline">Back to sign in</a>
      </p>
    }
  `,
})
export class ResetPasswordPage {
  private readonly auth = inject(AuthService);

  /** Bound from ?token=… by withComponentInputBinding(). */
  readonly token = input<string>();

  protected readonly serverError = signal<string | null>(null);
  protected readonly done = signal(false);

  protected readonly model = signal({ password: '', confirm: '' });

  protected readonly resetForm = form(
    this.model,
    (f) => {
      required(f.password, { message: 'Choose a password' });
      minLength(f.password, 8, { message: 'Use at least 8 characters' });
      validate(f.confirm, ({ value, valueOf }) =>
        value() === valueOf(f.password) ? undefined : { kind: 'mismatch', message: 'Passwords do not match' },
      );
    },
    {
      submission: {
        action: async (f) => {
          this.serverError.set(null);
          try {
            await firstValueFrom(this.auth.resetPassword({ token: this.token()!, password: f().value().password }));
            this.done.set(true);
          } catch (e) {
            this.serverError.set(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );
}
