import { MOCK_LATENCY } from '../app/core/mock/mock-response';

/** Makes mock APIs answer on the next tick so specs don't wait for fake network latency. */
export function useInstantMocks(): void {
  let saved = { ...MOCK_LATENCY };
  beforeEach(() => {
    saved = { ...MOCK_LATENCY };
    MOCK_LATENCY.min = 0;
    MOCK_LATENCY.max = 0;
  });
  afterEach(() => Object.assign(MOCK_LATENCY, saved));
}
