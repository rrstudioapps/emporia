import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AccessService } from '../../core/auth/access.service';
import { roleLabel } from '../../core/auth/permissions';
import { Icon } from '../../shared/ui/icon';

/** Reminds that the app is shown as another role (mock API only, see AccessService). */
@Component({
  selector: 'app-role-preview-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (preview(); as preview) {
      <div
        class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-accent/30 bg-accent-soft px-4 py-2 text-sm text-accent sm:px-6"
        role="status"
      >
        <app-icon name="eye" [size]="16" />
        <span class="min-w-0 flex-1">
          Previewing as <b>{{ preview }}</b>: menus, pages and actions are limited to what this role can do.
        </span>
        <button
          type="button"
          class="rounded-md border border-accent/40 px-2.5 py-1 font-medium hover:bg-accent/10"
          (click)="access.previewAs(null)"
        >
          Back to {{ actual() }}
        </button>
      </div>
    }
  `,
})
export class RolePreviewBanner {
  protected readonly access = inject(AccessService);
  protected readonly preview = computed(() => {
    const role = this.access.previewRole();
    return role ? roleLabel(role) : null;
  });
  protected readonly actual = computed(() => {
    const role = this.access.actualRole();
    return role ? roleLabel(role) : 'your role';
  });
}
