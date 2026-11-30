import { MatTableModule } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { OpsSearch } from '../../core/ui/ops-search';
import { MatMenuModule } from '@angular/material/menu';
import { CommonModule, TitleCasePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import {
  OpscendIconComponent,
  PackageIcon,
  AlertTriangleIcon,
  SlidersHorizontalIcon,
  MoreHorizontalIcon,
  PlusCircleIcon,
  SettingsIcon,
  PackagePlusIcon,
  ExternalLinkIcon,
  PrinterIcon,
} from '../../core/ui/opscend-icon/index';

import { DocumentsService } from '../../core/documents/documents.service';
import { InventoryStore } from '../../core/inventory/inventory.store';
import { InventoryBalance } from '../../core/inventory/inventory.model';
import { PurchaseOrderStore } from '../../core/purchase-orders/purchase-orders.store';

import { TablePagination } from '../../shared/table-pagination/table-pagination';
import { TablePaginationStateService } from '../../shared/table-pagination/table-pagination-state.service';

type InventoryView = 'all' | 'low' | 'out' | 'available';

@Component({
  selector: 'app-inventory',
  standalone: true,
  imports: [MatTableModule, MatButtonModule, OpsSearch, MatMenuModule, CommonModule, FormsModule, RouterLink, TitleCasePipe, OpscendIconComponent, TablePagination],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './inventory.html',
  styleUrl: './inventory.scss',
})
export class Inventory implements OnInit {
  readonly catalogColumns = ['labels', 'product', 'location', 'stock', 'available', 'reorder', 'status', 'actions'];
  readonly tablePagination = inject(TablePaginationStateService);
  private readonly inventoryStore = inject(InventoryStore);
  private readonly documents = inject(DocumentsService);
  readonly pdfDownloading = signal(false);
  async downloadInventoryReport(): Promise<void> {
    if (this.pdfDownloading()) return;
    this.pdfDownloading.set(true);
    try { await this.documents.report('inventory'); }
    catch { window.alert('Unable to download inventory report.'); }
    finally { this.pdfDownloading.set(false); }
  }

  async printInventoryLabel(balance: InventoryBalance): Promise<void> {
    this.closeActionMenu();
    if (!balance.product) return;
    try { await this.documents.previewLabel('product', balance.productId); }
    catch { window.alert('Unable to generate the inventory label.'); }
  }

  readonly selectedLabelProductIds = signal<string[]>([]);
  readonly labelBatchBusy = signal(false);
  isLabelSelected(productId: string): boolean { return this.selectedLabelProductIds().includes(productId); }
  toggleLabelSelection(productId: string, selected: boolean): void {
    this.selectedLabelProductIds.update(ids => selected ? (ids.includes(productId) ? ids : [...ids, productId]) : ids.filter(id => id !== productId));
  }
  selectVisibleLabelProducts(): void {
    const ids = [...new Set(this.filteredBalances().map(balance => balance.productId))].slice(0, 40);
    this.selectedLabelProductIds.set(ids);
  }
  async printSelectedLabels(): Promise<void> {
    const ids = this.selectedLabelProductIds();
    if (!ids.length || this.labelBatchBusy()) return;
    this.labelBatchBusy.set(true);
    try { await this.documents.previewProductLabelBatch(ids); }
    catch { window.alert('Unable to create the selected inventory labels.'); }
    finally { this.labelBatchBusy.set(false); }
  }

  private readonly purchaseOrderStore = inject(PurchaseOrderStore);
  private readonly router = inject(Router);

  readonly packageIcon = PackageIcon;
  readonly alertTriangleIcon = AlertTriangleIcon;
  readonly slidersIcon = SlidersHorizontalIcon;
  readonly moreHorizontalIcon = MoreHorizontalIcon;
  readonly plusCircleIcon = PlusCircleIcon;
  readonly settingsIcon = SettingsIcon;
  readonly packagePlusIcon = PackagePlusIcon;
  readonly externalLinkIcon = ExternalLinkIcon;
  readonly printerIcon = PrinterIcon;

  readonly activeView = signal<InventoryView>('all');
  readonly searchTerm = signal('');
  readonly creatingPoForProductId = signal<string | null>(null);
  readonly openActionMenuForBalanceId = signal<string | null>(null);
  readonly actionMenuPosition = signal<{ top: number; right: number } | null>(null);

  readonly adjustOpen = signal(false);
  readonly reorderOpen = signal(false);
  readonly selectedBalance = signal<InventoryBalance | null>(null);

  readonly adjustQuantity = signal<number | null>(null);
  readonly adjustReason = signal('');
  readonly adjustNotes = signal('');

  readonly reorderPointQty = signal<number | null>(null);
  readonly reorderQty = signal<number | null>(null);

  readonly loading = this.inventoryStore.balancesLoading;
  readonly loadingMore = this.inventoryStore.balancesLoadingMore;
  readonly error = this.inventoryStore.balancesError;
  readonly nextCursor = this.inventoryStore.balancesNextCursor;
  readonly saving = this.inventoryStore.selectedBalanceSaving;

  readonly balances = this.inventoryStore.balances;

  readonly counts = computed(() => {
    const balances = this.balances();

    return {
      all: balances.length,
      low: balances.filter((balance) => this.isLowStock(balance)).length,
      out: balances.filter((balance) => balance.onHandQty <= 0).length,
      available: balances.filter((balance) => balance.availableQty > 0).length,
    };
  });

  readonly filteredBalances = computed(() => {
    const search = this.searchTerm().trim().toLowerCase();
    const view = this.activeView();

    return this.balances().filter((balance) => {
      if (view === 'low' && !this.isLowStock(balance)) return false;
      if (view === 'out' && balance.onHandQty > 0) return false;
      if (view === 'available' && balance.availableQty <= 0) return false;

      if (!search) return true;

      return [
        balance.id,
        balance.productId,
        balance.product?.name,
        balance.product?.sku,
        balance.product?.status,
        balance.location?.name,
        balance.location?.type,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(search));
    });
  });

  readonly pagedBalances = computed(() => this.tablePagination.slice('inventory', this.filteredBalances()));

  readonly totals = computed(() => {
    const balances = this.filteredBalances();

    return {
      onHand: balances.reduce((sum, balance) => sum + balance.onHandQty, 0),
      reserved: balances.reduce((sum, balance) => sum + balance.reservedQty, 0),
      available: balances.reduce((sum, balance) => sum + balance.availableQty, 0),
      onOrder: balances.reduce((sum, balance) => sum + balance.onOrderQty, 0),
    };
  });

  async ngOnInit(): Promise<void> {
    await this.inventoryStore.loadBalances();
  }

  async refresh(): Promise<void> {
    await this.inventoryStore.refreshBalances();
  }

  async loadMore(): Promise<void> {
    await this.inventoryStore.loadMoreBalances();
  }

  setView(view: InventoryView): void {
    this.activeView.set(view);
  }

  setSearchTerm(value: string): void {
    this.searchTerm.set(value);
  }

  formatMoney(cents: number | null | undefined): string {
    if (cents == null) return '—';

    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(cents / 100);
  }

  isLowStock(balance: InventoryBalance): boolean {
    if (balance.reorderPointQty == null) return false;
    return balance.onHandQty <= balance.reorderPointQty;
  }

  inventoryTone(balance: InventoryBalance): 'out' | 'low' | 'healthy' {
    if (balance.onHandQty <= 0) return 'out';
    if (this.isLowStock(balance)) return 'low';
    return 'healthy';
  }

  inventoryLabel(balance: InventoryBalance): string {
    const tone = this.inventoryTone(balance);

    if (tone === 'out') return 'Out of Stock';
    if (tone === 'low') return 'Low Stock';
    return 'Healthy';
  }

  openAdjust(balance: InventoryBalance): void {
    this.selectedBalance.set(balance);
    this.adjustQuantity.set(null);
    this.adjustReason.set('');
    this.adjustNotes.set('');
    this.adjustOpen.set(true);
  }

  closeAdjust(): void {
    this.adjustOpen.set(false);
    this.selectedBalance.set(null);
    this.adjustQuantity.set(null);
    this.adjustReason.set('');
    this.adjustNotes.set('');
  }

  async submitAdjust(): Promise<void> {
    const balance = this.selectedBalance();
    const quantityDelta = Number(this.adjustQuantity());

    if (!balance || !Number.isFinite(quantityDelta) || quantityDelta === 0) return;

    const updated = await this.inventoryStore.adjustProductStock(balance.productId, {
      locationId: balance.locationId,
      quantityDelta,
      reason: this.adjustReason().trim() || null,
      notes: this.adjustNotes().trim() || null,
    });

    if (!updated) return;

    this.closeAdjust();
  }

  openReorder(balance: InventoryBalance): void {
    this.selectedBalance.set(balance);
    this.reorderPointQty.set(balance.reorderPointQty);
    this.reorderQty.set(balance.reorderQty);
    this.reorderOpen.set(true);
  }

  closeReorder(): void {
    this.reorderOpen.set(false);
    this.selectedBalance.set(null);
    this.reorderPointQty.set(null);
    this.reorderQty.set(null);
  }

  toggleActionMenu(balanceId: string, event: MouseEvent): void {
    event.stopPropagation();

    const current = this.openActionMenuForBalanceId();

    if (current === balanceId) {
      this.closeActionMenu();
      return;
    }

    const button = event.currentTarget as HTMLElement;
    const rect = button.getBoundingClientRect();

    this.actionMenuPosition.set({
      top: rect.bottom + 6,
      right: window.innerWidth - rect.right,
    });

    this.openActionMenuForBalanceId.set(balanceId);
  }

  closeActionMenu(): void {
    this.openActionMenuForBalanceId.set(null);
    this.actionMenuPosition.set(null);
  }

  onPageScroll(): void {
    this.closeActionMenu();
  }

  openAdjustFromMenu(balance: InventoryBalance): void {
    this.closeActionMenu();
    this.openAdjust(balance);
  }

  openReorderFromMenu(balance: InventoryBalance): void {
    this.closeActionMenu();
    this.openReorder(balance);
  }

  async createPurchaseOrderFromMenu(balance: InventoryBalance): Promise<void> {
    this.closeActionMenu();
    await this.createPurchaseOrderFromInventory(balance);
  }

  async submitReorder(): Promise<void> {
    const balance = this.selectedBalance();
    if (!balance) return;

    const updated = await this.inventoryStore.updateProductBalance(balance.productId, {
      locationId: balance.locationId,
      reorderPointQty: this.normalizeNullableNumber(this.reorderPointQty()),
      reorderQty: this.normalizeNullableNumber(this.reorderQty()),
    });

    if (!updated) return;

    this.closeReorder();
  }

  private normalizeNullableNumber(value: number | null): number | null {
    if (value == null) return null;

    const numberValue = Number(value);

    if (!Number.isFinite(numberValue)) return null;
    if (numberValue < 0) return null;

    return Math.trunc(numberValue);
  }

  trackByBalanceId(_: number, balance: InventoryBalance): string {
    return balance.id;
  }

  async createPurchaseOrderFromInventory(balance: InventoryBalance): Promise<void> {
    if (!balance.product) return;

    this.creatingPoForProductId.set(balance.productId);

    try {
      const quantityOrdered =
        balance.reorderQty ??
        balance.reorderPointQty ??
        Math.max(1, balance.availableQty <= 0 ? 1 : balance.availableQty);

      const unitCostCents = balance.product.costCents ?? 0;

      const purchaseOrder = await this.purchaseOrderStore.createPurchaseOrder({
        notes: `Created from low-stock inventory for ${balance.product.name}.`,
      });

      if (!purchaseOrder) return;

      const updated = await this.purchaseOrderStore.addItem(purchaseOrder.id, {
        productId: balance.productId,
        productSupplierId: null,
        quantityOrdered: Math.max(1, Math.trunc(quantityOrdered)),
        unitCostCents,
        notes: balance.location?.name
          ? `Inventory location: ${balance.location.name}`
          : null,
      });

      if (!updated) return;

      await this.router.navigate(['/purchase-orders', purchaseOrder.id]);
    } finally {
      this.creatingPoForProductId.set(null);
    }
  }
}
