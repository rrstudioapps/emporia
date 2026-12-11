import { Routes } from '@angular/router';
import { apiProvider } from '../../core/api/provide-api';
import { permissionGuard } from '../../core/auth/permission.guard';
import { unsavedChangesGuard } from '../../core/navigation/unsaved-changes.guard';
import { ProductsApi } from './data-access/products.api';
import { HttpProductsApi } from './data-access/products.api.http';
import { MockProductsApi } from './data-access/products.api.mock';
import { ProductFormPage } from './product-form.page';
import { ProductsPage } from './products.page';

export default [
  {
    path: '',
    providers: [apiProvider(ProductsApi, { mock: MockProductsApi, http: HttpProductsApi })],
    children: [
      { path: '', component: ProductsPage },
      {
        // Only those who can write create products; the others see "no access".
        path: 'new',
        title: 'New product · Emporia',
        component: ProductFormPage,
        canActivate: [permissionGuard('products.write')],
        canDeactivate: [unsavedChangesGuard],
        runGuardsAndResolvers: 'always',
      },
      {
        path: ':id',
        title: 'Product · Emporia',
        component: ProductFormPage,
        canDeactivate: [unsavedChangesGuard],
      },
    ],
  },
] satisfies Routes;
