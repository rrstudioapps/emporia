import { Routes } from '@angular/router';
import { apiProvider } from '../../core/api/provide-api';
import { InventoryApi } from './data-access/inventory.api';
import { HttpInventoryApi } from './data-access/inventory.api.http';
import { MockInventoryApi } from './data-access/inventory.api.mock';
import { InventoryPage } from './inventory.page';

export default [
  {
    path: '',
    providers: [apiProvider(InventoryApi, { mock: MockInventoryApi, http: HttpInventoryApi })],
    children: [{ path: '', component: InventoryPage }],
  },
] satisfies Routes;
