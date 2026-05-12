import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';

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

type ItemFormValue = Omit<InventoryItem, 'id' | 'created_at' | 'updated_at'>;

const API_URL = 'http://localhost:3000';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [ReactiveFormsModule, CurrencyPipe, DatePipe],
  template: `
    <main class="app-shell">
      <section class="toolbar">
        <div>
          <p class="eyebrow">Inventory</p>
          <h1>Stock Control</h1>
        </div>

        <div class="summary">
          <div>
            <span>{{ totalItems() }}</span>
            <small>Items</small>
          </div>
          <div>
            <span>{{ totalUnits() }}</span>
            <small>Units</small>
          </div>
          <div>
            <span>{{ totalValue() | currency }}</span>
            <small>Value</small>
          </div>
        </div>
      </section>

      <section class="workspace">
        <form class="panel" [formGroup]="form" (ngSubmit)="saveItem()">
          <div class="panel-header">
            <h2>{{ editingId() ? 'Edit item' : 'Add item' }}</h2>
            @if (editingId()) {
              <button type="button" class="ghost" (click)="resetForm()">Cancel</button>
            }
          </div>

          <label>
            Name
            <input formControlName="name" placeholder="Wireless mouse">
          </label>

          <label>
            SKU
            <input formControlName="sku" placeholder="WM-001">
          </label>

          <div class="form-row">
            <label>
              Quantity
              <input type="number" min="0" formControlName="quantity">
            </label>

            <label>
              Price
              <input type="number" min="0" step="0.01" formControlName="price">
            </label>
          </div>

          <label>
            Location
            <input formControlName="location" placeholder="Main shelf">
          </label>

          @if (error()) {
            <p class="error">{{ error() }}</p>
          }

          <button class="primary" type="submit" [disabled]="form.invalid || saving()">
            {{ saving() ? 'Saving...' : editingId() ? 'Update item' : 'Create item' }}
          </button>
        </form>

        <section class="table-panel">
          <div class="panel-header">
            <h2>Items</h2>
            <button type="button" class="ghost" (click)="loadItems()" [disabled]="loading()">
              {{ loading() ? 'Refreshing...' : 'Refresh' }}
            </button>
          </div>

          @if (items().length === 0 && !loading()) {
            <div class="empty">No inventory yet.</div>
          } @else {
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>SKU</th>
                    <th>Qty</th>
                    <th>Price</th>
                    <th>Location</th>
                    <th>Updated</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of items(); track item.id) {
                    <tr>
                      <td>{{ item.name }}</td>
                      <td>{{ item.sku }}</td>
                      <td>{{ item.quantity }}</td>
                      <td>{{ item.price | currency }}</td>
                      <td>{{ item.location || '-' }}</td>
                      <td>{{ item.updated_at | date:'short' }}</td>
                      <td class="actions">
                        <button type="button" class="ghost" (click)="editItem(item)">Edit</button>
                        <button type="button" class="danger" (click)="deleteItem(item)">Delete</button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      </section>
    </main>
  `
})
class AppComponent {
  private readonly http = inject(HttpClient);
  private readonly fb = inject(FormBuilder);

  readonly items = signal<InventoryItem[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly editingId = signal<number | null>(null);

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(160)]],
    sku: ['', [Validators.required, Validators.maxLength(80)]],
    quantity: [0, [Validators.required, Validators.min(0)]],
    price: [0, [Validators.required, Validators.min(0)]],
    location: ['', [Validators.maxLength(120)]]
  });

  readonly totalItems = computed(() => this.items().length);
  readonly totalUnits = computed(() => this.items().reduce((sum, item) => sum + item.quantity, 0));
  readonly totalValue = computed(() => this.items().reduce((sum, item) => sum + item.quantity * item.price, 0));

  constructor() {
    this.loadItems();
  }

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

  saveItem(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    this.error.set('');

    const payload = this.form.getRawValue();
    const request = this.editingId()
      ? this.http.put<InventoryItem>(`${API_URL}/items/${this.editingId()}`, payload)
      : this.http.post<InventoryItem>(`${API_URL}/items`, payload);

    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.resetForm();
        this.loadItems();
      },
      error: (response) => {
        this.error.set(response?.error?.message || 'Could not save item.');
      }
    });
  }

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

  deleteItem(item: InventoryItem): void {
    this.error.set('');
    this.http.delete<void>(`${API_URL}/items/${item.id}`).subscribe({
      next: () => this.loadItems(),
      error: () => this.error.set('Could not delete item.')
    });
  }

  resetForm(): void {
    this.editingId.set(null);
    this.form.reset({
      name: '',
      sku: '',
      quantity: 0,
      price: 0,
      location: ''
    });
  }
}

bootstrapApplication(AppComponent, {
  providers: [provideHttpClient()]
}).catch((error) => console.error(error));
