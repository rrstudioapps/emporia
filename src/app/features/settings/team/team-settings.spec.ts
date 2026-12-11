import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { useInstantMocks } from '../../../../testing/mock-latency';
import { signInForTest } from '../../../../testing/session';
import { AccessService } from '../../../core/auth/access.service';
import { UserRole } from '../../../core/auth/auth.models';
import { TeamApi } from '../../team/data-access/team.api';
import { MockTeamApi } from '../../team/data-access/team.api.mock';
import { TeamSettings } from './team-settings';

describe('TeamSettings', () => {
  useInstantMocks();
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  async function render(preview: UserRole | null = null) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        signInForTest('owner'),
        MockTeamApi,
        { provide: TeamApi, useExisting: MockTeamApi },
      ],
    });
    TestBed.inject(AccessService).setPreview(preview);
    const fixture = TestBed.createComponent(TeamSettings);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const buttons = (el: HTMLElement) =>
    [...el.querySelectorAll('button')].map((b) => b.textContent?.trim());

  it('shows members, seats and pending invitations', async () => {
    const el = await render();
    expect(el.textContent).toContain('8 people');
    expect(el.querySelectorAll('[aria-label="Team members"] > li')).toHaveLength(6);
    expect(el.querySelectorAll('[aria-label="Pending invitations"] > li')).toHaveLength(2);
    expect(el.textContent).toContain('Expired');
    expect(el.textContent).toContain('Never');
    expect(el.textContent).toContain('You');
  });

  it('lets an owner invite, change roles and remove members', async () => {
    const el = await render();
    expect(buttons(el)).toContain('Invite members');
    expect(el.textContent).not.toContain('Only Owners and Admins');
    // Everyone but the owner (the signed-in user) has a role select, in both the phone and the table layouts.
    const selects = el.querySelectorAll('select[aria-label^="Role for "]');
    expect(selects.length).toBe(5 * 2);
    expect(el.querySelector('[aria-label="Remove Sofia Marchetti"]')).not.toBeNull();
    expect(
      el.querySelector('[aria-label="Resend invitation to jordan.lee@emporia.app"]'),
    ).not.toBeNull();
  });

  it('is read-only for a viewer', async () => {
    const el = await render('viewer');
    expect(buttons(el)).not.toContain('Invite members');
    expect(el.querySelectorAll('select[aria-label^="Role for "]')).toHaveLength(0);
    expect(el.querySelector('[aria-label^="Remove "]')).toBeNull();
    expect(el.querySelector('[aria-label^="Resend invitation"]')).toBeNull();
    expect(el.textContent).toContain('Only Owners and Admins can invite or change members.');
    // The information itself is still there.
    expect(el.textContent).toContain('Sofia Marchetti');
  });
});
