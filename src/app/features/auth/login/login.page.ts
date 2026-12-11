import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormField, FormRoot, email, form, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { DEMO_CREDENTIALS } from '../../../core/auth/auth.api.mock';
import { AuthService } from '../../../core/auth/auth.service';
import { FieldError } from '../../../shared/ui/field-error';
import { Icon } from '../../../shared/ui/icon';

@Component({
  selector: 'app-login-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, FormRoot, RouterLink, FieldError, Icon],
  template: `
    <h1 class="text-2xl font-semibold tracking-tight">Welcome back</h1>
    <p class="mt-1.5 text-sm text-muted">Sign in to your Emporia workspace.</p>

    <div class="mt-6 rounded-lg border border-info/30 bg-info-soft px-3.5 py-3 text-sm text-ink-2">
      <span class="font-medium text-info">Demo account</span> —
      {{ demo.email }} / {{ demo.password }}
      <button type="button" class="ml-1 font-medium text-accent underline-offset-2 hover:underline" (click)="fillDemo()">
        Fill in
      </button>
    </div>

    <form [formRoot]="loginForm" class="mt-6 space-y-4">
      @if (serverError(); as err) {
        <div class="flex items-start gap-2 rounded-lg bg-bad-soft px-3.5 py-3 text-sm text-bad" role="alert">
          <app-icon name="circle-alert" [size]="16" class="mt-0.5" />
          {{ err }}
        </div>
      }

      <div>
        <label class="label" for="email">Email</label>
        <input
          id="email"
          type="email"
          class="input"
          autocomplete="email"
          placeholder="you@company.com"
          [formField]="loginForm.email"
          [attr.aria-invalid]="loginForm.email().touched() && loginForm.email().invalid()"
        />
        <app-field-error [field]="loginForm.email" />
      </div>

      <div>
        <div class="flex items-center justify-between">
          <label class="label" for="password">Password</label>
          <a routerLink="/forgot-password" class="mb-1.5 text-xs font-medium text-accent hover:underline">Forgot password?</a>
        </div>
        <div class="relative">
          <input
            id="password"
            class="input pr-10"
            autocomplete="current-password"
            [type]="showPassword() ? 'text' : 'password'"
            [formField]="loginForm.password"
            [attr.aria-invalid]="loginForm.password().touched() && loginForm.password().invalid()"
          />
          <button
            type="button"
            class="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted hover:text-ink"
            (click)="showPassword.update((v) => !v)"
            [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
          >
            <app-icon [name]="showPassword() ? 'eye-off' : 'eye'" [size]="16" />
          </button>
        </div>
        <app-field-error [field]="loginForm.password" />
      </div>

      <label class="flex items-center gap-2 text-sm text-ink-2">
        <input type="checkbox" class="checkbox" [formField]="loginForm.remember" />
        Keep me signed in for 30 days
      </label>

      <button type="submit" class="btn-primary h-10 w-full" [disabled]="loginForm().submitting()">
        @if (loginForm().submitting()) {
          <span class="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"></span>
          Signing in…
        } @else {
          Sign in
        }
      </button>
    </form>

    <p class="mt-6 text-center text-sm text-muted">
      Don't have an account?
      <a routerLink="/register" class="font-medium text-accent hover:underline">Create one</a>
    </p>
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** Bound from the query string by withComponentInputBinding(). */
  readonly returnUrl = input<string>();

  protected readonly demo = DEMO_CREDENTIALS;
  protected readonly showPassword = signal(false);
  protected readonly serverError = signal<string | null>(null);

  private readonly model = signal({ email: '', password: '', remember: true });

  protected readonly loginForm = form(
    this.model,
    (f) => {
      required(f.email, { message: 'Email is required' });
      email(f.email, { message: 'Enter a valid email address' });
      required(f.password, { message: 'Password is required' });
    },
    {
      submission: {
        action: async (f) => {
          this.serverError.set(null);
          try {
            await firstValueFrom(this.auth.login(f().value()));
            await this.router.navigateByUrl(this.returnUrl() || '/');
          } catch (e) {
            this.serverError.set(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );

  protected fillDemo(): void {
    this.model.update((m) => ({ ...m, ...DEMO_CREDENTIALS }));
  }
}
