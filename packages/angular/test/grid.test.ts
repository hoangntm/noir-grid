import '@angular/compiler';
import {
  Component,
  Directive,
  inject,
  input,
  provideZonelessChangeDetection,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  BrowserTestingModule,
  platformBrowserTesting,
} from '@angular/platform-browser/testing';
import { By } from '@angular/platform-browser';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  NoirDragHandleDirective,
  NoirGrid,
  NoirGridA11y,
  NoirGridDirective,
  NoirGridItem,
  NoirGridItemDirective,
  NoirResizeHandleDirective,
} from '../src/index';
import type {
  Announcements,
  GridOptions,
  Layout,
  ResponsiveLayouts,
} from '../src/index';

type BeforeMount = (
  grid: NoirGridDirective,
  item: NoirGridItemDirective,
) => void;

@Directive({ selector: '[testBeforeMount]' })
class BeforeMountDirective {
  readonly testBeforeMount = input<BeforeMount>();
  private readonly grid = inject(NoirGridDirective);
  private readonly item = inject(NoirGridItemDirective);

  ngOnInit(): void {
    this.testBeforeMount()?.(this.grid, this.item);
  }
}

@Component({
  imports: [
    NoirGrid,
    NoirGridItem,
    NoirDragHandleDirective,
    NoirResizeHandleDirective,
  ],
  template: `
    <noir-grid
      label="Workspace"
      [options]="options"
      [announcements]="announcements"
      [(items)]="items"
      [(layouts)]="layouts"
    >
      @if (earlierId) {
        <noir-grid-item
          data-host="earlier"
          [id]="earlierId"
          label="Earlier"
          handle
        >
          <button noirDragHandle></button>
        </noir-grid-item>
      }
      @if (firstId) {
        <noir-grid-item
          data-host="first"
          [id]="firstId"
          label="Activity"
          handle
        >
          <button noirDragHandle></button>
          <input aria-label="Search" />
          @if (interactiveResize) {
            <button type="button" noirResizeHandle tabindex="0">Resize</button>
          }
        </noir-grid-item>
      }
      @if (secondId) {
        <noir-grid-item
          data-host="second"
          [id]="secondId"
          label="Duplicate"
          handle
        >
          <button noirDragHandle></button>
        </noir-grid-item>
      }
    </noir-grid>
  `,
})
class Host {
  options: Partial<GridOptions> = { cols: 6, compact: 'none' };
  announcements: Partial<Announcements> = {};
  items: Layout = [{ id: 'a', x: 0, y: 0, w: 2, h: 1 }];
  layouts?: ResponsiveLayouts;
  firstId: string | null = 'a';
  earlierId?: string;
  secondId?: string;
  interactiveResize = false;
}

@Component({
  imports: [NoirGrid, NoirGridItem, BeforeMountDirective],
  template: `
    <noir-grid label="Workspace" [items]="items">
      <noir-grid-item [id]="'a'" label="Activity">
        <span [testBeforeMount]="mutate"></span>
      </noir-grid-item>
    </noir-grid>
  `,
})
class BeforeMountHost {
  readonly items: Layout = [{ id: 'a', x: 0, y: 0, w: 2, h: 1 }];
  readonly mutate: BeforeMount = (grid, item) => {
    const lookup = vi.spyOn(item, 'keyboardTarget').mockImplementation(() => {
      throw new Error('Focus lookup before mounting');
    });
    Object.defineProperty(grid.element, 'ownerDocument', {
      configurable: true,
      get: () => {
        throw new Error('DOM access before mounting');
      },
    });
    try {
      grid.engine.startInteraction({
        kind: 'drag',
        id: 'a',
        source: 'keyboard',
      });
      grid.engine.endInteraction(true);
      grid.engine.removeItem('a');
    } finally {
      Reflect.deleteProperty(grid.element, 'ownerDocument');
      lookup.mockRestore();
    }
  };
}

@Component({
  imports: [
    NoirGridDirective,
    NoirGridA11y,
    NoirGridItemDirective,
    NoirResizeHandleDirective,
  ],
  template: `
    <section noirGrid label="Low-level grid" [items]="items">
      <div noirGridA11y></div>
      <div
        noirGridItem="resize"
        #item="noirGridItem"
        label="Resize only"
        handle
      >
        @if (item.resizeKeyboardHandle(); as direction) {
          <button [noirResizeHandle]="direction"></button>
        }
      </div>
    </section>
  `,
})
class PrimitiveHost {
  readonly items: Layout = [
    {
      id: 'resize',
      x: 0,
      y: 0,
      w: 2,
      h: 1,
      draggable: false,
      resizeHandles: [],
    },
  ];
}

TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
afterEach(() => {
  TestBed.resetTestingModule();
  vi.restoreAllMocks();
});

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
    button.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, relatedTarget: host }),
    );
    await fixture.whenStable();
    expect(grid.interaction()).toBeNull();
    expect(grid.layout()[0]?.x).toBe(0);
    expect(host.querySelector('[role="status"]')?.textContent).toContain(
      'Cancelled.',
    );
  });

  test('binds the first host and promotes a duplicate when the owner changes ID or is destroyed', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { fixture, grid, host } = await setup((host) => {
      host.secondId = 'a';
    });
    const first = host.querySelector<HTMLElement>('[data-host=first]')!;
    const second = host.querySelector<HTMLElement>('[data-host=second]')!;
    const read = (element: HTMLElement) => ({
      hidden: element.hidden,
      inert: element.hasAttribute('inert'),
    });
    const render = async () => {
      fixture.changeDetectorRef.markForCheck();
      await fixture.whenStable();
    };

    expect(read(first)).toEqual({ hidden: false, inert: false });
    expect(read(second)).toEqual({ hidden: true, inert: true });
    expect(second.querySelector('button')?.disabled).toBe(true);
    expect(warning).toHaveBeenCalledWith(
      'noir-grid: duplicate item host for "a".',
    );
    expect(key(second.querySelector('button')!, 'Enter').defaultPrevented).toBe(
      false,
    );
    expect(grid.interaction()).toBeNull();

    fixture.componentInstance.firstId = 'missing';
    await render();
    expect(read(first)).toEqual({ hidden: true, inert: true });
    expect(read(second)).toEqual({ hidden: false, inert: false });
    expect(warning).toHaveBeenCalledWith(
      'noir-grid: item "missing" has no layout entry.',
    );

    fixture.componentInstance.firstId = 'a';
    await render();
    expect(read(first)).toEqual({ hidden: false, inert: false });
    expect(read(second)).toEqual({ hidden: true, inert: true });
    fixture.componentInstance.firstId = null;
    await render();
    expect(read(second)).toEqual({ hidden: false, inert: false });
  });

  test('gives a duplicate inserted before the current host ownership of the item', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { fixture, grid, host, button } = await setup();
    fixture.componentInstance.earlierId = 'a';
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();

    const earlier = host.querySelector<HTMLElement>('[data-host=earlier]')!;
    const first = host.querySelector<HTMLElement>('[data-host=first]')!;
    const earlierButton = earlier.querySelector('button')!;
    expect(earlier.hidden).toBe(false);
    expect(earlierButton.disabled).toBe(false);
    expect(first.hidden).toBe(true);
    expect(first.hasAttribute('inert')).toBe(true);
    expect(button.disabled).toBe(true);
    expect(warning).toHaveBeenCalledWith(
      'noir-grid: duplicate item host for "a".',
    );
    key(earlierButton, 'Enter');
    expect(grid.interaction()?.id).toBe('a');
    grid.engine.endInteraction(false);

    earlier.before(first);
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(first.hidden).toBe(false);
    expect(earlier.hidden).toBe(true);
  });

  test('publishes changes and announcements before browser mounting without reading focus', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(BeforeMountHost);
    await fixture.whenStable();
    const grid = fixture.debugElement
      .query(By.directive(NoirGridDirective))
      .injector.get(NoirGridDirective);
    const host = fixture.nativeElement as HTMLElement;
    expect(grid.layout()).toEqual([]);
    expect(host.querySelector('[role=status]')?.textContent).toContain(
      'Dropped Activity',
    );
  });

  test('exposes resolved announcement templates and retains the English defaults', async () => {
    const { grid } = await setup((host) => {
      host.announcements = { removed: ({ label }) => `Archived ${label}.` };
    });
    expect(grid.announcementTemplates().instructions).toMatch(
      /^Press Space or Enter/,
    );
    const context = {
      label: 'Activity',
      col: 1,
      row: 1,
      w: 2,
      h: 1,
      displaced: 0,
    };
    expect(grid.announcementTemplates().removed(context)).toBe(
      'Archived Activity.',
    );
  });

  test('diagnoses interactive resize hosts and overrides a static tab stop', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { host } = await setup((host) => {
      host.interactiveResize = true;
    });
    const grip = host.querySelector<HTMLButtonElement>(
      '[data-grid-resize-handle]',
    )!;
    expect(grip.tabIndex).toBe(-1);
    expect(grip.getAttribute('aria-hidden')).toBe('true');
    expect(warning).toHaveBeenCalledWith(
      'noir-grid: use a non-interactive element for noirResizeHandle.',
    );
  });

  test('composes the public resize button and live region with low-level directives', async () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(PrimitiveHost);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const resize = host.querySelector('button')!;
    expect(resize.getAttribute('data-grid-resize-handle')).toBe('se');
    expect(resize.getAttribute('aria-label')).toBe('Resize Resize only');
    expect(resize.tabIndex).toBe(0);
    const instructions = resize.getAttribute('aria-describedby');
    expect(
      host.querySelector(`[id="${instructions}"]`)?.textContent?.trim(),
    ).toMatch(/^Press Space or Enter/);
    resize.focus();
    key(resize, 'Enter');
    await fixture.whenStable();
    expect(host.querySelector('[role=status]')?.textContent).toContain(
      'Picked up Resize only.',
    );
  });
});
