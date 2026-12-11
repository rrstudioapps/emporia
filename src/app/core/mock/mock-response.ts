import { Observable, defer, delay, of, throwError, timer, mergeMap } from 'rxjs';
import { mockSettings } from './mock-settings';

/** Simulated network latency range, in ms. Set both to 0 to make mocks instant. */
export const MOCK_LATENCY = { min: 250, max: 650 };

const latency = () =>
  mockSettings().slowNetwork
    ? 1500 + Math.random() * 1500
    : MOCK_LATENCY.min + Math.random() * (MOCK_LATENCY.max - MOCK_LATENCY.min);

export const SIMULATED_ERROR = 'Simulated server error. Turn it off in Settings → Appearance → Mock API.';

/**
 * Wraps a value in an Observable that behaves like an HTTP call (async, single emission).
 * Fails with a simulated server error while the "Simulate API errors" switch is on, unless
 * `canFail` is false (sign-in calls, so the switch can always be turned off again).
 */
export function mockResponse<T>(factory: () => T, { canFail = true } = {}): Observable<T> {
  return defer(() =>
    canFail && mockSettings().failRequests ? mockError(SIMULATED_ERROR, 503) : of(factory()).pipe(delay(latency())),
  );
}

/** Simulates a failed HTTP call after the usual latency. */
export function mockError(message: string, status = 400): Observable<never> {
  return timer(latency()).pipe(mergeMap(() => throwError(() => new ApiError(message, status))));
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
