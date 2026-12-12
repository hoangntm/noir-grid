# Angular grid adapter

Import the standalone components from `@noir-ui/grid-angular` and add
`@noir-ui/grid-angular/styles.css` to the app's global styles. Render
widgets in the order of `grid.grid.layout()` and track them by item ID.
When projecting widgets or composing the low-level directives, the consumer
owns the reading order. The installed registry `UiGrid` orders its item template.
With authored responsive layouts, use `[(layouts)]` to control the grid.

```html
<noir-grid #grid label="Workspace" [(items)]="items">
  @for (item of grid.grid.layout(); track item.id) {
  <noir-grid-item [id]="item.id" [label]="titles[item.id]" handle>
    <button noirDragHandle>Move</button>
    <div noirResizeHandle></div>
  </noir-grid-item>
  }
</noir-grid>
```

Import `NoirGrid`, `NoirGridItem`, `NoirDragHandleDirective`, and
`NoirResizeHandleDirective` to use this template. Custom grid wrappers can
compose `NoirGridDirective` via `hostDirectives` and include one
`<div noirGridA11y></div>` for announcements and keyboard instructions.

Use `noirResizeHandle` on a non-interactive element such as a `div` for
pointer grips. In handle mode, a resize-only widget exposes
`gridItem.resizeKeyboardHandle()`. Render that grip as a native
`<button [noirResizeHandle]="handle">` so it has a keyboard target, including
when the widget has no pointer grips. For
`noirDropSource`, bind `noirDropSourceLabel` to the widget name so the
button has an accessible name such as “Add Notes” on the server and client.
