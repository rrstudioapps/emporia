import { Injectable, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { storage } from '../core/storage/local-storage';

/** UI state of the application shell (sidebar collapsed on desktop, drawer open on mobile). */
@Injectable({ providedIn: 'root' })
export class LayoutService {
  readonly collapsed = signal<boolean>(storage.get('sidebar.collapsed', false));
  readonly mobileOpen = signal(false);

  constructor() {
    effect(() => storage.set('sidebar.collapsed', this.collapsed()));

    // Close the mobile drawer after every navigation.
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.mobileOpen.set(false));
  }

  toggleCollapsed(): void {
    this.collapsed.update((v) => !v);
  }

  openMobile(): void {
    this.mobileOpen.set(true);
  }

  closeMobile(): void {
    this.mobileOpen.set(false);
  }
}
