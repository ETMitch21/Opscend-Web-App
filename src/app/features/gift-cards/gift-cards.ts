import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { distinctUntilChanged, map } from 'rxjs';
import { GiftCardWebCheckout } from './web-checkout/web-checkout';
import { AuthService } from '../../core/auth/auth.service';
import { GiftCard, GiftCardDetails, GiftCardService, GiftCardWebReport } from '../../core/gift-cards/gift-card.service';
import { OpscendIconComponent, WalletCardsIcon, RefreshCw, CircleCheck, CreditCard } from '../../core/ui/opscend-icon/index';
import { OpsSearch } from '../../core/ui/ops-search';

@Component({ selector: 'app-gift-cards', standalone: true,
  imports: [CommonModule, RouterLink, MatButtonModule, MatTableModule, OpscendIconComponent, OpsSearch, GiftCardWebCheckout],
  templateUrl: './gift-cards.html', styleUrls: ['../finance-workspace.css', './gift-cards.css'] })
export class GiftCards {
  private readonly service = inject(GiftCardService);
  private readonly auth = inject(AuthService);
  private readonly destroy = inject(DestroyRef);
  private generation = 0;
  private panelGeneration = 0;
  @ViewChild('panel') private panel?: ElementRef<HTMLDialogElement>;
  @ViewChild('salePanel') private salePanel?: ElementRef<HTMLDialogElement>;
  @ViewChild(GiftCardWebCheckout) private checkout?: GiftCardWebCheckout;
  readonly saleMode=signal<'paid'|'manual'|null>(null);
  readonly manualAmount=signal('25.00');
  readonly manualReason=signal('');
  readonly manualBusy=signal(false);
  readonly manualError=signal('');
  readonly manualResult=signal<{card:GiftCard;code:string}|null>(null);
  readonly manualAttempted=signal(false);
  private manualRequestId=crypto.randomUUID();
  canIssue(){return !!this.status()?.manualIssueAvailable&&this.auth.hasEveryPermission(['giftCards:read','giftCards:write','shops:write','orders:read','orders:write','orders:payments']);}
  private get manualStorageKey(){return `opscend-gift-manual:${this.auth.getCurrentUser()?.shopId}`;}
  openSale(){if(!this.canSell()&&!this.canIssue())return;this.resetSale();if(this.canSell())this.saleMode.set('paid');else this.changeSaleMode('manual');this.salePanel?.nativeElement.showModal();}
  changeSaleMode(mode:'paid'|'manual'){if(this.checkout?.busy()||this.manualBusy()||this.manualAttempted()||this.checkout?.attempted())return;if((mode==='manual'&&!this.canIssue())||(mode==='paid'&&!this.canSell()))return;this.saleMode.set(mode);if(mode==='manual'){try{const saved=JSON.parse(sessionStorage.getItem(this.manualStorageKey)||'null');if(saved&&typeof saved.requestId==='string'&&typeof saved.amount==='string'&&typeof saved.reason==='string'){this.manualRequestId=saved.requestId;this.manualAmount.set(saved.amount);this.manualReason.set(saved.reason);this.manualAttempted.set(true);}}catch{/* storage unavailable */}}}
  private resetSale(){this.salePanel?.nativeElement.close();this.saleMode.set(null);this.manualRequestId=crypto.randomUUID();this.manualAmount.set('25.00');this.manualReason.set('');this.manualBusy.set(false);this.manualError.set('');this.manualResult.set(null);this.manualAttempted.set(false);}
  saleModeLocked(){return this.manualBusy()||this.manualAttempted()||!!this.checkout?.attempted()||!!this.checkout?.busy();}
  checkoutStageLocked(){return this.checkout?.stage()==='pay'||this.checkout?.stage()==='void';}
  closeSale(){if(this.manualBusy()||this.checkout?.stage()==='pay'||this.checkout?.stage()==='void')return;this.resetSale();void this.load();}
  cancelSale(event:Event){event.preventDefault();this.closeSale();}
  manualCents(){const value=this.manualAmount().trim();if(!/^\d{1,3}(?:\.\d{1,2})?$/.test(value))return 0;return Math.round(Number(value)*100);}
  async issueManual(){const amountCents=this.manualCents(),reason=this.manualReason().trim(),shopId=this.auth.getCurrentUser()?.shopId,g=this.generation;if(!this.canIssue()||this.manualBusy()||this.manualResult()||amountCents<100||amountCents>10000||reason.length<3)return;
    this.manualBusy.set(true);this.manualError.set('');this.manualAttempted.set(true);try{sessionStorage.setItem(this.manualStorageKey,JSON.stringify({requestId:this.manualRequestId,amount:this.manualAmount(),reason}));}catch{/* storage unavailable */}
    try{const result=await this.service.issueComplimentary({requestId:this.manualRequestId,amountCents,reason});if(g!==this.generation||result.shopId!==shopId)return;this.manualResult.set(result);try{sessionStorage.removeItem(this.manualStorageKey);}catch{/* storage unavailable */}}
    catch{if(g===this.generation)this.manualError.set('Issuance could not be confirmed. Retry this same card; do not create a replacement.');}finally{if(g===this.generation)this.manualBusy.set(false);}}
  async cancelReportedSale(id:string){if(!this.canSell()||this.webReportBusy()||this.webReport()?.shopId!==this.auth.getCurrentUser()?.shopId)return;const g=this.generation;this.webReportBusy.set(true);this.webReportError.set('');let canceled=false;try{await this.service.cancelWebSale(id);canceled=true;}catch{if(g===this.generation)this.webReportError.set('Cancellation not confirmed. Check the original payment before trying again.');}finally{this.webReportBusy.set(false);}if(canceled&&g===this.generation)await this.loadWebReport();}
  readonly selected = signal<GiftCard | null>(null);
  readonly detail = signal<GiftCardDetails | null>(null);
  readonly panelBusy = signal(false);
  readonly panelError = signal('');
  readonly icons = { WalletCardsIcon, RefreshCw, CircleCheck, CreditCard };
  readonly status = this.service.status;
  readonly webReport=signal<GiftCardWebReport|null>(null);
  readonly webReportBusy=signal(false);
  readonly webReportError=signal('');
  readonly recoveredWebCode=signal('');
  canSell(){return !!this.status()?.webSalesAvailable&&this.auth.hasEveryPermission(['giftCards:write','orders:read','orders:write','orders:payments']);}
  async loadWebReport(){if(this.webReportBusy())return;const shopId=this.auth.getCurrentUser()?.shopId,generation=this.generation;this.recoveredWebCode.set('');this.webReportError.set('');this.webReportBusy.set(true);try{const report=await this.service.webReport();if(this.generation===generation&&report.shopId===shopId&&this.auth.getCurrentUser()?.shopId===shopId)this.webReport.set(report);}catch{if(this.generation===generation)this.webReportError.set('Unable to load the gift card sales report.');}finally{if(this.generation===generation)this.webReportBusy.set(false);}}
  async recoverPaidSale(requestId:string){if((!this.canSell()&&!this.canIssue())||this.webReportBusy()||this.webReport()?.shopId!==this.auth.getCurrentUser()?.shopId)return;const generation=this.generation;this.webReportBusy.set(true);this.webReportError.set('');this.recoveredWebCode.set('');try{const result=await this.service.recoverWebSale(requestId);if(this.generation===generation&&result.issued&&result.code)this.recoveredWebCode.set(result.code);}catch{if(this.generation===generation)this.webReportError.set('Recovery not confirmed. Inspect the original payment before trying again.');}finally{this.webReportBusy.set(false);}}
  readonly columns = ['card', 'balance', 'status'];
  readonly cards = signal<GiftCard[]>([]);
  readonly complete = signal(false);
  readonly loaded = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly search = signal('');
  readonly filter = signal<'all'|'active'|'depleted'|'inactive'>('all');
  readonly code = signal('');
  readonly result = signal<GiftCard | null>(null);
  readonly lookupBusy = signal(false);
  readonly lookupError = signal('');
  readonly page = signal(0);
  readonly pageSize = 25;
  readonly filtered = computed(() => this.cards().filter(card =>
    (!this.search().trim() || card.maskedCode.toLowerCase().includes(this.search().trim().toLowerCase())) &&
    (this.filter() === 'all' || this.filter() === this.cardStatus(card))));
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.pageSize)));
  readonly visible = computed(() => this.filtered().slice(this.page()*this.pageSize, (this.page()+1)*this.pageSize));
  readonly balance = computed(() => {
    const total = this.cards().reduce((sum, card) => sum + card.balanceCents, 0);
    return Number.isSafeInteger(total) ? total : null;
  });
  readonly activeCount = computed(() => this.cards().filter(c => this.cardStatus(c) === 'active').length);
  readonly depletedCount = computed(() => this.cards().filter(c => c.balanceCents === 0).length);
  constructor() {
    this.auth.currentUser$.pipe(map(user => `${user?.id ?? ''}:${user?.shopId ?? ''}:${this.auth.hasPermission('giftCards:read')}:${this.auth.hasPermission('giftCards:write')}`), distinctUntilChanged(), takeUntilDestroyed(this.destroy))
      .subscribe(() => {
        this.generation++; this.resetSale(); this.webReport.set(null);this.recoveredWebCode.set('');this.webReportBusy.set(false);this.webReportError.set('');this.resetPanel(); this.cards.set([]); this.loaded.set(false); this.complete.set(false); this.loading.set(false);
        this.error.set(''); this.search.set(''); this.filter.set('all'); this.page.set(0); this.code.set(''); this.result.set(null); this.lookupBusy.set(false); this.lookupError.set('');
        if (this.auth.getCurrentUser()?.shopId && this.auth.hasPermission('giftCards:read')) void this.load();
      });
    this.destroy.onDestroy(() => { this.generation++; this.resetSale(); this.resetPanel(); });
  }
  private resetPanel() {
    this.panelGeneration++; this.panel?.nativeElement.close(); this.selected.set(null); this.detail.set(null);
    this.panelBusy.set(false); this.panelError.set('');
  }
  closePanel() { this.resetPanel(); }
  cancelPanel(event: Event) { event.preventDefault(); this.closePanel(); }
  async openDetails(card: GiftCard) {
    if (this.panelBusy()) return;
    this.resetPanel(); this.selected.set(card); this.panel?.nativeElement.showModal();
    await this.loadDetails(card.id);
  }
  async loadDetails(id: string) {
    const generation = this.generation, panel = this.panelGeneration, shopId = this.auth.getCurrentUser()?.shopId;
    this.panelBusy.set(true); this.panelError.set('');
    try {
      const result = await this.service.details(id);
      if (generation === this.generation && panel === this.panelGeneration && result.shopId === shopId) {
        this.detail.set(result); this.selected.set(result.card);
      }
    } catch { if (generation === this.generation && panel === this.panelGeneration) this.panelError.set('Unable to load card details or transactions. Try again.'); }
    finally { if (generation === this.generation && panel === this.panelGeneration) this.panelBusy.set(false); }
  }
  cardStatus(c: GiftCard): 'inactive'|'depleted'|'active' { return !c.active ? 'inactive' : c.balanceCents === 0 ? 'depleted' : 'active'; }
  changeSearch(value: string) { this.search.set(value); this.page.set(0); }
  changeFilter(value: 'all'|'active'|'depleted'|'inactive') { this.filter.set(value); this.page.set(0); }
  async load() {
    if (this.loading() || !this.auth.hasPermission('giftCards:read')) return;
    const generation = this.generation; const shopId = this.auth.getCurrentUser()?.shopId;
    this.loading.set(true); this.error.set('');
    try {
      const result = await this.service.list();
      if (generation === this.generation && result.shopId === shopId) { this.cards.set(result.cards); this.complete.set(result.complete); this.loaded.set(true); this.page.set(Math.min(this.page(),this.pageCount()-1)); }
    } catch { if (generation === this.generation) this.error.set(this.loaded()?'Refresh failed. Showing last loaded gift card data.':'Unable to load gift cards. Check the integration connection and try again.'); }
    finally { if (generation === this.generation) this.loading.set(false); }
  }
  async lookup() {
    const code = this.code().trim();
    if (!code || this.lookupBusy() || !this.auth.hasPermission('giftCards:read')) return;
    const generation = this.generation; const shopId = this.auth.getCurrentUser()?.shopId;
    this.lookupBusy.set(true); this.lookupError.set(''); this.result.set(null); this.code.set('');
    try { const result = await this.service.lookup(code); if (generation === this.generation && result.shopId === shopId) this.result.set(result.card); }
    catch { if (generation === this.generation) this.lookupError.set('Card not found or balance unavailable.'); }
    finally { if (generation === this.generation) this.lookupBusy.set(false); }
  }
}
