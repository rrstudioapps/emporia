import { ChangeDetectionStrategy, Component, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormField, FormRoot, email, form, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { Avatar } from '../../../shared/ui/avatar';
import { FieldError } from '../../../shared/ui/field-error';
import { ToastService } from '../../../shared/ui/toast.service';
import { AVATAR_TYPES, avatarFileError, squareThumbnail } from '../../../shared/utils/image';
import { SettingsApi } from '../data-access/settings.api';
import { Profile } from '../data-access/settings.models';
import { SettingsCard } from '../settings-card';
import { LoadError } from '../../../shared/ui/load-error';

const EMPTY: Profile = {
  name: '',
  email: '',
  company: '',
  jobTitle: '',
  timezone: 'UTC',
  language: 'en',
};

@Component({
  selector: 'app-profile-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, FormRoot, FieldError, Avatar, SettingsCard, LoadError],
  template: `
    @if (profile.error(); as err) {
      <app-load-error [message]="message(err)" (retry)="profile.reload()" />
    } @else {
      <form [formRoot]="profileForm">
        <app-settings-card
          title="Profile"
          description="This information is visible to your teammates."
        >
          @if (profile.isLoading() && !profile.hasValue()) {
            <div class="space-y-4">
              @for (i of [1, 2, 3]; track i) {
                <div class="h-10 animate-pulse rounded-lg bg-surface-2"></div>
              }
            </div>
          } @else {
            <div class="mb-6 flex items-center gap-4">
              <app-avatar [name]="model().name || '?'" [src]="auth.user()?.avatarUrl" [size]="64" />
              <div>
                <div class="flex gap-2">
                  <label
                    class="btn-secondary h-8 cursor-pointer text-xs has-focus-visible:ring-2 has-focus-visible:ring-accent"
                  >
                    {{
                      uploading()
                        ? 'Uploading…'
                        : auth.user()?.avatarUrl
                          ? 'Change photo'
                          : 'Upload photo'
                    }}
                    <input
                      type="file"
                      class="sr-only"
                      [accept]="avatarTypes"
                      [disabled]="uploading()"
                      (change)="upload($event)"
                    />
                  </label>
                  @if (auth.user()?.avatarUrl && !uploading()) {
                    <button type="button" class="btn-ghost h-8 text-xs" (click)="removePhoto()">
                      Remove
                    </button>
                  }
                </div>
                <p class="mt-1.5 text-xs text-muted">
                  PNG, JPG or WebP, up to 5 MB. Cropped to a square.
                </p>
              </div>
            </div>

            <div class="grid gap-5 sm:grid-cols-2">
              <div>
                <label class="label" for="name">Full name</label>
                <input
                  id="name"
                  class="input"
                  [formField]="profileForm.name"
                  [attr.aria-invalid]="profileForm.name().touched() && profileForm.name().invalid()"
                />
                <app-field-error [field]="profileForm.name" />
              </div>
              <div>
                <label class="label" for="email">Email</label>
                <input
                  id="email"
                  type="email"
                  class="input"
                  [formField]="profileForm.email"
                  [attr.aria-invalid]="
                    profileForm.email().touched() && profileForm.email().invalid()
                  "
                />
                <app-field-error [field]="profileForm.email" />
              </div>
              <div>
                <label class="label" for="company">Company</label>
                <input id="company" class="input" [formField]="profileForm.company" />
              </div>
              <div>
                <label class="label" for="jobTitle">Job title</label>
                <input id="jobTitle" class="input" [formField]="profileForm.jobTitle" />
              </div>
              <div>
                <label class="label" for="timezone">Timezone</label>
                <select id="timezone" class="input" [formField]="profileForm.timezone">
                  @for (tz of timezones; track tz) {
                    <option [value]="tz">{{ tz }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="label" for="language">Language</label>
                <select id="language" class="input" [formField]="profileForm.language">
                  <option value="en">English</option>
                  <option value="it">Italiano</option>
                  <option value="de">Deutsch</option>
                  <option value="fr">Français</option>
                  <option value="es">Español</option>
                </select>
              </div>
            </div>

            @if (serverError(); as err) {
              <p class="mt-4 rounded-lg bg-bad-soft px-3.5 py-3 text-sm text-bad" role="alert">
                {{ err }}
              </p>
            }
          }

          <div
            card-footer
            class="flex items-center justify-end gap-2 border-t border-line px-5 py-4"
          >
            <button
              type="button"
              class="btn-ghost"
              [disabled]="!profileForm().dirty()"
              (click)="discard()"
            >
              Discard
            </button>
            <button
              type="submit"
              class="btn-primary"
              [disabled]="!profileForm().dirty() || profileForm().submitting()"
            >
              {{ profileForm().submitting() ? 'Saving…' : 'Save changes' }}
            </button>
          </div>
        </app-settings-card>
      </form>
    }
  `,
})
export class ProfileSettings {
  private readonly api = inject(SettingsApi);
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  protected readonly avatarTypes = AVATAR_TYPES.join(',');
  protected readonly uploading = signal(false);

  protected readonly timezones = [
    'UTC',
    'Europe/London',
    'Europe/Rome',
    'Europe/Berlin',
    'America/New_York',
    'America/Chicago',
    'America/Los_Angeles',
    'Asia/Tokyo',
    'Asia/Singapore',
    'Australia/Sydney',
  ];

  protected readonly message = errorMessage;
  protected readonly profile = rxResource({ stream: () => this.api.getProfile() });
  /** Form model: reset from the server value whenever it (re)loads. */
  protected readonly model = linkedSignal<Profile>(() =>
    this.profile.hasValue() ? this.profile.value() : EMPTY,
  );
  protected readonly serverError = signal<string | null>(null);

  protected readonly profileForm = form(
    this.model,
    (p) => {
      required(p.name, { message: 'Name is required' });
      required(p.email, { message: 'Email is required' });
      email(p.email, { message: 'Enter a valid email address' });
    },
    {
      submission: {
        action: async (f) => {
          this.serverError.set(null);
          try {
            const saved = await firstValueFrom(this.api.updateProfile(f().value()));
            this.auth.patchUser({ name: saved.name, email: saved.email, company: saved.company });
            f().reset(saved);
            this.toast.success('Profile updated.');
          } catch (e) {
            this.serverError.set(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );

  protected async upload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // allow picking the same file again
    if (!file) return;
    const invalid = avatarFileError(file);
    if (invalid) {
      this.toast.error(invalid);
      return;
    }
    this.uploading.set(true);
    try {
      const { avatarUrl } = await firstValueFrom(
        this.api.uploadAvatar(await squareThumbnail(file)),
      );
      this.auth.patchUser({ avatarUrl });
      this.toast.success('Profile photo updated.');
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.uploading.set(false);
    }
  }

  protected async removePhoto(): Promise<void> {
    try {
      await firstValueFrom(this.api.removeAvatar());
      this.auth.patchUser({ avatarUrl: undefined });
      this.toast.success('Profile photo removed.');
    } catch (e) {
      this.toast.error(errorMessage(e));
    }
  }

  protected discard(): void {
    this.serverError.set(null);
    this.profileForm().reset(this.profile.value() ?? EMPTY);
  }
}
