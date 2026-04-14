---
name: 'Angular 21 — ArpaBox Cockpit'
description: 'Angular 21 conventions and patterns for the Cockpit frontend'
applyTo: 'cockpit/frontend/**'
---

# Angular 21 — Cockpit Conventions

> **Version**: Angular 21.x (v21.2.8 current stable, released 2025-11-20)
> **Docs**: https://angular.dev — NEVER reference angular.io (legacy, redirects)
> **LLM context**: https://angular.dev/assets/context/best-practices.md

## Critical: What Changed in Angular 20+ / 21

### Standalone is the default
- Components, directives, pipes are standalone by default since v20.
- **NEVER** set `standalone: true` in decorators — it is redundant.
- **NEVER** create `NgModules` for new code. NgModules exist only for legacy/ecosystem compat.

### Signal-first reactivity
All new code must use Signals. The full stable API:
```ts
import {
  signal,        // writable state
  computed,      // derived read-only state
  linkedSignal,  // writable state linked to another signal
  effect,        // side effects (outside template use)
  afterRenderEffect, // side effects that need DOM
  untracked,     // read signals without tracking
  isSignal,      // type guard
} from '@angular/core';
```

### resource() and httpResource() (experimental)
```ts
import { resource } from '@angular/core';
import { httpResource } from '@angular/common/http';

// Generic async data
const userResource = resource({
  params: () => ({ id: userId() }),
  loader: ({ params, abortSignal }) => fetch(`/api/users/${params.id}`, { signal: abortSignal }),
});

// HTTP-specific (uses HttpClient + interceptors)
const data = httpResource(() => `/api/endpoint/${id()}`);
```
- `resource()` is **experimental** — API may change.
- Status signals: `value()`, `hasValue()`, `error()`, `isLoading()`, `status()`.
- Statuses: `'idle'`, `'loading'`, `'reloading'`, `'resolved'`, `'error'`, `'local'`.
- Supports `reload()`, `set()`, `update()`, `snapshot`, `resourceFromSnapshots()`.

### linkedSignal()
Writable signal that resets when its source changes:
```ts
selectedOption = linkedSignal(() => this.options()[0]);
// Or with previous value preservation:
selectedOption = linkedSignal<ShippingMethod[], ShippingMethod>({
  source: this.options,
  computation: (newOpts, previous) =>
    newOpts.find(o => o.id === previous?.value.id) ?? newOpts[0],
});
```

### Signal Forms (experimental, new in v21)
```ts
import { signal } from '@angular/core';
import { form, FormField, required, email } from '@angular/forms/signals';

interface LoginData { email: string; password: string; }

loginModel = signal<LoginData>({ email: '', password: '' });
loginForm = form(this.loginModel, (schema) => {
  required(schema.email, { message: 'Email is required' });
  email(schema.email);
});
```
Template:
```html
<input type="email" [formField]="loginForm.email" />
<input type="password" [formField]="loginForm.password" />
{{ loginForm.email().value() }}
{{ loginForm.email().valid() }}
{{ loginForm.email().errors() }}
```
- **Experimental** — use for new forms, but be aware the API may change.
- Field state signals: `value()`, `valid()`, `touched()`, `dirty()`, `disabled()`, `readonly()`, `pending()`, `errors()`.

### Angular Aria (new in v21)
New accessibility package. Check https://angular.dev/guide/angular-aria for details.

### Angular MCP Server (new in v21)
CLI-integrated MCP server for AI-assisted development. See https://angular.dev/ai/mcp.

---

## Component Patterns

### Anatomy
```ts
@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, SomeChildComponent],
  host: {
    'class': 'block',
    '[class.loading]': 'isLoading()',
  },
})
export class DashboardComponent {
  // Signal-based inputs (preferred)
  title = input<string>('Dashboard');
  platformId = input.required<string>();

  // Model input (two-way binding)
  selectedTab = model<string>('overview');

  // Outputs
  tabChanged = output<string>();

  // Local state
  isLoading = signal(false);

  // Derived state
  headerText = computed(() => `${this.title()} — ${this.platformId()}`);

  // DI
  private router = inject(Router);
  private http = inject(HttpClient);
}
```

### Rules
- **ALWAYS** use `ChangeDetectionStrategy.OnPush`.
- **ALWAYS** use `input()` / `input.required()` functions, NOT `@Input()` decorator.
- **ALWAYS** use `output()` function, NOT `@Output()` decorator.
- **ALWAYS** use `model()` for two-way binding, NOT banana-in-a-box with EventEmitter.
- **ALWAYS** use `inject()` function, NOT constructor injection.
- **ALWAYS** use `host: {}` object for host bindings, NOT `@HostBinding` / `@HostListener`.
- **NEVER** set `standalone: true` — it is the default.
- Prefer inline templates for small components (< 15 lines of HTML).
- Use `templateUrl` / `styleUrl` for anything larger.

---

## Template Syntax

### Control Flow (built-in, NOT directives)
```html
<!-- Conditional -->
@if (user(); as u) {
  <h1>{{ u.name }}</h1>
} @else {
  <p>Loading...</p>
}

<!-- Loop -->
@for (item of items(); track item.id) {
  <app-card [data]="item" />
} @empty {
  <p>No items found.</p>
}

<!-- Switch -->
@switch (status()) {
  @case ('loading') { <spinner /> }
  @case ('error') { <error-banner /> }
  @default { <content /> }
}

<!-- Lazy loading -->
@defer (on viewport) {
  <heavy-chart [data]="chartData()" />
} @placeholder {
  <div class="skeleton"></div>
} @loading (minimum 300ms) {
  <spinner />
}
```

### Forbidden legacy syntax
- **NEVER** use `*ngIf`, `*ngFor`, `*ngSwitch` — use `@if`, `@for`, `@switch`.
- **NEVER** use `[ngClass]` — use `[class.name]` bindings.
- **NEVER** use `[ngStyle]` — use `[style.prop]` bindings.
- **NEVER** import `CommonModule` just for directives — the built-in control flow needs no imports.

---

## State Management

### Local state → `signal()`
```ts
count = signal(0);
increment() { this.count.update(v => v + 1); }
```

### Derived state → `computed()`
```ts
doubled = computed(() => this.count() * 2);
```

### Dependent writable state → `linkedSignal()`
```ts
// Resets to first option when options change, but user can override
selected = linkedSignal(() => this.options()[0]);
```

### Async data → `resource()` / `httpResource()`
```ts
users = httpResource<User[]>(() => `/api/users?page=${this.page()}`);
// Access: users.value(), users.isLoading(), users.error()
```

### Cross-component/global state → NgRx Signal Store
```ts
export const PlatformStore = signalStore(
  { providedIn: 'root' },
  withState({ platforms: [] as Platform[], activePlatform: null as string | null }),
  withComputed(({ platforms }) => ({
    activePlatforms: computed(() => platforms().filter(p => p.connected)),
  })),
  withMethods(({ ... }) => ({ ... })),
);
```

### Rules
- **NEVER** use `mutate` on signals — use `set` or `update`.
- Prefer signals over BehaviorSubject/Observable for new code.
- Use RxJS only for event streams (WebSocket, complex async orchestration).
- Keep state transformations pure.

---

## Services and DI

```ts
@Injectable({ providedIn: 'root' })
export class WebSocketService {
  private ws = inject(/* ... */);
}
```

- **ALWAYS** use `inject()` function, NOT constructor injection.
- Use `providedIn: 'root'` for singleton services.
- Use `providedIn: 'any'` sparingly (per-lazy-route instances).
- Design services around a single responsibility.

---

## Routing

```ts
// app.routes.ts
export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'dashboard', loadComponent: () => import('./dashboard/dashboard.component').then(m => m.DashboardComponent) },
  { path: 'platforms/:id', loadChildren: () => import('./platforms/platform.routes').then(m => m.PLATFORM_ROUTES) },
];
```

- **ALWAYS** use lazy loading with `loadComponent` / `loadChildren`.
- Feature routes in separate `*.routes.ts` files.
- Use functional guards and resolvers.

---

## HTTP

```ts
// Prefer httpResource for simple GET requests:
data = httpResource<MyData>(() => `/api/data/${this.id()}`);

// Use HttpClient + inject() for mutations:
private http = inject(HttpClient);

save(payload: MyData) {
  return this.http.post<MyData>('/api/data', payload);
}
```

- **ALWAYS** provide `HttpClient` via `provideHttpClient(withInterceptorsFromDi())`.
- Use `httpResource()` for reactive GET requests (replaces manual subscribe patterns).
- Use `HttpClient` directly for POST/PUT/DELETE.
- Use functional interceptors.

---

## Images

- **ALWAYS** use `NgOptimizedImage` for static images.
- Does NOT work for inline base64 images.

---

## Accessibility

- MUST pass all AXE checks.
- MUST follow WCAG AA minimums (focus management, color contrast, ARIA attributes).
- Use Angular Aria package where applicable (v21 new).

---

## Build & Tooling

- **Build**: esbuild + Vite (default since v17, mandatory).
- **CLI**: `ng` commands, Angular CLI v21.
- **Package manager**: npm (align with project).
- **Testing**: Vitest or Karma (prefer Vitest for new projects).
- **Linting**: ESLint with `@angular-eslint`.

### Useful CLI commands
```bash
ng new cockpit-frontend --style=scss --routing --ssr=false
ng generate component features/dashboard --flat
ng generate service core/services/websocket
ng serve --port 4200
ng build --configuration=production
```

---

## Project Structure (Cockpit Frontend)

```
cockpit/frontend/src/
├── app/
│   ├── app.component.ts          # Root component
│   ├── app.config.ts             # provideRouter, provideHttpClient, etc.
│   ├── app.routes.ts             # Top-level routes
│   ├── core/                     # Singleton services, guards, interceptors
│   │   ├── services/
│   │   ├── guards/
│   │   └── interceptors/
│   ├── shared/                   # Reusable components, pipes, directives
│   │   ├── components/
│   │   ├── pipes/
│   │   └── directives/
│   └── features/                 # Feature modules (lazy-loaded)
│       ├── dashboard/
│       ├── platforms/
│       ├── chart/
│       ├── backtest/
│       ├── logs/
│       └── config/
├── assets/
├── environments/
├── styles/
│   ├── _variables.scss
│   └── _theme.scss
└── index.html
```

---

## Deprecated / Forbidden Patterns — Do NOT Use

| ❌ Deprecated | ✅ Use Instead |
|---|---|
| `NgModules` / `@NgModule` | Standalone components + `app.config.ts` |
| `standalone: true` in decorator | Omit it (default since v20) |
| `@Input()` decorator | `input()` / `input.required()` function |
| `@Output()` decorator | `output()` function |
| `@HostBinding` / `@HostListener` | `host: {}` in decorator |
| `*ngIf` / `*ngFor` / `*ngSwitch` | `@if` / `@for` / `@switch` |
| `[ngClass]` / `[ngStyle]` | `[class.x]` / `[style.x]` bindings |
| Constructor injection | `inject()` function |
| `BehaviorSubject` for state | `signal()` / `computed()` |
| `ReactiveForms` / `FormControl` | Signal Forms (`form()` + `[formField]`) for new code |
| `angular.io` docs | `angular.dev` docs |
| Karma tests (legacy) | Vitest (preferred for new) |
| Webpack builder | esbuild + Vite (default) |

---

## References

- Angular docs: https://angular.dev
- Signals guide: https://angular.dev/guide/signals
- linkedSignal: https://angular.dev/guide/signals/linked-signal
- resource: https://angular.dev/guide/signals/resource
- Signal Forms: https://angular.dev/essentials/signal-forms
- Templates: https://angular.dev/essentials/templates
- Components inputs: https://angular.dev/guide/components/inputs
- Angular Aria: https://angular.dev/guide/angular-aria
- AI / LLM setup: https://angular.dev/ai/develop-with-ai
- Best practices (LLM): https://angular.dev/assets/context/best-practices.md
- Angular MCP: https://angular.dev/ai/mcp
- Style guide: https://angular.dev/style-guide
