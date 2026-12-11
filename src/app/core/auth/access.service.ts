import { Location } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { API_MODE } from '../api/api.config';
import { storage } from '../storage/local-storage';
import { UserRole } from './auth.models';
import { AuthService } from './auth.service';
import { Permission, roleCan } from './permissions';

const PREVIEW_KEY = 'role.preview';

/**
 * Answers "may the current user do X?" for templates, guards and menus.
 *
 * With the mock API you can preview the app as another role (user menu → "Preview as"),
 * to see what each role sees. With a real backend the role always comes from the session.
 */
@Injectable({ providedIn: 'root' })
export class AccessService {
  private readonly auth = inject(AuthService);
  /** Role previews only make sense on fake data: disabled with the HTTP API. */
  readonly canPreview = inject(API_MODE) === 'mock';
  private readonly preview = signal<UserRole | null>(this.canPreview ? storage.get<UserRole | null>(PREVIEW_KEY, null) : null);

  /** The signed-in user's own role. */
  readonly actualRole = computed<UserRole | null>(() => this.auth.user()?.role ?? null);
  /** The role the UI is currently built for (the previewed one, if any). */
  readonly role = computed<UserRole | null>(() => this.previewRole() ?? this.actualRole());
  /** The previewed role, or null when it is the user's own. */
  readonly previewRole = computed(() => {
    const preview = this.preview();
    return preview && preview !== this.actualRole() ? preview : null;
  });

  constructor() {
    effect(() => {
      if (!this.auth.isAuthenticated()) this.setPreview(null);
    });
  }

  can(permission: Permission): boolean {
    return roleCan(this.role(), permission);
  }

  setPreview(role: UserRole | null): void {
    if (!this.canPreview) return;
    this.preview.set(role);
    if (role) storage.set(PREVIEW_KEY, role);
    else storage.remove(PREVIEW_KEY);
  }

  /**
   * Switches the previewed role and re-opens the current page, so route guards run again:
   * a page the new role may not open shows "no access", and vice versa.
   */
  previewAs(role: UserRole | null): Promise<boolean> {
    this.setPreview(role);
    return this.router.navigateByUrl(this.location.path(), { onSameUrlNavigation: 'reload' });
  }

  private readonly router = inject(Router);
  private readonly location = inject(Location);
}
