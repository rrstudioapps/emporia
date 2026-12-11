import { TestBed } from '@angular/core/testing';
import { PasswordStrength, passwordStrength } from './password-strength';

describe('passwordStrength', () => {
  it.each([
    ['', 0],
    ['abc', 1],
    ['abcdefgh', 1],
    ['abcdEFGH', 2],
    ['abcdEFG1', 3],
    ['abcdEF1!', 4],
  ])('scores %j as %i', (password, score) => {
    expect(passwordStrength(password)).toBe(score);
  });
});

describe('PasswordStrength component', () => {
  it('fills one segment per strength point', async () => {
    const fixture = TestBed.createComponent(PasswordStrength);
    fixture.componentRef.setInput('password', 'abcdEFG1');
    await fixture.whenStable();

    const segments = [...fixture.nativeElement.querySelectorAll('span')] as HTMLElement[];
    expect(segments).toHaveLength(4);
    expect(segments.filter((s) => s.className.includes('bg-info'))).toHaveLength(3);
  });
});
