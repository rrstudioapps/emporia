import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** 0–4 score: length, mixed case, digits, symbols. Exported for unit tests. */
export function passwordStrength(password: string): number {
  if (!password) return 0;
  let score = password.length >= 8 ? 1 : 0;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  return Math.max(score, 1);
}

/** Four-segment strength meter shown under "new password" fields. */
@Component({
  selector: 'app-password-strength',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mt-2 flex gap-1', 'aria-hidden': 'true' },
  template: `
    @for (i of [0, 1, 2, 3]; track i) {
      <span class="h-1 flex-1 rounded-full transition-colors" [class]="i < strength() ? color() : 'bg-surface-2'"></span>
    }
  `,
})
export class PasswordStrength {
  readonly password = input.required<string>();

  protected readonly strength = computed(() => passwordStrength(this.password()));
  protected readonly color = computed(() => ['bg-bad', 'bg-bad', 'bg-warn', 'bg-info', 'bg-good'][this.strength()]);
}
