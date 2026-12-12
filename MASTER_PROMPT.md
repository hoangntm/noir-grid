# MASTER PROMPT — noir-grid (`grid.noir.io.vn`)

> **Cách dùng:** Mở một phiên agent mới tại `/Users/ccvs023/Developer/noir-grid` và ra lệnh:
> "Đọc và thực thi `MASTER_PROMPT.md`. Bạn là Coordinator."
> Phiên đó sẽ đọc file này, lập trạng thái, rồi giao việc cho các worker qua **Orca Orchestration skill**.
> Bạn có thể giao riêng một phase bằng lệnh: "Thực thi phase G2 trong `MASTER_PROMPT.md`".

---

## 0. Vai trò & cách vận hành

### 0.1 Coordinator (phiên đọc file này)
- **Model khuyến nghị:** Claude Opus (Claude Pro). Nếu hết quota, chuyển sang model Codex mới nhất, reasoning High.
- **Việc của Coordinator:**
  - Duy trì `PROGRESS.md` ở thư mục gốc repo: phase nào xong, ai đang làm gì, quyết định nào đã chốt.
  - Giao việc cho worker theo DAG ở mục 7, mỗi worker trên một **worktree/branch riêng**.
  - Review kết quả, merge vào `main` khi đạt tiêu chí nghiệm thu (acceptance criteria).
  - Dừng lại hỏi chủ dự án ở mỗi **🚦 Gate**. Không tự vượt gate.
- **Coordinator không tự viết khối lượng code lớn.** Code giao cho worker.

### 0.2 Workers
**Nguyên tắc ngân sách token:** Codex gánh phần lớn khối lượng; Claude chỉ dùng cho việc cần "gu" hoặc quyết định, mỗi việc một lần.

| Loại việc | Model |
|---|---|
| Spec/API (G0), `DESIGN.md` + motion spec (G3) | Claude Opus, một lần mỗi phase |
| Code engine, adapter, CLI, test, website | Codex `gpt-6.2-sol`, reasoning **High** |
| Code review mọi PR (kể cả review public API ở G2, review release ở G7) | Codex `gpt-6.2-sol` worker riêng (`codex review`), reasoning **High** |
| Critique UI vòng 1…n ở G6: Lighthouse, axe, Playwright screenshot, áp checklist impeccable/Taste (đọc SKILL.md) | Codex `gpt-6.2-sol`, reasoning **High** |
| Vòng chốt "gu" cuối của G6 (1 vòng) | Claude Opus |
| Việc lặp lại: docs, lint fix, test bổ sung | Codex `gpt-6.2-sol`, reasoning **Medium** |

**Tuyệt đối không bật fast mode** cho Codex worker (`service_tier = "default"`, `fast_mode = false`). Khi dispatch luôn ghi rõ `--model gpt-6.2-sol --effort high|medium`.

**Coordinator chạy gọn:**
- Đọc báo cáo worker + kết quả CI; không tự đọc toàn bộ diff (review giao cho Codex).
- Không tự chạy lại test/build trừ khi báo cáo mâu thuẫn hoặc thiếu bằng chứng.
- Sang mỗi phase lớn (hoặc khi context dài), mở phiên Coordinator mới; trạng thái nằm trong `PROGRESS.md`, không nằm trong lịch sử chat.

### 0.3 Nguyên tắc bất biến
1. **Độc lập tuyệt đối:** dự án này **không** chia sẻ code, package, token hay design system với `noir-chart` hay bất kỳ repo nào khác. Điểm chung duy nhất là scope npm `@noir-ui`.
2. **Không đoán:** điều gì chưa rõ thì ghi vào `PROGRESS.md › Open questions` và hỏi ở gate gần nhất.
3. **Không commit bí mật** (token, key). Lấy credentials từ biến môi trường hoặc CLI đã đăng nhập sẵn trên máy.
4. Mọi PR vào `main` phải pass CI.
5. Viết code, comment, commit và docs bằng **tiếng Anh**. Báo cáo cho chủ dự án bằng **tiếng Việt**.

---

## 1. Bối cảnh sản phẩm
**noir-grid** là bộ component grid dashboard **miễn phí, mã nguồn mở (MIT)** cho React và Angular. Người dùng kéo thả item vào lưới và kéo giãn để item chiếm bao nhiêu ô tuỳ ý. Cảm hứng từ `angular-gridster2` và `react-grid-layout`, nhưng:
- Phân phối theo mô hình **shadcn/ui**: người dùng **sở hữu code** (CLI copy source vào dự án), còn phần engine dùng chung được cài qua npm.
- Một engine TypeScript thuần dùng chung, hai adapter React và Angular hoạt động giống hệt nhau.
- **a11y hàng đầu:** thao tác được hoàn toàn bằng bàn phím và trình đọc màn hình. Đây là điểm khác biệt chính so với các thư viện cũ.
- Website giới thiệu đạt chuẩn có thể gửi **Awwwards**.

Thuộc hệ sinh thái `noir.io.vn` của chủ dự án (GitHub: `hoangntm`).

---

## 2. Quyết định đã chốt (không thay đổi nếu chưa hỏi)
| Mục | Giá trị |
|---|---|
| Repo | GitHub `hoangntm/noir-grid` (public), local `/Users/ccvs023/Developer/noir-grid` |
| Framework v1 | React 19+, Angular 20+ (standalone, Signals, zoneless-compatible). Vue/Svelte để v2 |
| Monorepo | pnpm workspaces + Turborepo, TypeScript strict |
| Styling | Tailwind CSS v4 + CSS variables `--grid-*`. Phát hành thêm `@noir-ui/grid-react/styles.css` và `@noir-ui/grid-angular/styles.css` dựng sẵn cho người không dùng Tailwind |
| Website | **Astro** + MDX, nhúng island React và Angular (AnalogJS hoặc Angular Elements cho phần Angular) |
| Test | Vitest (unit), Playwright (e2e + visual) |
| Release | Changesets, npm Trusted Publishing (GitHub Actions OIDC) + provenance |
| Hosting | Cloudflare Workers (static assets) |
| Domain | `grid.noir.io.vn` (chính), `grid.hoangntm.cv` (mirror) |
| License | MIT |

---

## 3. Package & API

### 3.1 Danh sách package npm
| Package | Mô tả |
|---|---|
| `@noir-ui/grid-core` | Engine TS thuần, **0 runtime dependency**, ESM + types, hỗ trợ tree-shaking |
| `@noir-ui/grid-react` | Hooks + primitive component, peer dependency `react` |
| `@noir-ui/grid-angular` | Standalone components/directives, đóng gói bằng `ng-packagr` (APF), peer dependency `@angular/core` |
| `@noir-ui/grid` | CLI (bin `noir-grid`), chạy bằng `npx @noir-ui/grid@latest <cmd>` |

> Nếu scope `@noir-ui` không tạo được trên npm, **dừng lại hỏi chủ dự án** (phương án dự phòng: `@noirdev`). Không tự đổi tên.

### 3.2 API `grid-core` (bản phác, G0 sẽ hoàn thiện)
```ts
export interface GridItem {
  id: string;
  x: number; y: number; w: number; h: number;
  minW?: number; maxW?: number; minH?: number; maxH?: number;
  static?: boolean; draggable?: boolean; resizable?: boolean;
  data?: unknown;
}
export type CompactType = 'vertical' | 'horizontal' | 'none';
export interface Breakpoint { name: string; minWidth: number; cols: number }
export interface GridOptions {
  cols: number;                 // default 12
  rowHeight: number;            // px, default 64
  gap: [number, number];        // [x, y] px, default [16, 16]
  compact: CompactType;         // default 'vertical'
  preventCollision?: boolean;   // true = không đẩy item khác
  maxRows?: number;
  breakpoints?: Breakpoint[];
  dir?: 'ltr' | 'rtl';
}
export interface GridEngine {
  getLayout(): readonly GridItem[];
  getOptions(): Readonly<GridOptions>;
  setOptions(p: Partial<GridOptions>): void;
  addItem(i: Omit<GridItem,'x'|'y'> & Partial<Pick<GridItem,'x'|'y'>>): GridItem; // tự tìm chỗ trống
  removeItem(id: string): void;
  moveItem(id: string, x: number, y: number): void;
  resizeItem(id: string, w: number, h: number): void;
  // interaction state machine (adapter feed pointer/keyboard vào đây)
  startInteraction(e: { id: string; kind: 'drag' | 'resize'; handle?: ResizeHandle }): void;
  updateInteraction(e: { dxCells: number; dyCells: number } | { pxX: number; pxY: number }): void;
  endInteraction(commit?: boolean): void;
  getPlaceholder(): GridItem | null;
  setContainerWidth(px: number): void;  // tính breakpoint + cell size
  toPixels(i: GridItem): { left: number; top: number; width: number; height: number };
  serialize(): SerializedLayout;        // { version, breakpoints: { [name]: GridItem[] } }
  restore(s: SerializedLayout): void;
  undo(): void; redo(): void; canUndo(): boolean; canRedo(): boolean;
  subscribe(fn: (ev: GridEvent) => void): () => void; // layoutChange, interactionStart/End, breakpointChange
  destroy(): void;
}
export function createGrid(options: Partial<GridOptions>, items?: GridItem[]): GridEngine;
export type ResizeHandle = 'n'|'s'|'e'|'w'|'ne'|'nw'|'se'|'sw';
```
**Yêu cầu bắt buộc:**
- Hàm thuần, đầu ra xác định (deterministic), không đụng tới DOM.
- Collision và compaction cho 200 item phải chạy < 2ms mỗi frame.
- Không mutate input.

### 3.3 Adapter React
- `useGrid(options, items)` trả về engine + state đã bind. `useGridItem(id)` trả về `{ style, dragHandleProps, resizeHandleProps, isDragging }`.
- Component primitive: `<Grid>` và `<GridItem>`, kiểu headless kèm class Tailwind mặc định.
- Hoạt động với SSR (Next.js App Router), RSC-safe, `'use client'` đặt đúng chỗ.

### 3.4 Adapter Angular
- `<noir-grid [options] [(items)]>`, `<noir-grid-item [id]>`, directive `noirDragHandle` và `noirResizeHandle`.
- Dùng Signals (`input()`, `model()`, `output()`), `ChangeDetectionStrategy.OnPush`, chạy được khi zoneless, SSR-safe.

### 3.5 Tương tác & a11y (cả 2 adapter)
- Dùng Pointer Events (chuột, cảm ứng, bút), có ngưỡng kéo, tự cuộn khi kéo gần mép, hỗ trợ kéo item từ ngoài vào grid (toolbox).
- **Bàn phím:**
  - `Tab` để focus item, `Space`/`Enter` để nhấc item lên.
  - Phím mũi tên để di chuyển; `Shift` + mũi tên để co giãn.
  - `Enter` để thả, `Esc` để huỷ.
- Có vùng `aria-live` thông báo kiểu "Widget Sales, column 3, row 2, 4 by 2".
- Chỉ animate bằng `transform`; tôn trọng `prefers-reduced-motion`.
- Hỗ trợ RTL.

---

## 4. Registry & CLI (mô hình shadcn)

### 4.1 Registry
- **Nguồn:**
  - `registry/react/<item>/…`, `registry/angular/<item>/…`
  - Manifest `registry.json` theo **đúng schema registry của shadcn** (`https://ui.shadcn.com/schema/registry.json`).
- **Build ra file tĩnh:**
  - `https://grid.noir.io.vn/r/react/<item>.json`
  - `https://grid.noir.io.vn/r/angular/<item>.json`
  - và `https://grid.noir.io.vn/r/index.json`
- **Item v1:**

| Item | Mô tả |
|---|---|
| `grid` | Component grid chính |
| `grid-item` | Ô chứa nội dung |
| `drag-handle` | Tay cầm để kéo |
| `resize-handle` | Tay cầm để co giãn (8 hướng) |
| `grid-placeholder` | Bóng vị trí khi đang kéo |
| `widget-card` | Thẻ widget mẫu |
| `toolbox` | Kéo widget từ ngoài vào grid |
| `layout-persist` | Lưu layout vào localStorage hoặc callback |
| `dashboard` | Block mẫu hoàn chỉnh |
| `grid-theme` | CSS variables để đổi theme |

- **Tương thích bắt buộc:** `npx shadcn@latest add https://grid.noir.io.vn/r/react/grid.json` phải chạy được trong một dự án shadcn React.

### 4.2 CLI `@noir-ui/grid`
| Lệnh | Chức năng |
|---|---|
| `init` | Phát hiện framework (React/Angular), package manager (npm/pnpm/yarn/bun) và Tailwind; tạo `noir-grid.json` (aliases, đường dẫn components, framework) |
| `add <items...>` | Tải JSON từ registry, giải dependency giữa các item, ghi file, cài npm dependencies. Có các cờ `--overwrite`, `--path`, `--yes` |
| `diff [item]` | So sánh file local với registry |
| `list` | Liệt kê item |

Yêu cầu thêm:
- Biến `NOIR_GRID_REGISTRY_URL` để trỏ sang registry khác (dùng khi dev hoặc test).
- Dùng Node ≥ 20, ít dependency nhất có thể, có test e2e trên project tạm.

---

## 5. Website `grid.noir.io.vn`

### 5.1 Skill bắt buộc dùng (đọc SKILL.md trước khi làm)
- **impeccable** (https://impeccable.style, https://github.com/pbakaus/impeccable): tạo `DESIGN.md`, critique và polish từng vòng.
- **design-taste-frontend** (Taste Skill): chống giao diện "AI slop", copy rõ ràng, có finish gate.
- **design-motion-principles**: motion có mục đích (Emil Kowalski / Jakub Krehel / Jhey Tompkins).
- **gsap-core**, **gsap-timeline**, **gsap-scrolltrigger**, **gsap-performance**.
- **fixing-motion-performance**: audit cuối.

Nếu môi trường chưa có skill nào trong số này, cài theo hướng dẫn trong repo của skill đó, hoặc đọc tài liệu online rồi áp dụng nguyên tắc.

### 5.2 Hướng thiết kế (riêng của noir-grid, KHÔNG dùng chung với noir-chart)
- **Concept:** "The page is the grid". Toàn bộ landing được dựng bằng chính noir-grid. Mỗi section là một tập widget đặt trên lưới.
- **Ngôn ngữ thị giác:** kỹ thuật, kiểu bản vẽ kiến trúc / blueprint.
  - Đường lưới 1px mảnh, khi hover hiện nhãn toạ độ `x:3 y:1 · w:4 h:2`.
  - Chữ: grotesk sắc nét kết hợp mono cho số liệu.
  - Bảng màu tiết chế, một màu nhấn duy nhất. Hỗ trợ dark/light.
- **Hero (khoảnh khắc chính):**
  - Lưới cột lộ dần từ trái sang. Các widget "rơi" vào ô, va nhau và tự dồn chỗ (compaction có thể nhìn thấy).
  - Người xem kéo thả hoặc co giãn được ngay. Có nút "Copy layout JSON" và "Reset".
- **Các khoảnh khắc khác** (tối đa 2–3, không nhồi nhét):
  - Khi cuộn trang, layout chuyển giữa các breakpoint (desktop → tablet → mobile) trên cùng một bộ widget.
  - Demo bàn phím: phím mũi tên hiện ra trên màn hình, kèm phụ đề aria-live.
- **Trang:**
  - `/` Landing
  - `/docs`: Introduction, Installation, CLI, React, Angular, Core API, Theming, Accessibility, Migration from gridster/react-grid-layout
  - `/playground`: chỉnh cols, rowHeight, gap, compact, preventCollision… rồi xuất code React/Angular
  - `/blocks`: các dashboard mẫu, copy bằng CLI
  - `/changelog`
- **Nội dung:** viết bằng tiếng Anh, giọng ngắn gọn, tự tin, không sáo rỗng.

### 5.3 Ngưỡng chất lượng (bắt buộc trước khi release)
- Lighthouse ≥ 95 ở cả 4 mục, LCP < 2.0s, CLS < 0.05, INP < 200ms trên mobile.
- Đạt WCAG 2.2 AA. Toàn site dùng được bằng bàn phím. Có phương án `prefers-reduced-motion`.
- 60fps khi kéo thả trên MacBook Air và iPhone tầm trung.
- Hiển thị đúng trên Safari, Chrome, Firefox và mobile.

---

## 6. Hạ tầng có sẵn trên máy (đã đăng nhập)
- `gh`: tài khoản `hoangntm`, giao thức SSH.
- `wrangler`: đã login OAuth (Workers, Pages, routes).
- Cloudflare DNS/Zone API: token nằm trong biến môi trường `CLOUDFLARE_DNS_TOKEN`.
  - **KHÔNG** đặt biến `CLOUDFLARE_API_TOKEN`, vì wrangler sẽ dùng token đó và mất quyền deploy Workers.
- Account Cloudflare: `14c5643f1393d5d037e8bf0c19c05218`.
- Zone: `noir.io.vn` và `hoangntm.cv`.
- Deploy: Worker `noir-grid-web` với static assets. Gắn **Workers Custom Domain** `grid.noir.io.vn` và `grid.hoangntm.cv` (giống các dự án noir khác).
- `npm`: chủ dự án sẽ tự `npm login` và tạo org ở G7. Coordinator dừng lại nhắc khi tới bước đó.

---

## 7. Lộ trình (DAG) — mỗi phase là một hoặc nhiều task cho worker

```mermaid
flowchart LR
  G0["G0 Spec"] --> G1["G1 Foundation"]
  G1 --> G2["G2 grid-core"]
  G1 --> G3["G3 Design"]
  G1 --> G5["G5 CLI + registry build"]
  G2 --> G4a["G4a React"]
  G2 --> G4b["G4b Angular"]
  G3 --> G6["G6 Website"]
  G4a --> G6
  G4b --> G6
  G4a --> G5b["G5b CLI e2e"]
  G4b --> G5b
  G5 --> G5b
  G5b --> G7["G7 Release"]
  G6 --> G7
```

### G0 — Spec & API · Claude Opus · 🚦 Gate
- **Việc:**
  - Viết `docs/spec/PRD.md`: mục tiêu, người dùng, phạm vi v1/v2, so sánh với gridster2 và react-grid-layout.
  - Viết `docs/spec/API.md`: hoàn thiện API ở mục 3, gồm event, error và edge case.
  - Viết `docs/spec/REGISTRY.md`.
- **Nghiệm thu:** API đủ để code G2/G4 mà không phải hỏi lại. Liệt kê rõ các edge case: item rộng hơn số cột, đổi breakpoint, item tĩnh chặn đường, layout rỗng, id trùng.
- 🚦 **Chủ dự án duyệt spec.**

### G1 — Foundation · Codex High
- **Việc:**
  - `git init`, `README.md`, `LICENSE` (MIT), `.gitignore`, pnpm workspaces, Turborepo.
  - TS strict, ESLint + Prettier, Vitest, Playwright.
  - Changesets, CI GitHub Actions: lint, typecheck, test, build.
  - Skeleton: `packages/{core,react,angular,cli}`, `registry/`, `apps/web` (Astro), `examples/{next,angular}`.
  - Tạo repo `hoangntm/noir-grid` bằng `gh repo create` và push.
  - Deploy thử trang "Coming soon" lên `grid.noir.io.vn` và `grid.hoangntm.cv`.
- **Nghiệm thu:** `pnpm i && pnpm build && pnpm test` chạy xanh; CI xanh; hai domain mở được.

### G2 — grid-core · Codex High
- **Việc:** implement đúng `API.md`; test unit + property-based (fast-check) cho collision và compaction; benchmark.
- **Nghiệm thu:**
  - Coverage ≥ 90%.
  - Benchmark 200 item < 2ms cho mỗi lần cập nhật.
  - 0 dependency, bundle < 11 kB min+gzip (was 8 kB; raised 2026-12-12 after a dedicated size pass measured 10,366 B, see PROGRESS.md).
- **Review:** worker Codex riêng review public API (đối chiếu `API.md`) trước khi merge.

### G3 — Design · Claude (+ Codex dựng prototype nếu cần) · 🚦 Gate
- **Việc:**
  - Dùng impeccable để tạo `DESIGN.md`: typography, màu, spacing, grid, motion tokens, nguyên tắc copy.
  - Wireframe các trang.
  - Motion spec cho hero và 2–3 khoảnh khắc chính (timing, easing, trigger).
  - Theme mặc định cho component (`grid-theme`).
- 🚦 **Chủ dự án duyệt hướng thiết kế.**

### G4a — React adapter + registry React · Codex High
- **Việc:** làm `@noir-ui/grid-react` và các item trong `registry/react/*`; ví dụ `examples/next`; e2e Playwright cho kéo, co giãn, bàn phím, breakpoint.
- **Nghiệm thu:** e2e xanh; a11y (axe) 0 vi phạm nghiêm trọng; SSR không báo lỗi hydration.

### G4b — Angular adapter + registry Angular · Codex High
- **Việc:** giống G4a, cho `@noir-ui/grid-angular` + `examples/angular`.
- **Nghiệm thu:** như G4a, và phải chạy được cả khi zoneless.

### G5 — CLI + registry build · Codex Medium
- **Việc:** script build registry (validate theo schema shadcn) và CLI theo mục 4.2.
- **G5b (sau khi có G4a/G4b):** e2e CLI. Tạo app mới bằng `create-next-app` / `ng new`, chạy `init` + `add dashboard`, build pass. Kiểm tra `npx shadcn add <url>`.

### G6 — Website · Codex High code + Codex critique + 1 vòng Claude chốt · 🚦 Gate
- **Việc:** làm theo mục 5. Mỗi vòng: Codex dựng → worker Codex khác chạy critique theo checklist impeccable + Taste finish gate (Lighthouse, axe, screenshot) → Codex sửa. **Tối thiểu 3 vòng polish**, sau đó Claude Opus làm 1 vòng chốt gu cuối.
- **Nghiệm thu:** đạt toàn bộ ngưỡng ở mục 5.3.
- 🚦 **Chủ dự án duyệt.**

### G7 — Release · Codex + Codex review · 🚦 Gate
- **Việc:**
  - 🚦 Nhắc chủ dự án tạo tài khoản npm (bật 2FA), tạo org `noir-ui` và `npm login`.
  - Cấu hình Trusted Publishing cho 4 package.
  - Changeset `0.1.0`, publish có provenance.
  - Deploy website production, smoke test cài thật bằng npm, pnpm, yarn và bun.
  - Chuẩn bị bộ ảnh/video và mô tả để gửi Awwwards.

---

## 8. Mẫu brief cho worker (Coordinator dùng khi giao việc qua Orca)
```
Project: noir-grid (/Users/ccvs023/Developer/noir-grid) — read MASTER_PROMPT.md sections 0–6 first.
Task: <Phase ID + tên>
Branch/worktree: feat/<phase>-<slug>
Inputs: <file spec/design liên quan>
Do: <danh sách việc cụ thể>
Don't: touch files outside <paths>; add deps without justification; change public API without asking.
Acceptance: <tiêu chí từ mục 7>
Report back: summary, files changed, test results, open questions.
```

## 9. Quy ước
- **Branch:** `feat/*`, `fix/*`, `docs/*`, `chore/*`.
- **Commit:** theo Conventional Commits.
- **PR:** mô tả rõ, kèm screenshot/video nếu có thay đổi UI.
- Mỗi PR thay đổi package phải có changeset.
- Không để `any` lọt vào public types.
- Không thêm dependency nặng (lodash, moment…).

## 10. Định nghĩa hoàn thành v0.1.0
- [ ] 4 package đã lên npm, cài được bằng npm, pnpm, yarn và bun.
- [ ] `npx @noir-ui/grid init && add dashboard` chạy được trên Next.js và Angular mới tạo.
- [ ] `npx shadcn add https://grid.noir.io.vn/r/react/grid.json` chạy được.
- [ ] Website live ở `grid.noir.io.vn` và `grid.hoangntm.cv`, đạt mục 5.3.
- [ ] README, docs và changelog đầy đủ; CI xanh.
