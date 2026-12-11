import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, email, form, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API_MODE } from '../../../core/api/api.config';
import { errorMessage } from '../../../core/api/api-error';
import { latestMockResetToken } from '../../../core/auth/auth.api.mock';
import { AuthService } from '../../../core/auth/auth.service';
import { FieldError } from '../../../shared/ui/field-error';
import { Icon } from '../../../shared/ui/icon';

@Component({
  selector: 'app-forgot-password-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, FormRoot, RouterLink, FieldError, Icon],
  template: `
    @if (sentTo(); as address) {
      <span class="grid size-12 place-items-center rounded-full bg-accent-soft text-accent">
        <app-icon name="mail" [size]="22" />
      </span>
      <h1 class="mt-5 text-2xl font-semibold tracking-tight">Check your inbox</h1>
      <p class="mt-1.5 text-sm text-muted">
        If an account exists for <span class="font-medium text-ink">{{ address }}</span>, you'll receive a link to
        reset your password. It expires in 60 minutes.
      </p>

      @if (demoToken(); as token) {
        <div class="mt-6 rounded-lg border border-info/30 bg-info-soft px-3.5 py-3 text-sm text-ink-2">
          <span class="font-medium text-info">Demo mode</span> — no email is sent.
          <a
            routerLink="/reset-password"
            [queryParams]="{ token }"
            class="ml-1 font-medium text-accent underline-offset-2 hover:underline"
          >
            Open the reset link
          </a>
        </div>
      }

      <div class="mt-6 flex flex-col gap-3">
        <button type="button" class="btn-secondary h-10 w-full" (click)="sentTo.set(null)">
          Use a different email
        </button>
        <a routerLink="/login" class="btn-ghost h-10 w-full">
          <app-icon name="chevron-left" [size]="16" />
          Back to sign in
        </a>
      </div>
    } @else {
      <h1 class="text-2xl font-semibold tracking-tight">Forgot your password?</h1>
      <p class="mt-1.5 text-sm text-muted">Enter the email you signed up with and we'll send you a reset link.</p>

      <form [formRoot]="forgotForm" class="mt-6 space-y-4">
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
            [formField]="forgotForm.email"
            [attr.aria-invalid]="forgotForm.email().touched() && forgotForm.email().invalid()"
          />
          <app-field-error [field]="forgotForm.email" />
        </div>

        <button type="submit" class="btn-primary h-10 w-full" [disabled]="forgotForm().submitting()">
          @if (forgotForm().submitting()) {
            <span class="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"></span>
            Sending…
          } @else {
            Send reset link
          }
        </button>
      </form>

      <p class="mt-6 text-center text-sm text-muted">
        Remembered it?
        <a routerLink="/login" class="font-medium text-accent hover:underline">Back to sign in</a>
      </p>
    }
  `,
})
export class ForgotPasswordPage {
  private readonly auth = inject(AuthService);
  private readonly mockMode = inject(API_MODE) === 'mock';

  protected readonly serverError = signal<string | null>(null);
  protected readonly sentTo = signal<string | null>(null);
  protected readonly demoToken = signal<string | null>(null);

  private readonly model = signal({ email: '' });

  protected readonly forgotForm = form(
    this.model,
    (f) => {
      required(f.email, { message: 'Email is required' });
      email(f.email, { message: 'Enter a valid email address' });
    },
    {
      submission: {
        action: async (f) => {
          this.serverError.set(null);
          const { email } = f().value();
          try {
            await firstValueFrom(this.auth.requestPasswordReset({ email }));
            this.demoToken.set(this.mockMode ? latestMockResetToken(email) : null);
            this.sentTo.set(email);
          } catch (e) {
            this.serverError.set(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );
}
