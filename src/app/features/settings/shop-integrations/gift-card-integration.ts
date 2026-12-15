import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { distinctUntilChanged, firstValueFrom, map } from 'rxjs';
import { AppConfigService } from '../../../core/app-config/app-config.service';
import { GiftCardService } from '../../../core/gift-cards/gift-card.service';
import { AuthService } from '../../../core/auth/auth.service';
import { giftCardEmbedCode, giftCardEmbedUrl, type GiftCardEmbedMode } from '../../../core/gift-cards/gift-card-embed';

interface GiftCardStatus {
  environment: 'sandbox' | 'live';
  bindingConflict: boolean;
  shopId: string;
  available: boolean;
  canProvision: boolean;
  provisioningPending: boolean;
  enabled: boolean;
  lastVerifiedAt: string | null;
  testOnly: boolean; publicSalesEnabled: boolean; webSalesAvailable:boolean; shopSlug:string;
}

@Component({
  selector: 'app-gift-card-integration',
  imports: [CommonModule],
  templateUrl: './gift-card-integration.html',
})
export class GiftCardIntegration {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);
  private readonly auth = inject(AuthService);
  private readonly giftCards = inject(GiftCardService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly base = `${this.config.config.apiBase}/integrations/gift-cards`;
  private shopId: string | null = null;
  private generation = 0;
  readonly status = signal<GiftCardStatus | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly embedCopied = signal<GiftCardEmbedMode | null>(null);
  readonly embedError = signal('');
  readonly embedModes: {mode: GiftCardEmbedMode; label: string; description: string}[] = [
    {mode:'purchase',label:'Buy gift cards',description:'Digital gift card checkout'},
    {mode:'balance',label:'Check balance',description:'Physical and digital cards'},
    {mode:'both',label:'Purchase & balance',description:'Both widgets together'},
  ];
  readonly canManage = () => this.auth.hasPermission('shops:write');

  constructor() {
    this.auth.currentUser$.pipe(
      map(user => user?.shopId ?? null), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef),
    ).subscribe(shopId => {
      this.shopId = shopId;
      this.generation++;
      this.status.set(null);
      this.embedCopied.set(null);
      this.embedError.set('');
      this.error.set('');
      this.busy.set(false);
      if (shopId) void this.refresh();
    });
    this.destroyRef.onDestroy(() => { this.generation++; });
  }

  private async run<T>(request: () => Promise<T>, apply: (value: T) => void): Promise<void> {
    if (!this.shopId || this.busy()) return;
    const generation = this.generation;
    this.busy.set(true);
    this.error.set('');
    try {
      const result = await request();
      if (generation === this.generation) apply(result);
    } catch {
      if (generation === this.generation) {
        this.error.set('Gift Cards request failed. Refresh status and try again. If campaign setup remains pending, contact support.');
        try {
          const current = await firstValueFrom(this.http.get<GiftCardStatus>(`${this.base}/status`));
          if (generation === this.generation) this.applyStatus(current);
        } catch { /* Preserve the original error. */ }
      }
    } finally {
      if (generation === this.generation) this.busy.set(false);
    }
  }

  private applyStatus(value: GiftCardStatus): void {
    if (value.shopId === this.shopId) { this.status.set(value); void this.giftCards.refresh(); }
  }

  refresh(): Promise<void> {
    return this.run(() => firstValueFrom(this.http.get<GiftCardStatus>(`${this.base}/status`)), value => this.applyStatus(value));
  }

  toggle(): Promise<void> {
    const status = this.status();
    if (!this.canManage() || !status || (!status.available && !status.enabled && !status.canProvision)) return Promise.resolve();
    return this.run(() => firstValueFrom(this.http.patch<GiftCardStatus>(`${this.base}/settings`, { enabled: !status.enabled })), value => this.applyStatus(value));
  }

  togglePublicSales(): Promise<void> {
    const status=this.status();if(!this.canManage()||!status||(!status.webSalesAvailable&&!status.publicSalesEnabled))return Promise.resolve();
    return this.run(()=>firstValueFrom(this.http.patch<GiftCardStatus>(`${this.base}/public-sales`,{enabled:!status.publicSalesEnabled})),value=>this.applyStatus(value));
  }
  embedUrl(mode: GiftCardEmbedMode): string {
    const s = this.status();
    return s?.available ? giftCardEmbedUrl(window.location.origin, s.shopSlug, mode) : '';
  }
  async copyEmbed(mode: GiftCardEmbedMode): Promise<void> {
    const s = this.status(); if (!s?.available || !this.canManage()) return;
    const code = giftCardEmbedCode(window.location.origin, s.shopSlug, mode);
    if (!code) return;
    const generation = this.generation;
    this.embedError.set(''); this.embedCopied.set(null);
    try { await navigator.clipboard.writeText(code); if(generation===this.generation)this.embedCopied.set(mode); }
    catch { if(generation===this.generation)this.embedError.set('Could not copy the widget code. Try again using HTTPS.'); }
  }
  verify(): Promise<void> {
    if (!this.canManage() || !this.status()?.available) return Promise.resolve();
    return this.run(() => firstValueFrom(this.http.post<GiftCardStatus>(`${this.base}/verify`, {})), value => this.applyStatus(value));
  }

}
