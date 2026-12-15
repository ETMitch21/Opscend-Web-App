import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, ViewChild, Input, OnInit, AfterViewInit, Injector, inject, signal, computed } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { loadStripe, type Stripe, type StripeCardElement } from '@stripe/stripe-js';
import { AppConfigService } from '../../../core/app-config/app-config.service';
import { AuthService } from '../../../core/auth/auth.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { giftCardEmbedMode, giftCardEmbedAccent, GIFT_CARD_EMBED_HEIGHT_EVENT } from '../../../core/gift-cards/gift-card-embed';
type Info={name:string;logoUrl:string|null;primaryColor:string|null;environment:'sandbox'|'live';amounts:number[];canPurchase:boolean;canLookup:boolean};
type Checkout={account:string;status:string;clientSecret:string|null;environment:'sandbox'|'live'};
type Result={issued:boolean;blocked:boolean;code:string|null;deliveryState:string;paymentState?:string};
type Balance={balanceCents:number;maskedCode:string;active:boolean};
@Component({selector:'app-gift-card-web-checkout',standalone:true,imports:[CommonModule,RouterLink],templateUrl:'./web-checkout.html',styleUrls:['./web-checkout.css']})
export class GiftCardWebCheckout implements OnInit, AfterViewInit {
  private readonly route=inject(ActivatedRoute);private readonly config=inject(AppConfigService);private readonly http=inject(HttpClient);private readonly injector=inject(Injector);private readonly host=inject(ElementRef<HTMLElement>);private readonly destroyRef=inject(DestroyRef);
  @Input() staff = false;
  private slug=this.route.snapshot.paramMap.get('shopSlug')??'';
  private initialShop?: string;
  private get auth(){return this.injector.get(AuthService);}
  readonly embedMode=giftCardEmbedMode(this.route.snapshot.paramMap.get('mode'));
  readonly accent=computed(()=>giftCardEmbedAccent(this.info()?.primaryColor));
  get showPurchase(){return this.staff||this.embedMode!=='balance';}
  get showBalance(){return !this.staff&&this.embedMode!=='purchase';}
  get standaloneUrl(){return '/gift-cards/buy/'+encodeURIComponent(this.slug);}
  private resizeObserver?:ResizeObserver;
  private generation=0;private destroyed=false;private stripe:Stripe|null=null;private card:StripeCardElement|null=null;private secret:string|null=null;
  readonly info=signal<Info|null>(null);readonly busy=signal(false);readonly stage=signal<'setup'|'pay'|'void'|null>(null);readonly polling=signal(false);readonly fieldLoading=signal(false);readonly authenticationOnly=signal(false);readonly error=signal('');readonly amount=signal(5000);readonly email=signal('');readonly attempted=signal(false);readonly ready=signal(false);readonly mounted=signal(false);readonly cardError=signal('');readonly result=signal<Result|null>(null);readonly paid=signal(false);readonly balanceCode=signal('');readonly balance=signal<Balance|null>(null);readonly balanceError=signal('');readonly balanceBusy=signal(false);
  private requestId=crypto.randomUUID();
  @ViewChild('cardHost') private cardHost?:ElementRef<HTMLDivElement>;
  private get base(){return this.staff?`${this.config.config.apiBase}/integrations/gift-cards/web-sales`:`${this.config.config.apiBase}/public/gift-cards/${encodeURIComponent(this.slug)}`;}
  private get storageKey(){return `opscend-gift-checkout:${this.staff?this.initialShop:this.slug}`;}
  constructor(){
    this.destroyRef.onDestroy(()=>{this.destroyed=true;this.generation++;this.resizeObserver?.disconnect();this.clearCard();});
  }
  ngOnInit(){
    if(this.staff){this.initialShop=this.auth.getCurrentUser()?.shopId;this.auth.currentUser$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(user=>{if(user?.shopId!==this.initialShop){this.generation++;this.clearCard();this.info.set(null);this.error.set('Shop changed. Return to Gift Cards before starting another checkout.');}});}
    void this.load();
  }
  ngAfterViewInit(){
    if(!this.embedMode||this.staff||window.parent===window||typeof ResizeObserver==='undefined')return;
    const main=this.host.nativeElement.querySelector('main');if(!main)return;
    let last=0;
    const resize=()=>{const height=Math.ceil(main.getBoundingClientRect().height)+4;if(height===last)return;last=height;
      // Height is deliberately the only data sent to the embedding site.
      window.parent.postMessage({type:GIFT_CARD_EMBED_HEIGHT_EVENT,height},'*');};
    this.resizeObserver=new ResizeObserver(resize);this.resizeObserver.observe(main);resize();
  }
  private clearCard(){this.card?.destroy();this.card=null;this.stripe=null;this.secret=null;this.ready.set(false);this.mounted.set(false);this.fieldLoading.set(false);this.authenticationOnly.set(false);}
  private current(g:number){return !this.destroyed&&this.generation===g&&(!this.staff||this.initialShop===this.auth.getCurrentUser()?.shopId);}
  async load(){const g=this.generation;try{const data=await firstValueFrom(this.http.get<Info>(`${this.base}${this.staff?'/info':''}`));if(!this.current(g))return;this.info.set(data);this.amount.set(data.amounts.includes(5000)?5000:data.amounts[0]);
      // Warm Stripe.js while the customer enters the email; no intent is created here.
      const key=this.config.config.stripePublishableKey?.trim();if(this.showPurchase&&data.canPurchase&&key?.startsWith(data.environment==='live'?'pk_live_':'pk_test_'))void loadStripe(key).catch(()=>null);
      // Fresh checkout on every mount; paid sales are still fulfilled by the server.
      try{sessionStorage.removeItem(this.storageKey);}catch{/* storage unavailable */}
    }catch{if(this.current(g))this.error.set('Gift cards are unavailable for this shop.');}}
  validEmail(){return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(this.email().trim());}
  async start(){if(!this.showPurchase||this.busy()||!this.info()?.canPurchase||!this.validEmail()||this.paid()||this.result()?.issued)return;const g=this.generation;this.busy.set(true);this.stage.set('setup');this.error.set('');this.cardError.set('');this.attempted.set(true);this.clearCard();
    try{const res=await firstValueFrom(this.http.post<Checkout>(`${this.base}/start`,{requestId:this.requestId,amountCents:this.amount(),email:this.email().trim()}));if(!this.current(g))return;
      if(res.status==='canceled'){this.resetCanceled();return;}
      if(res.status==='succeeded'||res.status==='processing'){this.paid.set(true);return;}
      const key=this.config.config.stripePublishableKey?.trim();if(!res.clientSecret||!key?.startsWith(res.environment==='live'?'pk_live_':'pk_test_')||res.environment!==this.info()?.environment)throw new Error('Payment configuration unavailable');
      const stripe=await loadStripe(key,{stripeAccount:res.account});if(!this.current(g))return;if(!stripe)throw new Error('Stripe could not load');this.stripe=stripe;this.secret=res.clientSecret;
      if(res.status==='requires_action'){this.authenticationOnly.set(true);this.mounted.set(true);this.ready.set(true);return;}
      if(!['requires_payment_method','requires_confirmation'].includes(res.status))throw new Error('Payment is unavailable');
      const dark=this.staff;
      const card=stripe.elements().create('card',{disableLink:dark,style:{base:{fontSize:'16px',color:dark?'#ececef':'#172334',iconColor:dark?'#a9abb3':'#647184','::placeholder':{color:dark?'#a0a1aa':'#8793a1'}},invalid:{color:dark?'#fca5a5':'#b42318',iconColor:dark?'#fca5a5':'#b42318'}}});this.card=card;this.fieldLoading.set(true);card.on('ready',()=>{if(this.current(g)&&this.card===card)this.fieldLoading.set(false);});card.on('change',event=>{if(this.current(g)&&this.card===card){this.ready.set(event.complete&&!event.error);this.cardError.set(event.error?.message??'');}});if(!this.cardHost)throw new Error('Payment field unavailable');card.mount(this.cardHost.nativeElement);this.mounted.set(true);
      // Failed iframe initialization must not leave a permanent disabled Pay button.
      setTimeout(()=>{if(this.current(g)&&this.card===card&&this.fieldLoading()){this.clearCard();this.error.set('The secure card field did not load. Try again.');}},15000);
    }catch{if(this.current(g)){this.clearCard();this.error.set('Unable to load payment. Please try again.');}}finally{if(this.current(g)){this.busy.set(false);this.stage.set(null);if(this.paid())void this.poll();}}}
  async pay(){if(this.busy()||this.paid()||this.fieldLoading()||!this.ready()||!this.stripe||!this.secret)return;const g=this.generation;this.busy.set(true);this.stage.set('pay');this.error.set('');this.card?.update({disabled:true});try{const out=await(this.card?this.stripe.confirmCardPayment(this.secret,{payment_method:{card:this.card}}):this.stripe.confirmCardPayment(this.secret));if(!this.current(g))return;if(out.error){this.error.set(out.error.message??'Payment was not confirmed. Please try again.');this.card?.update({disabled:false});if(!this.card){this.clearCard();}}else if(out.paymentIntent&&['succeeded','processing'].includes(out.paymentIntent.status)){this.paid.set(true);this.clearCard();}else{this.error.set('Payment was not confirmed. Please try again.');this.clearCard();}}catch{if(this.current(g)){this.error.set('We could not confirm your payment. Try again to securely resume the same purchase.');this.clearCard();}}finally{if(this.current(g)){this.busy.set(false);this.stage.set(null);if(this.paid())void this.poll();}}}
  private async readResult(){const g=this.generation;const res=await firstValueFrom(this.http.post<Result>(`${this.base}/result`,{requestId:this.requestId}));if(!this.current(g))return null;this.result.set(res);if(res.issued||res.blocked){this.paid.set(true);this.clearCard();}return res;}
  private async poll(){
    if(this.polling()||this.busy())return;const g=this.generation;this.polling.set(true);
    let attempt=0;
    try{while(this.current(g)&&this.paid()&&!this.result()?.issued&&!this.result()?.blocked){
      try{const res=await this.readResult();if(!res||res.issued||res.blocked){this.error.set('');return;}if(res.paymentState==='requires_payment_method'||res.paymentState==='requires_confirmation'||res.paymentState==='requires_action'){this.paid.set(false);this.error.set('Payment was not completed. Please try again.');return;}if(res.paymentState==='canceled'){this.resetCanceled();return;}}catch{/* temporary network failure; retain the same checkout identity */}
      if(!this.current(g))return;
      if(++attempt===10)this.error.set('This is taking longer than usual. Do not pay again. You can leave this page; confirmed payments are fulfilled by the server.');
      await new Promise(resolve=>setTimeout(resolve,attempt<8?2500:10000));
    }}finally{if(this.current(g))this.polling.set(false);}
  }
  private resetCanceled(){this.generation++;this.clearCard();this.requestId=crypto.randomUUID();this.attempted.set(false);this.paid.set(false);this.result.set(null);this.error.set('');this.cardError.set('');this.busy.set(false);this.stage.set(null);this.polling.set(false);}
  async cancelPurchase():Promise<boolean>{
    if(this.busy()||this.paid()||this.result()?.issued||this.result()?.blocked)return false;
    if(!this.attempted())return true;
    const g=this.generation;this.busy.set(true);this.stage.set('void');this.error.set('');
    try{const res=await firstValueFrom(this.http.post<{canceled:boolean}>(`${this.base}/cancel`,{requestId:this.requestId}));if(!this.current(g)||!res.canceled)return false;this.resetCanceled();return true;}
    catch{if(this.current(g)){this.error.set('Unable to cancel this payment. It may already be processing. Please check with the shop before paying again.');}return false;}
    finally{if(this.current(g)){this.busy.set(false);this.stage.set(null);}}
  }
  newPurchase(){if(!this.result()?.issued)return;this.resetCanceled();this.email.set('');}
  async lookup(){if(!this.showBalance||!this.info()?.canLookup||this.balanceBusy())return;this.balanceBusy.set(true);this.balance.set(null);this.balanceError.set('');try{const res=await firstValueFrom(this.http.post<Balance>(`${this.base}/balance`,{code:this.balanceCode().trim()}));if(!this.destroyed){this.balance.set(res);this.balanceCode.set('');}}catch{if(!this.destroyed)this.balanceError.set('Card not found or unavailable. Check the number and contact the shop if needed.');}finally{if(!this.destroyed)this.balanceBusy.set(false);}}
}
