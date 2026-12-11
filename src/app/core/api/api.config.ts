import { InjectionToken } from '@angular/core';

export type ApiMode = 'mock' | 'http';

/** Base URL used by the HTTP implementations of the feature APIs. */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  factory: () => '/api',
});

/** Which implementation every `XxxApi` resolves to. */
export const API_MODE = new InjectionToken<ApiMode>('API_MODE', {
  factory: () => 'mock',
});
