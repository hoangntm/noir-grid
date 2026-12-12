# Angular example

The dashboard uses the Angular registry components, container breakpoints, and
browser storage. It runs with zoneless change detection and Angular hydration.

From the repository root, run:

```sh
pnpm exec turbo run build --filter=@noir-ui/grid-example-angular
node examples/angular/dist/server/server.mjs
```

Open [the dashboard](http://127.0.0.1:4300). Use a drag handle to move a widget,
or focus it and press Space, then use the arrows to move and Shift with the
arrows to resize. Press Enter to commit or Escape to cancel.

Run the browser checks with `pnpm e2e:angular`.

After building the workspace libraries, run
`pnpm --filter @noir-ui/grid-example-angular start` for the development server.
