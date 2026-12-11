import { Routes } from '@angular/router';
import { apiProvider } from '../../core/api/provide-api';
import { OnboardingApi } from './data-access/onboarding.api';
import { HttpOnboardingApi } from './data-access/onboarding.api.http';
import { MockOnboardingApi } from './data-access/onboarding.api.mock';
import { OnboardingPage } from './onboarding.page';

export default [
  {
    path: '',
    providers: [apiProvider(OnboardingApi, { mock: MockOnboardingApi, http: HttpOnboardingApi })],
    component: OnboardingPage,
  },
] satisfies Routes;
