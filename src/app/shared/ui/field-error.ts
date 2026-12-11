import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FieldTree } from '@angular/forms/signals';

/** Shows the first validation message of a signal-forms field once it has been touched. */
@Component({
  selector: 'app-field-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message(); as msg) {
      <p class="field-error" role="alert">{{ msg }}</p>
    }
  `,
})
export class FieldError {
  readonly field = input.required<FieldTree<unknown>>();

  protected readonly message = computed(() => {
    const state = this.field()();
    if (!state.touched() || state.valid()) return null;
    return state.errors()[0]?.message ?? 'Invalid value';
  });
}
