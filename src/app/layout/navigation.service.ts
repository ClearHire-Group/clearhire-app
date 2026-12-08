import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Drawer state is separate from the saved desktop sidebar preference. */
@Injectable({ providedIn: 'root' })
export class NavigationService {
  private readonly query = window.matchMedia('(max-width: 767px)');
  readonly mobile = signal(this.query.matches);
  readonly open = signal(false);

  constructor() {
    const changed = () => {
      this.mobile.set(this.query.matches);
      this.close();
    };
    this.query.addEventListener('change', changed);
    inject(DestroyRef).onDestroy(() => this.query.removeEventListener('change', changed));
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof NavigationEnd) this.close();
      });
  }

  close(): void {
    this.open.set(false);
  }
}
