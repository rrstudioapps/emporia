import {
  EnvironmentProviders,
  Provider,
  Type,
  inject,
  makeEnvironmentProviders,
} from '@angular/core';
import { AuthApi } from '../auth/auth.api';
import { HttpAuthApi } from '../auth/auth.api.http';
import { MockAuthApi } from '../auth/auth.api.mock';
import { NotificationsApi } from '../notifications/notifications.api';
import { HttpNotificationsApi } from '../notifications/notifications.api.http';
import { MockNotificationsApi } from '../notifications/notifications.api.mock';
import { API_BASE_URL, API_MODE, ApiMode } from './api.config';

export interface ApiOptions {
  mode: ApiMode;
  baseUrl?: string;
}

/**
 * Single switch between fake data and a real backend (used in app.config.ts).
 *
 * Every feature depends on an abstract `XxxApi` class and binds it with
 * `apiProvider()` in its own lazy routes file, so mock data never lands in the
 * initial bundle. To go live: `provideApi({ mode: 'http', baseUrl: 'https://api.example.com' })`.
 */
export function provideApi({ mode, baseUrl = '/api' }: ApiOptions): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: API_MODE, useValue: mode },
    { provide: API_BASE_URL, useValue: baseUrl },
    apiProvider(AuthApi, { mock: MockAuthApi, http: HttpAuthApi }),
    apiProvider(NotificationsApi, { mock: MockNotificationsApi, http: HttpNotificationsApi }),
  ]);
}

/** Binds an abstract API class to its mock or HTTP implementation depending on API_MODE. */
export function apiProvider<T>(
  token: abstract new (...args: never[]) => T,
  impl: { mock: Type<T>; http: Type<T> },
): Provider[] {
  return [
    impl.mock,
    impl.http,
    { provide: token, useFactory: () => inject(inject(API_MODE) === 'mock' ? impl.mock : impl.http) },
  ];
}
