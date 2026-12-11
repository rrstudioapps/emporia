import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Section card used by every settings tab: title, description, body and optional footer. */
@Component({
  selector: 'app-settings-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'card block' },
  template: `
    <div class="border-b border-line px-5 py-4">
      <h2 class="text-sm font-semibold">{{ title() }}</h2>
      @if (description()) {
        <p class="mt-0.5 text-xs text-muted">{{ description() }}</p>
      }
    </div>
    <div class="p-5"><ng-content /></div>
    <ng-content select="[card-footer]" />
  `,
})
export class SettingsCard {
  readonly title = input.required<string>();
  readonly description = input<string>();
}
