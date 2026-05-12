# Learn Angular From This Project

This guide explains the Angular side of the Inventory App. Read it while looking at `ui/src/main.ts`.

## What This UI Does

The Angular app:

1. Loads inventory items from the API.
2. Shows totals for item count, unit count, and inventory value.
3. Lets the user create a new item.
4. Lets the user edit an existing item.
5. Lets the user delete an item.
6. Refreshes the table after each change.

## Important Angular Concepts Used

### Standalone Component

The app uses a standalone component instead of an Angular module.

```ts
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [ReactiveFormsModule, CurrencyPipe, DatePipe],
  template: `...`
})
class AppComponent {}
```

Why this matters:

- No `AppModule` is needed.
- Dependencies are imported directly into the component.
- This is the modern Angular style.

## Bootstrapping The App

At the bottom of `ui/src/main.ts`:

```ts
bootstrapApplication(AppComponent, {
  providers: [provideHttpClient()]
});
```

This tells Angular:

- Start the app with `AppComponent`.
- Make `HttpClient` available for API calls.

## Data Model

The UI defines the shape of an inventory item:

```ts
interface InventoryItem {
  id: number;
  name: string;
  sku: string;
  quantity: number;
  price: number;
  location: string | null;
  created_at?: string;
  updated_at?: string;
}
```

This is useful because TypeScript can warn you when you use the wrong field name or type.

## Signals

Signals store reactive UI state.

```ts
readonly items = signal<InventoryItem[]>([]);
readonly loading = signal(false);
readonly saving = signal(false);
readonly error = signal('');
readonly editingId = signal<number | null>(null);
```

Think of a signal as a value Angular watches. When the value changes, Angular updates the template.

Read a signal:

```ts
this.items()
```

Write a signal:

```ts
this.items.set(items)
```

## Computed Signals

Computed signals calculate values from other signals.

```ts
readonly totalItems = computed(() => this.items().length);
readonly totalUnits = computed(() => this.items().reduce((sum, item) => sum + item.quantity, 0));
readonly totalValue = computed(() => this.items().reduce((sum, item) => sum + item.quantity * item.price, 0));
```

When `items` changes, these values update automatically.

## Reactive Forms

The form is created in TypeScript:

```ts
readonly form = this.fb.nonNullable.group({
  name: ['', [Validators.required, Validators.maxLength(160)]],
  sku: ['', [Validators.required, Validators.maxLength(80)]],
  quantity: [0, [Validators.required, Validators.min(0)]],
  price: [0, [Validators.required, Validators.min(0)]],
  location: ['', [Validators.maxLength(120)]]
});
```

The template connects inputs to the form:

```html
<input formControlName="name">
```

Why reactive forms are useful:

- Validation rules live in code.
- The whole form can be read at once.
- You can reset, patch, or validate programmatically.

## Loading Items

```ts
loadItems(): void {
  this.loading.set(true);
  this.error.set('');

  this.http.get<InventoryItem[]>(`${API_URL}/items`)
    .pipe(finalize(() => this.loading.set(false)))
    .subscribe({
      next: (items) => this.items.set(items),
      error: () => this.error.set('Could not load inventory.')
    });
}
```

Flow:

1. Set loading to `true`.
2. Clear old error.
3. Send `GET /items`.
4. Put response into the `items` signal.
5. Set loading back to `false`.

`finalize` always runs, whether the request succeeds or fails.

## Create And Update Share One Function

`saveItem()` decides whether to create or update based on `editingId`.

```ts
const request = this.editingId()
  ? this.http.put<InventoryItem>(`${API_URL}/items/${this.editingId()}`, payload)
  : this.http.post<InventoryItem>(`${API_URL}/items`, payload);
```

If `editingId` has a value, update.

If `editingId` is `null`, create.

## Edit Flow

```ts
editItem(item: InventoryItem): void {
  this.editingId.set(item.id);
  this.form.setValue({
    name: item.name,
    sku: item.sku,
    quantity: item.quantity,
    price: item.price,
    location: item.location || ''
  });
}
```

When the user clicks `Edit`:

1. Store the selected item id.
2. Fill the form with item data.
3. Template changes the submit button text to `Update item`.

## Delete Flow

```ts
deleteItem(item: InventoryItem): void {
  this.error.set('');
  this.http.delete<void>(`${API_URL}/items/${item.id}`).subscribe({
    next: () => this.loadItems(),
    error: () => this.error.set('Could not delete item.')
  });
}
```

After delete succeeds, the app reloads the list.

## Template Control Flow

Angular template uses modern control flow:

```html
@if (items().length === 0 && !loading()) {
  <div class="empty">No inventory yet.</div>
} @else {
  ...
}
```

Looping:

```html
@for (item of items(); track item.id) {
  <tr>...</tr>
}
```

`track item.id` helps Angular update rows efficiently.

## Pipes

The template uses pipes for formatting:

```html
{{ item.price | currency }}
{{ item.updated_at | date:'short' }}
```

Pipes convert raw values into user-friendly display text.

## Exercises

1. Add a search box that filters items by name or SKU.
2. Add a confirmation prompt before delete.
3. Show field validation messages under each input.
4. Add a low-stock visual state when `quantity < 5`.
5. Move API logic into an `InventoryService`.
6. Split the large component into smaller components.
7. Add pagination or sorting to the table.
8. Add a category field to the form and API.

## Suggested Refactor Path

Start simple:

```text
main.ts
```

Then grow into:

```text
src/app
|-- app.component.ts
|-- inventory.service.ts
|-- inventory.model.ts
|-- item-form.component.ts
`-- item-table.component.ts
```

This teaches a real Angular pattern: keep components focused and move API logic into services.
