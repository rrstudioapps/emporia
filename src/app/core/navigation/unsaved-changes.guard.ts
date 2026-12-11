import { CanDeactivateFn } from '@angular/router';

/** A page with changes that would be lost on leaving: says whether it can be left (possibly by asking the user). */
export interface HasUnsavedChanges {
  canLeave(): boolean | Promise<boolean>;
}

/** Asks the page whether it can be left, so unsaved changes are not lost by accident. */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (page) => page.canLeave();
