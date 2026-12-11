import { ChangeDetectionStrategy, Component, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormField, FormRoot, form, minLength, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { FieldError } from '../../../shared/ui/field-error';
import { Icon } from '../../../shared/ui/icon';
import { ToastService } from '../../../shared/ui/toast.service';
import { fmt } from '../../../shared/utils/format';
import { SettingsApi } from '../data-access/settings.api';
import { SecuritySettings } from '../data-access/settings.models';
import { SettingsCard } from '../settings-card';
import { LoadError } from '../../../shared/ui/load-error';

@Component({
  selector: 'app-security-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, FormRoot, FieldError, Icon, SettingsCard, LoadError],
  template: `
    <div class="space-y-6">
      @if (securityResource.error(); as err) {
        <app-load-error [message]="message(err)" (retry)="securityResource.reload()" />
      }
      <form [formRoot]="passwordForm">
        <app-settings-card
          title="Password"
          description="Use at least 8 characters. Demo current password: emporia-demo"
        >
          <div class="grid gap-5 sm:max-w-md">
            <div>
              <label class="label" for="current">Current password</label>
              <input
                id="current"
                type="password"
                class="input"
                autocomplete="current-password"
                [formField]="passwordForm.current"
                [attr.aria-invalid]="
                  passwordForm.current().touched() && passwordForm.current().invalid()
                "
              />
              <app-field-error [field]="passwordForm.current" />
            </div>
            <div>
              <label class="label" for="next">New password</label>
              <input
                id="next"
                type="password"
                class="input"
                autocomplete="new-password"
                [formField]="passwordForm.next"
                [attr.aria-invalid]="passwordForm.next().touched() && passwordForm.next().invalid()"
              />
              <app-field-error [field]="passwordForm.next" />
            </div>
            <div>
              <label class="label" for="confirm">Confirm new password</label>
              <input
                id="confirm"
                type="password"
                class="input"
                autocomplete="new-password"
                [formField]="passwordForm.confirm"
                [attr.aria-invalid]="
                  passwordForm.confirm().touched() && passwordForm.confirm().invalid()
                "
              />
              <app-field-error [field]="passwordForm.confirm" />
            </div>
          </div>
          <div card-footer class="flex justify-end border-t border-line px-5 py-4">
            <button type="submit" class="btn-primary" [disabled]="passwordForm().submitting()">
              {{ passwordForm().submitting() ? 'Updating…' : 'Update password' }}
            </button>
          </div>
        </app-settings-card>
      </form>

      <app-settings-card
        title="Two-factor authentication"
        description="Require a code from an authenticator app at sign-in."
      >
        <div class="flex items-center justify-between gap-6">
          <div class="flex items-center gap-3">
            <span
              class="grid size-10 place-items-center rounded-lg"
              [class]="
                security()?.twoFactorEnabled ? 'bg-good-soft text-good' : 'bg-surface-2 text-muted'
              "
            >
              <app-icon name="shield" />
            </span>
            <div>
              <p class="text-sm font-medium">
                {{ security()?.twoFactorEnabled ? 'Enabled' : 'Disabled' }}
              </p>
              <p class="text-xs text-muted">
                {{
                  security()?.twoFactorEnabled
                    ? 'Your account is protected with 2FA.'
                    : 'We strongly recommend enabling 2FA.'
                }}
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            class="switch"
            aria-label="Two-factor authentication"
            [checked]="security()?.twoFactorEnabled ?? false"
            [disabled]="!security() || busy()"
            (change)="setTwoFactor($any($event.target).checked)"
          />
        </div>
      </app-settings-card>

      <app-settings-card
        title="Active sessions"
        description="Devices currently signed in to your account."
      >
        <ul class="-my-3 divide-y divide-line">
          @for (s of security()?.sessions ?? []; track s.id) {
            <li class="flex items-center gap-4 py-3">
              <span
                class="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-2 text-ink-2"
              >
                <app-icon [name]="isMobile(s.device) ? 'smartphone' : 'monitor'" />
              </span>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium">
                  {{ s.device }}
                  @if (s.current) {
                    <span class="badge ml-1 bg-good-soft text-good">This device</span>
                  }
                </p>
                <p class="truncate text-xs text-muted">
                  {{ s.location }} · {{ s.current ? 'Active now' : relative(s.lastSeen) }}
                </p>
              </div>
              @if (!s.current) {
                <button
                  type="button"
                  class="btn-ghost h-8 text-bad hover:text-bad"
                  (click)="revoke(s.id)"
                  [disabled]="busy()"
                >
                  Revoke
                </button>
              }
            </li>
          }
        </ul>
      </app-settings-card>
    </div>
  `,
})
export class SecuritySettingsPage {
  /** Phones and tablets get their own icon in the session list. */
  protected readonly isMobile = (device: string) => /iphone|ipad|android|mobile/i.test(device);
  private readonly api = inject(SettingsApi);
  private readonly toast = inject(ToastService);
  protected readonly relative = fmt.relative;

  protected readonly message = errorMessage;
  protected readonly securityResource = rxResource({ stream: () => this.api.getSecurity() });
  protected readonly security = linkedSignal<SecuritySettings | undefined>(() =>
    this.securityResource.hasValue() ? this.securityResource.value() : undefined,
  );
  protected readonly busy = signal(false);

  private readonly passwordModel = signal({ current: '', next: '', confirm: '' });
  protected readonly passwordForm = form(
    this.passwordModel,
    (p) => {
      required(p.current, { message: 'Enter your current password' });
      required(p.next, { message: 'Enter a new password' });
      minLength(p.next, 8, { message: 'Use at least 8 characters' });
      validate(p.confirm, ({ value, valueOf }) =>
        value() === valueOf(p.next)
          ? undefined
          : { kind: 'mismatch', message: 'Passwords do not match' },
      );
    },
    {
      submission: {
        action: async (f) => {
          const { current, next } = f().value();
          try {
            await firstValueFrom(this.api.changePassword({ current, next }));
            f().reset({ current: '', next: '', confirm: '' });
            this.toast.success('Password updated.');
            return undefined;
          } catch (e) {
            // Surface the server error on the "current password" field.
            return [{ fieldTree: f.current, kind: 'server', message: errorMessage(e) }];
          }
        },
      },
    },
  );

  protected setTwoFactor(enabled: boolean): Promise<void> {
    return this.run(
      () => this.api.setTwoFactor(enabled),
      enabled ? 'Two-factor authentication enabled.' : 'Two-factor authentication disabled.',
    );
  }

  protected revoke(id: string): Promise<void> {
    return this.run(() => this.api.revokeSession(id), 'Session revoked.');
  }

  private async run(
    call: () => ReturnType<SettingsApi['getSecurity']>,
    success: string,
  ): Promise<void> {
    this.busy.set(true);
    try {
      this.security.set(await firstValueFrom(call()));
      this.toast.success(success);
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
