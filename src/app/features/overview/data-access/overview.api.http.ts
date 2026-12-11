import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/api/api.config';
import { OverviewApi } from './overview.api';
import { OverviewData, OverviewPeriod } from './overview.models';

/** Si aspetta GET {baseUrl}/overview?period=30d → OverviewData. */
@Injectable()
export class HttpOverviewApi extends OverviewApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  getOverview(period: OverviewPeriod): Observable<OverviewData> {
    return this.http.get<OverviewData>(`${this.baseUrl}/overview`, { params: { period } });
  }
}
