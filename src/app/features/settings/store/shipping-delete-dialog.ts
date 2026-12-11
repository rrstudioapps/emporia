import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Dialog } from '../../../shared/ui/dialog';
import { Icon } from '../../../shared/ui/icon';

/** Confirms the deletion of a zone or a rate (the change is then saved with the card's button). */
@Component({
  selector: 'app-shipping-delete-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Dialog, Icon],
  template: `
    <app-dialog [title]="title()" (closed)="closed.emit()">
      <p>{{ message() }}</p>
      <p class="mt-3 text-muted">It's removed from the list now and gone for good once you save the shipping settings.</p>
      <ng-container dialog-actions>
        <button type="button" class="btn-ghost" (click)="closed.emit()">Keep</button>
        <button type="button" class="btn-danger" (click)="confirmed.emit()">
          <app-icon name="trash" [size]="16" /> {{ action() }}
        </button>
      </ng-container>
    </app-dialog>
  `,
})
export class ShippingDeleteDialog {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly action = input.required<string>();
  readonly confirmed = output<void>();
  readonly closed = output<void>();
}
