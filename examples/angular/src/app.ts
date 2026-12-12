import { PlatformLocation } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { UiDashboard } from '@/registry/angular/dashboard/dashboard';
import { InteractionFixture } from './interaction-fixture';

@Component({
  selector: 'ui-app',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiDashboard, InteractionFixture],
  template: `
    @if (gestureFixture) {
      <ui-interaction-fixture />
    } @else {
      <main class="mx-auto max-w-[1440px] px-5 py-10 sm:px-8 sm:py-14">
        <header class="mb-6 border-b border-(--grid-item-border) pb-5">
          <h1 class="text-4xl font-semibold tracking-tight sm:text-5xl">
            Dashboard
          </h1>
          <p class="mt-2 text-sm text-(--grid-handle-fg)">
            Drag a handle to move a widget, or select it and then click a
            destination.
          </p>
        </header>
        <ui-dashboard />
      </main>
    }
  `,
})
export class App {
  protected readonly gestureFixture = new URLSearchParams(
    inject(PlatformLocation).search,
  ).has('interaction-fixture');
}
