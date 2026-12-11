import { Observable } from 'rxjs';
import { OverviewData, OverviewPeriod } from './overview.models';

/** Overview data contract. Wired in overview.routes.ts. */
export abstract class OverviewApi {
  abstract getOverview(period: OverviewPeriod): Observable<OverviewData>;
}
