import { Routes } from '@angular/router';
import { apiProvider } from '../../core/api/provide-api';
import { OverviewApi } from './data-access/overview.api';
import { HttpOverviewApi } from './data-access/overview.api.http';
import { MockOverviewApi } from './data-access/overview.api.mock';
import { OverviewPage } from './overview.page';

export default [
  {
    path: '',
    providers: [apiProvider(OverviewApi, { mock: MockOverviewApi, http: HttpOverviewApi })],
    component: OverviewPage,
  },
] satisfies Routes;
