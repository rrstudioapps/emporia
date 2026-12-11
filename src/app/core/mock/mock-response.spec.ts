import { firstValueFrom } from 'rxjs';
import { useInstantMocks } from '../../../testing/mock-latency';
import { ApiError, SIMULATED_ERROR, mockResponse } from './mock-response';
import { updateMockSettings } from './mock-settings';

describe('mockResponse', () => {
  useInstantMocks();
  afterEach(() => updateMockSettings({ failRequests: false, slowNetwork: false }));

  it('answers with the value', async () => {
    expect(await firstValueFrom(mockResponse(() => 42))).toBe(42);
  });

  it('fails with a simulated server error while "Simulate API errors" is on', async () => {
    updateMockSettings({ failRequests: true });
    const error = await firstValueFrom(mockResponse(() => 42)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(503);
    expect((error as ApiError).message).toBe(SIMULATED_ERROR);
  });

  it('keeps calls marked canFail: false working (sign-in)', async () => {
    updateMockSettings({ failRequests: true });
    expect(await firstValueFrom(mockResponse(() => 'session', { canFail: false }))).toBe('session');
  });
});
