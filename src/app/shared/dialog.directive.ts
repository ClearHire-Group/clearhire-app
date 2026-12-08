import {
  Directive,
  ElementRef,
  OnDestroy,
  booleanAttribute,
  effect,
  inject,
  input,
} from '@angular/core';

let nextDialogId = 0;

/** Shared modal behavior: focus containment, inert background, scroll lock and focus return.
 * Existing click/Escape handlers remain responsible for closing and preserving form state.
 */
@Directive({ selector: '[appDialog]', standalone: true })
export class DialogDirective implements OnDestroy {
  readonly appDialog = input(true, { transform: booleanAttribute });
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private restore: (() => void) | null = null;

  constructor() {
    effect(() => {
      if (this.appDialog()) this.activate();
      else this.deactivate();
    });
  }

  private activate(): void {
    if (this.restore) return;
    const host = this.host;
    const active = document.activeElement as HTMLElement | null;
    const panel = host.querySelector<HTMLElement>('.modal-card') ?? host;
    const title = panel.querySelector<HTMLElement>('h2');
    const previous = ['role', 'aria-modal', 'aria-labelledby', 'tabindex'].map(
      (k) => [k, panel.getAttribute(k)] as const,
    );
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('tabindex', '-1');
    const label = () => {
      const heading = panel.querySelector<HTMLElement>('h2');
      if (heading) {
        heading.id ||= `clearhire-dialog-${++nextDialogId}`;
        panel.setAttribute('aria-labelledby', heading.id);
      }
    };
    if (title) label();
    const observer = new MutationObserver(label);
    observer.observe(panel, { childList: true, subtree: true });
    const inert: { element: HTMLElement; value: boolean }[] = [];
    let branch = host;
    while (branch.parentElement) {
      for (const sibling of Array.from(branch.parentElement.children)) {
        if (
          sibling !== branch &&
          sibling instanceof HTMLElement &&
          !sibling.hasAttribute('data-dialog-backdrop') &&
          !['STYLE', 'SCRIPT'].includes(sibling.tagName)
        ) {
          inert.push({ element: sibling, value: sibling.inert });
          sibling.inert = true;
        }
      }
      branch = branch.parentElement;
      if (branch === document.body) break;
    }
    const scrollContainers = [
      document.body,
      ...Array.from(document.querySelectorAll<HTMLElement>('.shell__content')),
    ];
    const overflow = scrollContainers.map((element) => ({
      element,
      value: element.style.overflow,
    }));
    overflow.forEach(({ element }) => (element.style.overflow = 'hidden'));
    const tabbables = () =>
      Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
        ),
      ).filter((e) => e.getClientRects().length && !e.closest('[inert]'));
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const items = tabbables();
      const first = items[0],
        last = items.at(-1);
      if (!first) {
        event.preventDefault();
        panel.focus();
      } else if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === panel)
      ) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    host.addEventListener('keydown', keydown);
    // Focus the heading container: opening a form should not summon the virtual keyboard.
    requestAnimationFrame(() => {
      if (this.restore) panel.focus({ preventScroll: true });
    });
    this.restore = () => {
      host.removeEventListener('keydown', keydown);
      observer.disconnect();
      inert.forEach(({ element, value }) => (element.inert = value));
      overflow.forEach(({ element, value }) => (element.style.overflow = value));
      previous.forEach(([key, value]) =>
        value === null ? panel.removeAttribute(key) : panel.setAttribute(key, value),
      );
      if (active?.isConnected && !active.closest('[inert]')) active.focus({ preventScroll: true });
    };
  }

  private deactivate(): void {
    this.restore?.();
    this.restore = null;
  }
  ngOnDestroy(): void {
    this.deactivate();
  }
}
