import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ThemeService } from '../../core/theme/theme.service';
import { OnboardingApi } from './data-access/onboarding.api';
import { OnboardingData } from './data-access/onboarding.models';
import { OnboardingPage } from './onboarding.page';

describe('OnboardingPage', () => {
  let submitted: OnboardingData | undefined;

  async function render() {
    submitted = undefined;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { user: () => ({ company: 'Acme' }) } },
        // jsdom has no matchMedia, which the real ThemeService reads.
        { provide: ThemeService, useValue: { isDark: () => false, toggle: () => undefined } },
        { provide: OnboardingApi, useValue: { complete: (d: OnboardingData) => ((submitted = d), of(undefined)) } },
      ],
    });
    const fixture = TestBed.createComponent(OnboardingPage);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const button = (text: RegExp) =>
      [...el.querySelectorAll('button')].find((b) => text.test(b.textContent ?? '')) as HTMLButtonElement;
    const click = async (text: RegExp) => {
      button(text).click();
      await fixture.whenStable();
    };
    const type = async (selector: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    return { el, click, type };
  }

  it('prefills the workspace with the company name', async () => {
    const { el } = await render();
    expect(el.querySelector<HTMLInputElement>('#workspace')!.value).toBe('Acme');
  });

  it('requires a workspace name before moving on', async () => {
    const { el, click, type } = await render();
    await type('#workspace', '');
    await click(/Continue/);
    expect(el.textContent).toContain('Give your workspace a name');
    expect(el.textContent).toContain('Step 1 of 4');
  });

  it('walks through the steps and submits cleaned-up data', async () => {
    const { el, click, type } = await render();
    await click(/Continue/);
    expect(el.textContent).toContain('Step 2 of 4');
    await click(/Keep stock under control/);
    await click(/Continue/);
    await click(/CSV import/);
    await click(/Continue/);
    expect(el.textContent).toContain('Step 4 of 4');

    await type('#invite-0', 'not-an-email');
    await click(/finish/i);
    expect(el.textContent).toContain('Enter a valid email address');
    expect(submitted).toBeUndefined();

    await type('#invite-0', ' sam@acme.test ');
    await click(/finish/i);
    expect(submitted).toEqual({
      workspace: 'Acme',
      teamSize: '1-10',
      goals: ['sales', 'inventory'],
      dataSource: 'csv',
      invites: ['sam@acme.test'],
    });
    expect(el.textContent).toContain('Acme is ready');
  });
});
