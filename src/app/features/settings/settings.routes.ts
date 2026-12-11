import { Routes } from '@angular/router';
import { apiProvider } from '../../core/api/provide-api';
import { SettingsApi } from './data-access/settings.api';
import { HttpSettingsApi } from './data-access/settings.api.http';
import { MockSettingsApi } from './data-access/settings.api.mock';
import { SettingsLayout } from './settings-layout';
import { TeamApi } from '../team/data-access/team.api';
import { HttpTeamApi } from '../team/data-access/team.api.http';
import { MockTeamApi } from '../team/data-access/team.api.mock';
import { StoreSettingsApi } from '../store/data-access/store-settings.api';
import { HttpStoreSettingsApi } from '../store/data-access/store-settings.api.http';
import { MockStoreSettingsApi } from '../store/data-access/store-settings.api.mock';
import { DevelopersApi } from '../developers/data-access/developers.api';
import { HttpDevelopersApi } from '../developers/data-access/developers.api.http';
import { MockDevelopersApi } from '../developers/data-access/developers.api.mock';

/** Each settings tab is its own lazy child route (deep-linkable: /settings/security). */
export default [
  {
    path: '',
    component: SettingsLayout,
    providers: [apiProvider(SettingsApi, { mock: MockSettingsApi, http: HttpSettingsApi })],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'profile' },
      {
        path: 'profile',
        title: 'Profile · Settings · Emporia',
        loadComponent: () => import('./profile/profile-settings').then((m) => m.ProfileSettings),
      },
      {
        path: 'notifications',
        title: 'Notifications · Settings · Emporia',
        loadComponent: () =>
          import('./notifications/notification-settings').then((m) => m.NotificationSettings),
      },
      {
        path: 'appearance',
        title: 'Appearance · Settings · Emporia',
        loadComponent: () =>
          import('./appearance/appearance-settings').then((m) => m.AppearanceSettings),
      },
      {
        path: 'security',
        title: 'Security · Settings · Emporia',
        loadComponent: () =>
          import('./security/security-settings').then((m) => m.SecuritySettingsPage),
      },
      {
        // Visible to all roles: only whoever has `store.manage` (the owner) can change anything.
        path: 'store',
        title: 'Store · Settings · Emporia',
        providers: [apiProvider(StoreSettingsApi, { mock: MockStoreSettingsApi, http: HttpStoreSettingsApi })],
        loadComponent: () => import('./store/store-settings').then((m) => m.StoreSettings),
      },
      {
        path: 'team',
        title: 'Team · Settings · Emporia',
        providers: [apiProvider(TeamApi, { mock: MockTeamApi, http: HttpTeamApi })],
        loadComponent: () => import('./team/team-settings').then((m) => m.TeamSettings),
      },
      {
        path: 'developers',
        title: 'API & webhooks · Settings · Emporia',
        providers: [apiProvider(DevelopersApi, { mock: MockDevelopersApi, http: HttpDevelopersApi })],
        loadComponent: () =>
          import('./developers/developers-settings').then((m) => m.DevelopersSettings),
      },
    ],
  },
] satisfies Routes;
