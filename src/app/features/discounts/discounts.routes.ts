import { Routes } from '@angular/router';
import { apiProvider } from '../../core/api/provide-api';
import { permissionGuard } from '../../core/auth/permission.guard';
import { unsavedChangesGuard } from '../../core/navigation/unsaved-changes.guard';
import { DiscountsApi } from './data-access/discounts.api';
import { HttpDiscountsApi } from './data-access/discounts.api.http';
import { MockDiscountsApi } from './data-access/discounts.api.mock';
import { DiscountFormPage } from './discount-form.page';
import { DiscountsPage } from './discounts.page';

export default [
  {
    path: '',
    providers: [apiProvider(DiscountsApi, { mock: MockDiscountsApi, http: HttpDiscountsApi })],
    children: [
      { path: '', component: DiscountsPage },
      {
        // Only those who manage codes can create them; the others see "no access".
        path: 'new',
        title: 'New discount · Emporia',
        component: DiscountFormPage,
        canActivate: [permissionGuard('discounts.manage')],
        canDeactivate: [unsavedChangesGuard],
        runGuardsAndResolvers: 'always',
      },
      {
        path: ':id',
        title: 'Discount · Emporia',
        component: DiscountFormPage,
        canDeactivate: [unsavedChangesGuard],
      },
    ],
  },
] satisfies Routes;
