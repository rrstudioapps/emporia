import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** One color per category (classes written in full: Tailwind only finds them that way). */
const PALETTE = [
  'bg-accent-soft text-accent',
  'bg-info-soft text-info',
  'bg-good-soft text-good',
  'bg-warn-soft text-warn',
  'bg-bad-soft text-bad',
  'bg-surface-2 text-ink-2',
] as const;

const CATEGORY_ORDER = ['Apparel', 'Footwear', 'Accessories', 'Home', 'Beauty', 'Electronics', 'Sports'];

/** Thumbnail without images: a box in the category color with the product initials. */
@Component({
  selector: 'app-product-thumb',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <span
      class="grid shrink-0 place-items-center rounded-lg font-semibold tracking-tight select-none"
      [class]="tone() + ' ' + (size() === 'lg' ? 'size-14 text-lg' : 'size-10 text-sm')"
      >{{ initials() }}</span
    >
  `,
})
export class ProductThumb {
  readonly name = input.required<string>();
  readonly category = input.required<string>();
  readonly size = input<'md' | 'lg'>('md');

  protected readonly tone = computed(() => {
    const index = CATEGORY_ORDER.indexOf(this.category());
    return PALETTE[(index === -1 ? this.category().length : index) % PALETTE.length];
  });

  protected readonly initials = computed(() =>
    this.name()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('') || '?',
  );
}
