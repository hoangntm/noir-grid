import '@angular/compiler';
import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  BrowserTestingModule,
  platformBrowserTesting,
} from '@angular/platform-browser/testing';
import { By } from '@angular/platform-browser';
import { afterEach, describe, expect, test } from 'vitest';
import {
  NoirDragHandleDirective,
  NoirGrid,
  NoirGridDirective,
  NoirGridItem,
  NoirGridItemDirective,
} from '../src/index';
import type { GridOptions, Layout, ResponsiveLayouts } from '../src/index';

@Component({
  imports: [NoirGrid, NoirGridItem, NoirDragHandleDirective],
  template: `
    <noir-grid
      label="Workspace"
      [options]="options"
      [(items)]="items"
      [(layouts)]="layouts"
    >
      <noir-grid-item [id]="'a'" label="Activity" handle>
        <button noirDragHandle></button>
        <input aria-label="Search" />
      </noir-grid-item>
    </noir-grid>
  `,
})
class Host {
  options: Partial<GridOptions> = { cols: 6, compact: 'none' };
  items: Layout = [{ id: 'a', x: 0, y: 0, w: 2, h: 1 }];
  layouts?: ResponsiveLayouts;
}

TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
afterEach(() => TestBed.resetTestingModule());

async function setup(configure?: (host: Host) => void) {
  TestBed.configureTestingModule({
    providers: [provideZonelessChangeDetection()],
  });
  const fixture = TestBed.createComponent(Host);
  configure?.(fixture.componentInstance);
  await fixture.whenStable();
  const grid = fixture.debugElement
    .query(By.directive(NoirGridDirective))
    .injector.get(NoirGridDirective);
  const item = fixture.debugElement
    .query(By.directive(NoirGridItemDirective))
    .injector.get(NoirGridItemDirective);
  const button = fixture.nativeElement.querySelector(
    'button',
  ) as HTMLButtonElement;
  const host = fixture.nativeElement as HTMLElement;
  return { fixture, grid, item, button, host };
}

function key(
  target: HTMLElement,
  name: string,
  shiftKey = false,
): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key: name,
    shiftKey,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

describe('zoneless grid directives', () => {
  test('binds initial options and layouts, and emits two-way model changes', async () => {
    const { fixture, grid, item, host } = await setup();
    expect(grid.cols()).toBe(6);
    expect(item.item()).toMatchObject({ x: 0, w: 2 });
    expect(host.querySelector('[data-grid]')?.getAttribute('aria-label')).toBe(
      'Workspace',
    );
    grid.engine.moveItem('a', 2, 0);
    await fixture.whenStable();
    expect(fixture.componentInstance.items[0]?.x).toBe(2);
    expect(item.item()?.x).toBe(2);

    fixture.componentInstance.items = [{ id: 'a', x: 1, y: 0, w: 3, h: 1 }];
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(grid.layout()[0]).toMatchObject({ x: 1, w: 3 });
  });

  test('prioritizes responsive layout inputs and emits an authored breakpoint only on commit', async () => {
    const { fixture, grid } = await setup((host) => {
      host.options = {
        compact: 'none',
        breakpoints: [
          { name: 'desktop', minWidth: 900, cols: 6 },
          { name: 'mobile', minWidth: 0, cols: 3 },
        ],
      };
      host.layouts = { desktop: [{ id: 'a', x: 0, y: 0, w: 4, h: 1 }] };
    });
    expect(grid.layout()[0]?.w).toBe(4);
    grid.engine.setContainerWidth(600);
    await fixture.whenStable();
    expect(grid.layout()[0]?.w).toBe(2);
    expect(Object.keys(fixture.componentInstance.layouts ?? {})).toEqual([
      'desktop',
    ]);
    grid.engine.moveItem('a', 1, 0);
    await fixture.whenStable();
    expect(fixture.componentInstance.layouts?.mobile?.[0]?.x).toBe(1);
    expect(fixture.componentInstance.items[0]?.x).toBe(1);
    expect(grid.engine.getLayouts()).toBe(fixture.componentInstance.layouts);
  });

  test('lifts, moves and resizes via the handle, then announces and commits', async () => {
    const { fixture, grid, item, button, host } = await setup();
    button.focus();
    expect(key(button, ' ').defaultPrevented).toBe(true);
    key(button, 'ArrowRight');
    key(button, 'ArrowRight', true);
    expect(grid.layout()[0]).toMatchObject({ x: 0, w: 2 });
    expect(item.item()).toMatchObject({ x: 1, w: 3 });
    await fixture.whenStable();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    key(button, 'Enter');
    await fixture.whenStable();
    expect(grid.layout()[0]).toMatchObject({ x: 1, w: 3 });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(host.querySelector('[role="status"]')?.textContent).toContain(
      'Dropped Activity at column 2, row 1, 3 by 1.',
    );
  });

  test('ignores editing targets and cancels a lift when focus leaves the item', async () => {
    const { fixture, grid, button, host } = await setup();
    const input = host.querySelector('input')!;
    expect(key(input, 'Enter').defaultPrevented).toBe(false);
    expect(grid.interaction()).toBeNull();
    button.focus();
    key(button, 'Enter');
    key(button, 'ArrowRight');
    button.dispatchEvent(new FocusEvent('blur', { relatedTarget: host }));
    await fixture.whenStable();
    expect(grid.interaction()).toBeNull();
    expect(grid.layout()[0]?.x).toBe(0);
    expect(host.querySelector('[role="status"]')?.textContent).toContain(
      'Cancelled.',
    );
  });
});
