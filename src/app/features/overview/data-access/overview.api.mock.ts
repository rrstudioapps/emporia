import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { lowStockThreshold } from '../../../core/mock/low-stock';
import { mockResponse } from '../../../core/mock/mock-response';
import { StoreState } from '../../../core/mock/store-state';
import { OverviewApi } from './overview.api';
import { buildOverview } from './overview.mock-data';
import { OverviewData, OverviewPeriod } from './overview.models';

/** Overview computed on the shared store state: refunds, cancellations and demo edits all count. */
@Injectable()
export class MockOverviewApi extends OverviewApi {
  private readonly store = inject(StoreState);

  getOverview(period: OverviewPeriod): Observable<OverviewData> {
    return mockResponse(() => buildOverview(this.store.current(), period, lowStockThreshold(), (id) => this.store.productForOrders(id)));
  }
}
