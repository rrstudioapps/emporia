import { TestBed } from '@angular/core/testing';
import { KpiCard } from './kpi-card';

async function render(inputs: Record<string, unknown>): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(KpiCard);
  fixture.componentRef.setInput('label', 'Metric');
  fixture.componentRef.setInput('value', '42');
  for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
  await fixture.whenStable();
  return fixture.nativeElement.querySelector('p.text-xs > span') as HTMLElement;
}

describe('KpiCard delta', () => {
  it('colors a positive change as good, with an arrow', async () => {
    const badge = await render({ delta: 4.62 });
    expect(badge.textContent!.trim()).toBe('4.6%');
    expect(badge.className).toContain('text-good');
    expect(badge.querySelector('app-icon')).not.toBeNull();
  });

  it('shows a change that rounds to zero as neutral, without an arrow', async () => {
    const badge = await render({ delta: 0.04 });
    expect(badge.textContent!.trim()).toBe('0.0%');
    expect(badge.className).toContain('text-ink-2');
    expect(badge.querySelector('app-icon')).toBeNull();
  });

  it('shows rates in percentage points and flips the color when lower is better', async () => {
    const badge = await render({ delta: -0.314, deltaUnit: 'points', positiveIsGood: false });
    expect(badge.textContent!.trim()).toBe('0.31 pp');
    expect(badge.className).toContain('text-good');
  });
});
