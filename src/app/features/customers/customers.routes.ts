import { Routes } from '@angular/router';
import { apiProvider } from '../../core/api/provide-api';
import { CustomerDetailPage } from './customer-detail.page';
import { CustomersPage } from './customers.page';
import { CustomersApi } from './data-access/customers.api';
import { HttpCustomersApi } from './data-access/customers.api.http';
import { MockCustomersApi } from './data-access/customers.api.mock';

export default [
  {
    path: '',
    providers: [apiProvider(CustomersApi, { mock: MockCustomersApi, http: HttpCustomersApi })],
    children: [
      { path: '', component: CustomersPage },
      { path: ':id', title: 'Customer · Emporia', component: CustomerDetailPage },
    ],
  },
] satisfies Routes;
