import { Directive, ElementRef, inject, output } from '@angular/core';

/** Emits when a pointer press or Escape happens outside the host element. */
@Directive({
  selector: '[appClickOutside]',
  host: {
    '(document:pointerdown)': 'onPointer($event)',
    '(document:keydown.escape)': 'clickOutside.emit()',
  },
})
export class ClickOutside {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly clickOutside = output<void>({ alias: 'appClickOutside' });

  protected onPointer(event: PointerEvent): void {
    if (!this.el.nativeElement.contains(event.target as Node)) {
      this.clickOutside.emit();
    }
  }
}
