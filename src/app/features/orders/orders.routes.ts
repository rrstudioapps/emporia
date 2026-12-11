import { Routes } from '@angular/router';
import { apiProvider } from '../../core/api/provide-api';
import { OrderDetailPage } from './order-detail.page';
import { OrdersApi } from './data-access/orders.api';
import { HttpOrdersApi } from './data-access/orders.api.http';
import { MockOrdersApi } from './data-access/orders.api.mock';
import { OrdersPage } from './orders.page';

export default [
  {
    path: '',
    providers: [apiProvider(OrdersApi, { mock: MockOrdersApi, http: HttpOrdersApi })],
    children: [
      { path: '', component: OrdersPage },
      { path: ':id', title: 'Order · Emporia', component: OrderDetailPage },
    ],
  },
] satisfies Routes;
