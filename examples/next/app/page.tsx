import { Dashboard } from '../components/noir-grid/dashboard';

export default function Page() {
  return (
    <main className="mx-auto max-w-[86rem] px-5 pb-10 sm:px-8">
      <header className="mb-7 border-b border-(--grid-item-border) pb-6 pt-8 sm:pt-12">
        <p className="text-sm font-semibold text-(--grid-handle-fg)">
          noir-grid
        </p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">
          Workspace dashboard
        </h1>
      </header>
      <Dashboard />
    </main>
  );
}
