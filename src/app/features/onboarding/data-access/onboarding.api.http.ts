import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/api/api.config';
import { OnboardingApi } from './onboarding.api';
import { OnboardingData } from './onboarding.models';

/** Expects POST {baseUrl}/onboarding with OnboardingData → 204. */
@Injectable()
export class HttpOnboardingApi extends OnboardingApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  complete(data: OnboardingData): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/onboarding`, data);
  }
}
