import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { mockResponse } from '../../../core/mock/mock-response';
import { storage } from '../../../core/storage/local-storage';
import { OnboardingApi } from './onboarding.api';
import { OnboardingData } from './onboarding.models';

/** Keeps the last submitted setup in localStorage so it can be inspected in devtools. */
@Injectable()
export class MockOnboardingApi extends OnboardingApi {
  complete(data: OnboardingData): Observable<void> {
    return mockResponse(() => storage.set('mock.onboarding', data));
  }
}
