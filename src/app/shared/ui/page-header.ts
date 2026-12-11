import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Page title row. Project action buttons as content. */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between' },
  template: `
    <div>
      <h1 class="text-2xl font-semibold tracking-tight">{{ title() }}</h1>
      @if (description()) {
        <p class="mt-1 text-sm text-muted">{{ description() }}</p>
      }
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <ng-content />
    </div>
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly description = input<string>();
}
