import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { distinctUntilChanged, firstValueFrom, map } from 'rxjs';
import { AppConfigService } from '../app-config/app-config.service';
import { AuthService } from '../auth/auth.service';

export interface GiftCardStatus { environment: 'sandbox' | 'live'; bindingConflict: boolean; shopId: string; available: boolean; canProvision: boolean; provisioningPending: boolean; enabled: boolean; lastVerifiedAt: string | null; testOnly: boolean; shopSlug: string; publicSalesEnabled: boolean; webSalesAvailable: boolean; manualIssueAvailable?:boolean; orderReservationPilotAvailable?: boolean; }
export interface GiftCard { id: string; maskedCode: string; balanceCents: number; active: boolean; }
export interface GiftCardTransaction { id: string; delta: number; balanceAfter: number; reason: string; createdAt: string; }
export interface GiftCardDetails { shopId: string; card: GiftCard; transactions: GiftCardTransaction[]; }
export interface GiftCardOrderPreview { shopId:string; orderId:string; orderUpdatedAt:string; card:GiftCard; orderBalanceCents:number; applicableCents:number; remainingOrderCents:number; remainingCardCents:number; previewOnly:true; }
export interface GiftCardWebReport {shopId:string;complimentaryCents:number;grossCapturedCents:number;issuedCents:number;blocked:number;pending:number;remainingValueCents:number|null;rows:{id:string;kind:string;amountCents:number;paid:boolean;issued:boolean;blocked:boolean;deliveryState:string;createdAt:string;orderNumber:string}[];}
export interface GiftCardList { shopId: string; cards: GiftCard[]; complete: boolean; }

@Injectable({ providedIn: 'root' })
export class GiftCardService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly config = inject(AppConfigService);
  private sequence = 0;
  readonly status = signal<GiftCardStatus | null>(null);
  private get base() { return `${this.config.config.apiBase}/integrations/gift-cards`; }

  constructor() {
    this.auth.currentUser$.pipe(map(user => `${user?.id ?? ''}:${user?.shopId ?? ''}:${this.auth.hasPermission('giftCards:read')}`), distinctUntilChanged())
      .subscribe(() => { this.status.set(null); void this.refresh(); });
  }
  async refresh(): Promise<void> {
    const seq = ++this.sequence;
    const shopId = this.auth.getCurrentUser()?.shopId;
    if (!shopId || !this.auth.hasPermission('giftCards:read')) { this.status.set(null); return; }
    try {
      const result = await firstValueFrom(this.http.get<GiftCardStatus>(`${this.base}/management-status`));
      if (seq === this.sequence && result.shopId === shopId && this.auth.getCurrentUser()?.shopId === shopId) this.status.set(result);
    } catch { if (seq === this.sequence) this.status.set(null); }
  }
  issueComplimentary(input:{requestId:string;amountCents:number;reason:string}) {return firstValueFrom(this.http.post<{shopId:string;card:GiftCard;code:string}>(`${this.base}/cards/complimentary`,input));}
  cancelWebSale(id:string){return firstValueFrom(this.http.post<{canceled:boolean}>(`${this.base}/web-sales/cancel-row`,{id}));}
  webReport() {return firstValueFrom(this.http.get<GiftCardWebReport>(`${this.base}/web-sales/report`));}
  recoverWebSale(id:string){return firstValueFrom(this.http.post<{issued:boolean;blocked:boolean;code:string|null;deliveryState:string}>(`${this.base}/web-sales/recover-row`,{id}));}
  previewOrder(input:{orderId:string;code:string;requestedCents:number}) { return firstValueFrom(this.http.post<GiftCardOrderPreview>(`${this.base}/order-preview`,input)); }
  redeemOrder(input:{orderId:string;code:string;amountCents:number;orderUpdatedAt:string}) { return firstValueFrom(this.http.post<{shopId:string;orderId:string;amountCents:number;redemptionId:string;balanceCents:number;replayed:boolean}>(`${this.base}/order-redeem`,input)); }
  refundOrder(orderId:string) { return firstValueFrom(this.http.post<{shopId:string;orderId:string;amountCents:number;rollbackRedemptionId:string|null;balanceCents:number}>(`${this.base}/order-refund`,{orderId})); }
  list() { return firstValueFrom(this.http.get<GiftCardList>(`${this.base}/cards`)); }
  details(id: string) { return firstValueFrom(this.http.post<GiftCardDetails>(`${this.base}/cards/details`, { id })); }
  lookup(code: string) { return firstValueFrom(this.http.post<{shopId: string; card: GiftCard}>(`${this.base}/cards/lookup`, { code })); }
}
