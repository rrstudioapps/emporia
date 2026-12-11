import { TestBed } from '@angular/core/testing';
import { useInstantMocks } from '../../../../testing/mock-latency';
import { signInForTest } from '../../../../testing/session';
import { AccessService } from '../../../core/auth/access.service';
import { UserRole } from '../../../core/auth/auth.models';
import { DevelopersApi } from '../../developers/data-access/developers.api';
import { MockDevelopersApi } from '../../developers/data-access/developers.api.mock';
import { DevelopersSettings } from './developers-settings';

describe('DevelopersSettings', () => {
  useInstantMocks();
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  async function render(preview: UserRole | null = null) {
    TestBed.configureTestingModule({
      providers: [signInForTest('owner'), MockDevelopersApi, { provide: DevelopersApi, useExisting: MockDevelopersApi }],
    });
    TestBed.inject(AccessService).setPreview(preview);
    const fixture = TestBed.createComponent(DevelopersSettings);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const buttons = (el: HTMLElement) => [...el.querySelectorAll('button')].map((b) => b.textContent?.trim());

  it('lists the keys (one expired) and the endpoints', async () => {
    const el = await render();
    expect(el.querySelectorAll('[aria-label="API keys"] > li')).toHaveLength(3);
    expect(el.querySelectorAll('[aria-label="Webhook endpoints"] > li')).toHaveLength(2);
    expect(el.textContent).toContain('pk_live_3fA9••••');
    expect(el.textContent).toContain('Read & write');
    expect(el.textContent).toContain('Read only');
    expect(el.textContent).toContain('Never');
    expect(el.querySelectorAll('.badge.bg-bad-soft')).toHaveLength(2); // Expired, phone + table
    expect(el.textContent).toContain('Expired');
    expect(el.textContent).toContain('4 events');
    expect(el.textContent).toContain('3 events');
  });

  it('lets an owner create, revoke and manage endpoints', async () => {
    const el = await render();
    expect(buttons(el)).toContain('Create API key');
    expect(buttons(el)).toContain('Add endpoint');
    expect(el.textContent).not.toContain('Only Owners and Admins');
    expect(el.querySelector('[aria-label="Revoke Staging"]')).not.toBeNull();
    const url = 'https://hooks.slack.example/services/T0/B0/orders';
    expect(el.querySelector(`[role="switch"][aria-label="Enable ${url}"]`)).not.toBeNull();
    expect(el.querySelector(`[aria-label="Send test event to ${url}"]`)).not.toBeNull();
    expect(el.querySelector(`[aria-label="Edit ${url}"]`)).not.toBeNull();
    expect(el.querySelector(`[aria-label="Delete ${url}"]`)).not.toBeNull();
    expect(el.querySelector(`[aria-label="Deliveries of ${url}"]`)).not.toBeNull();
  });

  it('is read-only for a viewer', async () => {
    const el = await render('viewer');
    expect(el.textContent).toContain('Only Owners and Admins can manage API keys and webhooks.');
    expect(buttons(el)).not.toContain('Create API key');
    expect(buttons(el)).not.toContain('Add endpoint');
    expect(el.querySelector('[aria-label^="Revoke "]')).toBeNull();
    expect(el.querySelector('[role="switch"]')).toBeNull();
    expect(el.querySelector('[aria-label^="Send test"]')).toBeNull();
    expect(el.querySelector('[aria-label^="Edit "]')).toBeNull();
    expect(el.querySelector('[aria-label^="Delete "]')).toBeNull();
    // The information is still there, and so is the read-only delivery history.
    expect(el.textContent).toContain('Production backend');
    expect(el.textContent).toContain('https://api.acme-crm.example/hooks/emporia');
    expect(el.querySelector('[aria-label^="Deliveries of "]')).not.toBeNull();
  });
});
