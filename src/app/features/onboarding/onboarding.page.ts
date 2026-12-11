import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormField, applyEach, email, form, required } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { errorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { ThemeService } from '../../core/theme/theme.service';
import { FieldError } from '../../shared/ui/field-error';
import { Icon, IconName } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';
import { OnboardingApi } from './data-access/onboarding.api';
import { DataSource, OnboardingData, OnboardingGoal, TeamSize } from './data-access/onboarding.models';

interface Choice<T> {
  value: T;
  label: string;
  description: string;
  icon: IconName;
}

const STEPS = ['Workspace', 'Goals', 'Data', 'Team'] as const;
const MAX_INVITES = 5;

/**
 * Four-step setup wizard shown after sign-up. It has its own full-screen frame
 * (no sidebar) and can be skipped at any time.
 */
@Component({
  selector: 'app-onboarding-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, FieldError, Icon],
  host: { class: 'flex min-h-dvh flex-col' },
  template: `
    <header class="flex h-16 items-center justify-between border-b border-line bg-surface px-4 sm:px-6">
      <span class="flex items-center gap-2.5">
        <span class="grid size-8 place-items-center rounded-lg bg-accent text-accent-ink">
          <app-icon name="logo" [size]="18" />
        </span>
        <span class="text-base font-semibold tracking-tight">Emporia</span>
      </span>
      <div class="flex items-center gap-1">
        <button
          type="button"
          class="btn-icon"
          (click)="theme.toggle()"
          [attr.aria-label]="theme.isDark() ? 'Switch to light mode' : 'Switch to dark mode'"
        >
          <app-icon [name]="theme.isDark() ? 'sun' : 'moon'" />
        </button>
        @if (!finished()) {
          <button type="button" class="btn-ghost" (click)="skip()">Skip for now</button>
        }
      </div>
    </header>

    <main class="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12">
      @if (finished()) {
        <div class="card p-8 text-center sm:p-12">
          <span class="mx-auto grid size-14 place-items-center rounded-full bg-good-soft text-good">
            <app-icon name="circle-check" [size]="28" />
          </span>
          <h1 class="mt-6 text-2xl font-semibold tracking-tight">{{ model().workspace }} is ready</h1>
          <p class="mx-auto mt-2 max-w-md text-sm text-muted">
            {{ summary() }}
          </p>
          <button type="button" class="btn-primary mt-8 h-10 px-6" (click)="router.navigateByUrl('/overview')">
            Go to dashboard
            <app-icon name="chevron-right" [size]="16" />
          </button>
        </div>
      } @else {
        <ol class="mb-8 grid grid-cols-4 gap-2" aria-label="Setup progress">
          @for (label of steps; track label; let i = $index) {
            <li [attr.aria-current]="i === step() ? 'step' : null">
              <span
                class="block h-1.5 rounded-full transition-colors"
                [class]="i <= step() ? 'bg-accent' : 'bg-surface-2'"
              ></span>
              <span class="mt-2 hidden text-xs font-medium sm:block" [class]="i <= step() ? 'text-ink' : 'text-muted'">
                {{ i + 1 }}. {{ label }}
              </span>
            </li>
          }
        </ol>

        <p class="text-sm font-medium text-accent">Step {{ step() + 1 }} of {{ steps.length }}</p>

        @switch (step()) {
          @case (0) {
            <h1 class="mt-1 text-2xl font-semibold tracking-tight">Set up your workspace</h1>
            <p class="mt-1.5 text-sm text-muted">This is how your team will find you in Emporia.</p>

            <div class="card mt-6 space-y-6 p-5 sm:p-6">
              <div>
                <label class="label" for="workspace">Workspace name</label>
                <input
                  id="workspace"
                  class="input"
                  [formField]="setupForm.workspace"
                  [attr.aria-invalid]="setupForm.workspace().touched() && setupForm.workspace().invalid()"
                />
                <app-field-error [field]="setupForm.workspace" />
              </div>

              <fieldset>
                <legend class="label">Team size</legend>
                <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  @for (size of teamSizes; track size) {
                    <button
                      type="button"
                      class="h-10 cursor-pointer rounded-lg border text-sm font-medium transition-colors"
                      [class]="model().teamSize === size ? 'border-accent bg-accent-soft text-accent' : 'border-line hover:bg-surface-2'"
                      [attr.aria-pressed]="model().teamSize === size"
                      (click)="patch({ teamSize: size })"
                    >
                      {{ size }}
                    </button>
                  }
                </div>
              </fieldset>
            </div>
          }

          @case (1) {
            <h1 class="mt-1 text-2xl font-semibold tracking-tight">What do you want to achieve?</h1>
            <p class="mt-1.5 text-sm text-muted">Pick as many as you like — we'll tailor your dashboard.</p>

            <div class="mt-6 grid gap-3 sm:grid-cols-2">
              @for (goal of goals; track goal.value) {
                @let selected = model().goals.includes(goal.value);
                <button
                  type="button"
                  class="card flex cursor-pointer items-start gap-3 p-4 text-left transition-colors"
                  [class]="selected ? '!border-accent ring-1 ring-accent' : 'hover:bg-surface-2/60'"
                  [attr.aria-pressed]="selected"
                  (click)="toggleGoal(goal.value)"
                >
                  <span class="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
                    <app-icon [name]="goal.icon" [size]="18" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-sm font-semibold">{{ goal.label }}</span>
                    <span class="mt-0.5 block text-xs text-muted">{{ goal.description }}</span>
                  </span>
                  <span
                    class="grid size-5 shrink-0 place-items-center rounded-full border transition-colors"
                    [class]="selected ? 'border-accent bg-accent text-accent-ink' : 'border-line'"
                  >
                    @if (selected) {
                      <app-icon name="check" [size]="12" [strokeWidth]="3" />
                    }
                  </span>
                </button>
              }
            </div>
          }

          @case (2) {
            <h1 class="mt-1 text-2xl font-semibold tracking-tight">Connect your store data</h1>
            <p class="mt-1.5 text-sm text-muted">You can add more sources later from Settings.</p>

            <div class="mt-6 space-y-3" role="radiogroup" aria-label="Data source">
              @for (source of sources; track source.value) {
                @let selected = model().dataSource === source.value;
                <button
                  type="button"
                  role="radio"
                  class="card flex w-full cursor-pointer items-center gap-4 p-4 text-left transition-colors"
                  [class]="selected ? '!border-accent ring-1 ring-accent' : 'hover:bg-surface-2/60'"
                  [attr.aria-checked]="selected"
                  (click)="patch({ dataSource: source.value })"
                >
                  <span class="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-2 text-ink-2">
                    <app-icon [name]="source.icon" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-sm font-semibold">{{ source.label }}</span>
                    <span class="mt-0.5 block text-xs text-muted">{{ source.description }}</span>
                  </span>
                  <span
                    class="grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors"
                    [class]="selected ? 'border-accent' : 'border-line'"
                  >
                    @if (selected) {
                      <span class="size-2.5 rounded-full bg-accent"></span>
                    }
                  </span>
                </button>
              }
            </div>
          }

          @case (3) {
            <h1 class="mt-1 text-2xl font-semibold tracking-tight">Invite your team</h1>
            <p class="mt-1.5 text-sm text-muted">Teammates get an email with a link to join {{ model().workspace }}.</p>

            <div class="card mt-6 space-y-3 p-5 sm:p-6">
              @for (invite of setupForm.invites; track $index; let i = $index) {
                <div>
                  <label class="sr-only" [attr.for]="'invite-' + i">Teammate email {{ i + 1 }}</label>
                  <div class="flex gap-2">
                    <input
                      [id]="'invite-' + i"
                      type="email"
                      class="input"
                      placeholder="teammate@company.com"
                      [formField]="invite"
                      [attr.aria-invalid]="invite().touched() && invite().invalid()"
                    />
                    @if (model().invites.length > 1) {
                      <button type="button" class="btn-icon shrink-0" (click)="removeInvite(i)" aria-label="Remove">
                        <app-icon name="x" [size]="16" />
                      </button>
                    }
                  </div>
                  <app-field-error [field]="invite" />
                </div>
              }
              @if (model().invites.length < maxInvites) {
                <button type="button" class="btn-ghost -ml-2 text-accent" (click)="addInvite()">
                  <app-icon name="plus" [size]="16" />
                  Add another
                </button>
              }
            </div>

            @if (serverError(); as err) {
              <div class="mt-4 flex items-start gap-2 rounded-lg bg-bad-soft px-3.5 py-3 text-sm text-bad" role="alert">
                <app-icon name="circle-alert" [size]="16" class="mt-0.5" />
                {{ err }}
              </div>
            }
          }
        }

        <div class="mt-8 flex items-center justify-between gap-3">
          <button type="button" class="btn-ghost" [class.invisible]="step() === 0" (click)="back()">
            <app-icon name="chevron-left" [size]="16" />
            Back
          </button>
          <button type="button" class="btn-primary h-10 px-5" [disabled]="saving()" (click)="next()">
            @if (saving()) {
              <span class="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"></span>
              Finishing…
            } @else if (isLastStep()) {
              {{ inviteCount() ? 'Send invites & finish' : 'Finish setup' }}
            } @else {
              Continue
              <app-icon name="chevron-right" [size]="16" />
            }
          </button>
        </div>
      }
    </main>
  `,
})
export class OnboardingPage {
  private readonly api = inject(OnboardingApi);
  private readonly toast = inject(ToastService);
  protected readonly router = inject(Router);
  protected readonly theme = inject(ThemeService);

  protected readonly steps = STEPS;
  protected readonly maxInvites = MAX_INVITES;
  protected readonly teamSizes: TeamSize[] = ['1-10', '11-50', '51-200', '200+'];

  protected readonly goals: Choice<OnboardingGoal>[] = [
    { value: 'sales', label: 'Grow sales', description: 'Revenue, orders and average order value over time.', icon: 'line-chart' },
    { value: 'inventory', label: 'Keep stock under control', description: 'Spot low-stock products before they sell out.', icon: 'trending-down' },
    { value: 'customers', label: 'Know your customers', description: 'Repeat buyers, top spenders and marketing opt-ins.', icon: 'users' },
    { value: 'reporting', label: 'Sales reporting', description: 'Export-ready reports in a couple of clicks.', icon: 'file-text' },
    { value: 'pricing', label: 'Optimize pricing', description: 'Margins, discounts and compare-at prices.', icon: 'tag' },
  ];

  protected readonly sources: Choice<DataSource>[] = [
    { value: 'store-api', label: 'Store platform', description: 'Sync products and orders automatically through an API key.', icon: 'plug' },
    { value: 'csv', label: 'CSV import', description: 'Upload an export of products, customers and orders.', icon: 'upload' },
    { value: 'sample', label: 'Explore with sample data', description: 'Look around first — connect your real data whenever you are ready.', icon: 'database' },
  ];

  protected readonly step = signal(0);
  protected readonly saving = signal(false);
  protected readonly finished = signal(false);
  protected readonly serverError = signal<string | null>(null);

  protected readonly model = signal<OnboardingData>({
    workspace: inject(AuthService).user()?.company ?? '',
    teamSize: '1-10',
    goals: ['sales'],
    dataSource: 'sample',
    invites: ['', ''],
  });

  protected readonly setupForm = form(this.model, (f) => {
    required(f.workspace, { message: 'Give your workspace a name' });
    applyEach(f.invites, (invite) => email(invite, { message: 'Enter a valid email address' }));
  });

  protected readonly isLastStep = computed(() => this.step() === STEPS.length - 1);
  protected readonly inviteCount = computed(() => this.model().invites.filter((e) => e.trim()).length);

  protected readonly summary = computed(() => {
    const invites = this.inviteCount();
    const data =
      this.model().dataSource === 'sample'
        ? 'Your dashboard is loaded with sample data'
        : 'We are importing your data — this usually takes a few minutes';
    return invites ? `${data}, and ${invites} ${invites === 1 ? 'invite is' : 'invites are'} on the way.` : `${data}.`;
  });

  protected patch(changes: Partial<OnboardingData>): void {
    this.model.update((m) => ({ ...m, ...changes }));
  }

  protected toggleGoal(goal: OnboardingGoal): void {
    this.model.update((m) => ({
      ...m,
      goals: m.goals.includes(goal) ? m.goals.filter((g) => g !== goal) : [...m.goals, goal],
    }));
  }

  protected addInvite(): void {
    this.model.update((m) => ({ ...m, invites: [...m.invites, ''] }));
  }

  protected removeInvite(index: number): void {
    this.model.update((m) => ({ ...m, invites: m.invites.filter((_, i) => i !== index) }));
  }

  protected back(): void {
    this.step.update((s) => Math.max(0, s - 1));
  }

  protected async next(): Promise<void> {
    if (this.step() === 0 && this.setupForm.workspace().invalid()) {
      this.setupForm.workspace().markAsTouched();
      return;
    }
    if (!this.isLastStep()) {
      this.step.update((s) => s + 1);
      return;
    }
    if (this.setupForm.invites().invalid()) {
      this.setupForm.invites().markAsTouched();
      return;
    }

    this.saving.set(true);
    this.serverError.set(null);
    try {
      const data = this.model();
      await firstValueFrom(this.api.complete({ ...data, invites: data.invites.map((e) => e.trim()).filter(Boolean) }));
      this.finished.set(true);
    } catch (e) {
      this.serverError.set(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }

  protected skip(): void {
    this.toast.show('You can finish setting up your workspace from Settings.', 'info');
    this.router.navigateByUrl('/overview');
  }
}
