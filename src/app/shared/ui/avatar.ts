import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const TONES = [
  'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300',
];

/** Photo avatar, or initials when there is no photo; the tone is derived from the name so it stays stable. */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (src(); as url) {
      <img class="shrink-0 rounded-full object-cover" [src]="url" alt="" [width]="size()" [height]="size()" />
    } @else {
      <span
        class="grid shrink-0 place-items-center rounded-full font-semibold"
        [class]="tone()"
        [style.width.px]="size()"
        [style.height.px]="size()"
        [style.font-size.px]="size() * 0.38"
      >{{ initials() }}</span>
    }
  `,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly size = input(36);
  readonly src = input<string | undefined>();

  protected readonly initials = computed(() =>
    this.name()
      .split(/\s+/)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  );
  protected readonly tone = computed(() => {
    let hash = 0;
    for (const ch of this.name()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    return TONES[hash % TONES.length];
  });
}
