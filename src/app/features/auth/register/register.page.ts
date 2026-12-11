import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  FormField,
  FormRoot,
  email,
  form,
  minLength,
  required,
  validate,
} from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { FieldError } from '../../../shared/ui/field-error';
import { Icon } from '../../../shared/ui/icon';
import { PasswordStrength } from '../../../shared/ui/password-strength';

@Component({
  selector: 'app-register-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, FormRoot, RouterLink, FieldError, Icon, PasswordStrength],
  template: `
    <h1 class="text-2xl font-semibold tracking-tight">Create your account</h1>
    <p class="mt-1.5 text-sm text-muted">Start a 14-day free trial. No credit card required.</p>

    <form [formRoot]="registerForm" class="mt-6 space-y-4">
      @if (serverError(); as err) {
        <div class="flex items-start gap-2 rounded-lg bg-bad-soft px-3.5 py-3 text-sm text-bad" role="alert">
          <app-icon name="circle-alert" [size]="16" class="mt-0.5" />
          {{ err }}
        </div>
      }

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label" for="name">Full name</label>
          <input id="name" class="input" autocomplete="name" [formField]="registerForm.name"
            [attr.aria-invalid]="registerForm.name().touched() && registerForm.name().invalid()" />
          <app-field-error [field]="registerForm.name" />
        </div>
        <div>
          <label class="label" for="company">Company</label>
          <input id="company" class="input" autocomplete="organization" [formField]="registerForm.company"
            [attr.aria-invalid]="registerForm.company().touched() && registerForm.company().invalid()" />
          <app-field-error [field]="registerForm.company" />
        </div>
      </div>

      <div>
        <label class="label" for="email">Work email</label>
        <input id="email" type="email" class="input" autocomplete="email" placeholder="you@company.com"
          [formField]="registerForm.email"
          [attr.aria-invalid]="registerForm.email().touched() && registerForm.email().invalid()" />
        <app-field-error [field]="registerForm.email" />
      </div>

      <div>
        <label class="label" for="password">Password</label>
        <input id="password" type="password" class="input" autocomplete="new-password"
          [formField]="registerForm.password"
          [attr.aria-invalid]="registerForm.password().touched() && registerForm.password().invalid()" />
        <app-password-strength [password]="model().password" />
        <p class="mt-1.5 text-xs text-muted">
          At least 8 characters. Mix letters, numbers and symbols for a stronger password.
        </p>
        <app-field-error [field]="registerForm.password" />
      </div>

      <div>
        <label class="label" for="confirm">Confirm password</label>
        <input id="confirm" type="password" class="input" autocomplete="new-password"
          [formField]="registerForm.confirm"
          [attr.aria-invalid]="registerForm.confirm().touched() && registerForm.confirm().invalid()" />
        <app-field-error [field]="registerForm.confirm" />
      </div>

      <label class="flex items-start gap-2 text-sm text-ink-2">
        <input type="checkbox" class="checkbox mt-0.5" [formField]="registerForm.terms" />
        <span>I agree to the <a href="#" class="font-medium text-accent hover:underline">Terms</a> and
          <a href="#" class="font-medium text-accent hover:underline">Privacy Policy</a>.</span>
      </label>
      <app-field-error [field]="registerForm.terms" />

      <button type="submit" class="btn-primary h-10 w-full" [disabled]="registerForm().submitting()">
        @if (registerForm().submitting()) {
          <span class="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"></span>
          Creating account…
        } @else {
          Create account
        }
      </button>
    </form>

    <p class="mt-6 text-center text-sm text-muted">
      Already have an account?
      <a routerLink="/login" class="font-medium text-accent hover:underline">Sign in</a>
    </p>
  `,
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly serverError = signal<string | null>(null);

  protected readonly model = signal({
    name: '',
    company: '',
    email: '',
    password: '',
    confirm: '',
    terms: false,
  });

  protected readonly registerForm = form(
    this.model,
    (f) => {
      required(f.name, { message: 'Tell us your name' });
      required(f.company, { message: 'Company is required' });
      required(f.email, { message: 'Email is required' });
      email(f.email, { message: 'Enter a valid email address' });
      required(f.password, { message: 'Choose a password' });
      minLength(f.password, 8, { message: 'Use at least 8 characters' });
      validate(f.confirm, ({ value, valueOf }) =>
        value() === valueOf(f.password) ? undefined : { kind: 'mismatch', message: 'Passwords do not match' },
      );
      validate(f.terms, ({ value }) =>
        value() ? undefined : { kind: 'terms', message: 'You must accept the terms to continue' },
      );
    },
    {
      submission: {
        action: async (f) => {
          this.serverError.set(null);
          const { name, company, email, password } = f().value();
          try {
            await firstValueFrom(this.auth.register({ name, company, email, password }));
            await this.router.navigateByUrl('/onboarding');
          } catch (e) {
            this.serverError.set(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );
}
