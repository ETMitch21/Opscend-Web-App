import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { loadStripe, type Stripe, type StripeCardElement } from '@stripe/stripe-js';
import { AppConfigService } from '../../../core/app-config/app-config.service';
import { AuthService } from '../../../core/auth/auth.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
type Info={name:string;logoUrl:string|null;primaryColor:string|null;environment:'sandbox'|'live';amounts:number[];canPurchase:boolean;canLookup:boolean};
type Checkout={account:string;status:string;clientSecret:string|null;environment:'sandbox'|'live'};
type Result={issued:boolean;blocked:boolean;code:string|null;deliveryState:string};
type Balance={balanceCents:number;maskedCode:string;active:boolean};
@Component({selector:'app-gift-card-web-checkout',standalone:true,imports:[CommonModule,RouterLink],templateUrl:'./web-checkout.html',styleUrls:['./web-checkout.css']})
export class GiftCardWebCheckout {
  private readonly route=inject(ActivatedRoute);private readonly config=inject(AppConfigService);private readonly http=inject(HttpClient);private readonly auth=inject(AuthService);private readonly destroyRef=inject(DestroyRef);
  readonly staff=this.route.snapshot.data['staff']===true;
  private slug=this.route.snapshot.paramMap.get('shopSlug')??'';
  private initialShop=this.auth.getCurrentUser()?.shopId;
  private generation=0;private destroyed=false;private stripe:Stripe|null=null;private card:StripeCardElement|null=null;private secret:string|null=null;
  readonly info=signal<Info|null>(null);readonly busy=signal(false);readonly error=signal('');readonly amount=signal(5000);readonly email=signal('');readonly attempted=signal(false);readonly ready=signal(false);readonly mounted=signal(false);readonly cardError=signal('');readonly result=signal<Result|null>(null);readonly paid=signal(false);readonly balanceCode=signal('');readonly balance=signal<Balance|null>(null);readonly balanceError=signal('');readonly balanceBusy=signal(false);
  private requestId=crypto.randomUUID();
  @ViewChild('cardHost') private cardHost?:ElementRef<HTMLDivElement>;
  private get base(){return this.staff?`${this.config.config.apiBase}/integrations/gift-cards/web-sales`:`${this.config.config.apiBase}/public/gift-cards/${encodeURIComponent(this.slug)}`;}
  private get storageKey(){return `opscend-gift-checkout:${this.staff?this.initialShop:this.slug}`;}
  constructor(){
    this.destroyRef.onDestroy(()=>{this.destroyed=true;this.generation++;this.clearCard();});
    if(this.staff)this.auth.currentUser$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(user=>{if(user?.shopId!==this.initialShop){this.generation++;this.clearCard();this.info.set(null);this.error.set('Shop changed. Return to Gift Cards before starting another checkout.');}});
    void this.load();
  }
  private clearCard(){this.card?.destroy();this.card=null;this.stripe=null;this.secret=null;this.ready.set(false);this.mounted.set(false);}
  private current(g:number){return !this.destroyed&&this.generation===g&&(!this.staff||this.initialShop===this.auth.getCurrentUser()?.shopId);}
  async load(){const g=this.generation;try{const data=await firstValueFrom(this.http.get<Info>(`${this.base}${this.staff?'/info':''}`));if(!this.current(g))return;this.info.set(data);this.amount.set(data.amounts.includes(5000)?5000:data.amounts[0]);
      // Keep the original checkout identity across a page reload. Never persist card details or a client secret.
      try{const saved=JSON.parse(sessionStorage.getItem(this.storageKey)||'null');if(saved&&typeof saved.requestId==='string'&&/^[a-f0-9-]{36}$/i.test(saved.requestId)&&typeof saved.email==='string'&&data.amounts.includes(saved.amountCents)){this.requestId=saved.requestId;this.amount.set(saved.amountCents);this.email.set(saved.email);this.attempted.set(true);}}catch{/* storage can be unavailable */}
      if(this.attempted())await this.checkResult();
    }catch{if(this.current(g))this.error.set('Gift cards are unavailable for this shop.');}}
  private remember(){try{sessionStorage.setItem(this.storageKey,JSON.stringify({requestId:this.requestId,amountCents:this.amount(),email:this.email().trim()}));}catch{/* checkout can still finish in this tab */}}
  validEmail(){return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(this.email().trim());}
  async start(){if(this.busy()||!this.info()?.canPurchase||!this.validEmail()||this.paid()||this.result()?.issued)return;const g=this.generation;this.busy.set(true);this.error.set('');this.cardError.set('');this.attempted.set(true);this.remember();this.clearCard();
    try{const res=await firstValueFrom(this.http.post<Checkout>(`${this.base}/start`,{requestId:this.requestId,amountCents:this.amount(),email:this.email().trim()}));if(!this.current(g))return;
      if(res.status==='succeeded'||res.status==='processing'){this.paid.set(true);return;}
      const key=this.config.config.stripePublishableKey?.trim();if(!res.clientSecret||!key?.startsWith(res.environment==='live'?'pk_live_':'pk_test_')||res.environment!==this.info()?.environment)throw new Error('Payment configuration unavailable');
      const stripe=await loadStripe(key,{stripeAccount:res.account});if(!this.current(g))return;if(!stripe)throw new Error('Stripe could not load');this.stripe=stripe;this.secret=res.clientSecret;
      if(res.status==='requires_action'){this.mounted.set(true);this.ready.set(true);return;}
      if(!['requires_payment_method','requires_confirmation'].includes(res.status))throw new Error('Payment is unavailable');
      const card=stripe.elements().create('card',{style:{base:{fontSize:'16px',color:'#172334','::placeholder':{color:'#8793a1'}},invalid:{color:'#b42318'}}});this.card=card;card.on('change',event=>{if(this.current(g)){this.ready.set(event.complete&&!event.error);this.cardError.set(event.error?.message??'');}});if(!this.cardHost)throw new Error('Payment field unavailable');card.mount(this.cardHost.nativeElement);this.mounted.set(true);
    }catch{if(this.current(g)){this.clearCard();this.error.set('Checkout could not start. Resume this same purchase; do not create a replacement payment.');}}finally{if(this.current(g)){this.busy.set(false);if(this.paid())void this.poll();}}}
  async pay(){if(this.busy()||!this.ready()||!this.stripe||!this.secret)return;const g=this.generation;this.busy.set(true);this.error.set('');this.card?.update({disabled:true});try{const out=await(this.card?this.stripe.confirmCardPayment(this.secret,{payment_method:{card:this.card}}):this.stripe.confirmCardPayment(this.secret));if(!this.current(g))return;if(out.error){this.error.set(out.error.message??'Payment not confirmed. Resume the same checkout.');this.clearCard();}else if(out.paymentIntent&&['succeeded','processing'].includes(out.paymentIntent.status)){this.paid.set(true);this.clearCard();}else{this.error.set('Payment not confirmed. Resume this checkout.');this.clearCard();}}catch{if(this.current(g)){this.error.set('Payment outcome is unknown. Resume this purchase, not a new one.');this.clearCard();}}finally{if(this.current(g)){this.busy.set(false);if(this.paid())void this.poll();}}}
  private async readResult(){const g=this.generation;const res=await firstValueFrom(this.http.post<Result>(`${this.base}/result`,{requestId:this.requestId}));if(!this.current(g))return null;this.result.set(res);if(res.issued||res.blocked){this.paid.set(true);this.clearCard();}return res;}
  async checkResult(){if(this.busy())return;this.busy.set(true);this.error.set('');const g=this.generation;try{await this.readResult();}catch{if(this.current(g))this.error.set('Checkout status is unavailable. Resume the original purchase or contact the shop.');}finally{if(this.current(g))this.busy.set(false);}}
  private async poll(){if(this.busy())return;this.busy.set(true);const g=this.generation;try{for(let i=0;i<12&&this.current(g);i++){const res=await this.readResult();if(!res||res.issued||res.blocked)return;await new Promise(resolve=>setTimeout(resolve,1500));}if(this.current(g))this.error.set('Payment is being verified. Check this purchase again; do not pay twice.');}catch{if(this.current(g))this.error.set('Issuance is pending. Check this purchase again or contact the shop.');}finally{if(this.current(g))this.busy.set(false);}}
  async recover(){if(!this.staff||this.busy())return;const g=this.generation;this.busy.set(true);this.error.set('');try{const res=await firstValueFrom(this.http.post<Result>(`${this.base}/recover`,{requestId:this.requestId}));if(this.current(g)){this.result.set(res);if(res.issued||res.blocked)this.paid.set(true);}}catch{if(this.current(g))this.error.set('Payment or issuance is unconfirmed. Review this same sale.');}finally{if(this.current(g))this.busy.set(false);}}
  newPurchase(){if(!this.result()?.issued)return;this.clearCard();this.requestId=crypto.randomUUID();this.attempted.set(false);this.paid.set(false);this.result.set(null);this.email.set('');this.error.set('');try{sessionStorage.removeItem(this.storageKey);}catch{/* storage unavailable */}}
  async lookup(){if(this.staff||this.balanceBusy())return;this.balanceBusy.set(true);this.balance.set(null);this.balanceError.set('');try{const res=await firstValueFrom(this.http.post<Balance>(`${this.base}/balance`,{code:this.balanceCode().trim()}));if(!this.destroyed){this.balance.set(res);this.balanceCode.set('');}}catch{if(!this.destroyed)this.balanceError.set('Card not found or unavailable. Check the number and contact the shop if needed.');}finally{if(!this.destroyed)this.balanceBusy.set(false);}}
}
