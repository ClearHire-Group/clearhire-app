import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';

/** Compact tables expose sorting next to the list. Keep clipped column buttons out of Tab order. */
@Directive({ selector: '[appResponsiveTable]', standalone: true })
export class ResponsiveTableDirective {
  constructor() {
    const host: HTMLElement = inject(ElementRef).nativeElement;
    const query = window.matchMedia('(max-width: 1023px)');
    const previous = new Map<HTMLElement, string | null>();
    const update = () =>
      host.querySelectorAll<HTMLElement>('thead button, thead a').forEach((control) => {
        if (!previous.has(control)) previous.set(control, control.getAttribute('tabindex'));
        const value = query.matches ? '-1' : previous.get(control);
        if (value == null) control.removeAttribute('tabindex');
        else control.setAttribute('tabindex', value);
      });
    const observer = new MutationObserver(update);
    observer.observe(host, { childList: true, subtree: true });
    query.addEventListener('change', update);
    update();
    inject(DestroyRef).onDestroy(() => {
      observer.disconnect();
      query.removeEventListener('change', update);
    });
  }
}
