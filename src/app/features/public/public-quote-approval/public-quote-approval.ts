import { CommonModule, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  CheckCircle2,
  Clock3,
  CreditCard,
  Home,
  Loader2,
  OpscendIconComponent,
  Mail,
  Phone,
  ShieldCheck,
  Store,
  Wrench,
  XCircle,
} from '../../../core/ui/opscend-icon/index';

import { PublicBookingService } from '../../../core/public-booking/service';
import {
  PublicAvailabilitySlot,
  PublicQuoteApproval as PublicQuoteApprovalModel,
  PublicScheduleResponse,
} from '../../../core/public-booking/model';

@Component({
  selector: 'app-public-quote-approval',
  standalone: true,
  imports: [CommonModule, DatePipe, OpscendIconComponent],
  templateUrl: './public-quote-approval.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicQuoteApproval implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly publicBookingApi = inject(PublicBookingService);
  private depositSuccessRefreshAttempts = 0;

  readonly icons = {
    CheckCircle2,
    Clock3,
    CreditCard,
    Home,
    Loader2,
    Mail,
    Phone,
    ShieldCheck,
    Store,
    Wrench,
    XCircle,
  };

  readonly loading = signal(true);
  readonly actioning = signal<'accept' | 'decline' | 'deposit' | 'schedule' | null>(null);
  readonly quote = signal<PublicQuoteApprovalModel | null>(null);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly availabilityLoading = signal(false);
  readonly availabilityError = signal<string | null>(null);
  readonly availabilitySlots = signal<PublicAvailabilitySlot[]>([]);
  readonly selectedSlot = signal<PublicAvailabilitySlot | null>(null);
  readonly scheduledResult = signal<PublicScheduleResponse | null>(null);

  readonly token = computed(() => this.route.snapshot.paramMap.get('token') ?? '');

  readonly brandColor = computed(() => {
    const raw = this.quote()?.shop.primaryColor?.trim();
    return raw && /^#[0-9a-f]{6}$/i.test(raw) ? raw : '#111827';
  });

  readonly currentCustomerStep = computed(() => {
    const quote = this.quote();
    if (!quote) return 1;
    if (this.scheduledResult() || ['scheduled', 'converted'].includes(quote.status)) return 4;
    if (!this.isAcceptedStatus(quote.status)) return 1;
    if (quote.depositRequired && !this.isDepositPaid(quote)) return 2;
    return 3;
  });

  readonly brandTintColor = computed(() => `${this.brandColor()}14`);
  readonly brandRingColor = computed(() => `${this.brandColor()}2e`);

  readonly brandContrastColor = computed(() => {
    const hex = this.brandColor().replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.62 ? '#111827' : '#ffffff';
  });

  ngOnInit(): void {
    void this.loadQuote();
  }

  async loadQuote(): Promise<void> {
    const token = this.token();

    if (!token) {
      this.error.set('This quote link is missing or invalid.');
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    try {
      const quote = await firstValueFrom(this.publicBookingApi.getPublicQuote(token));
      this.quote.set(quote);
      this.applyDepositReturnNotice(quote);
      if (this.canSelfSchedule(quote)) {
        void this.loadAvailability(quote);
      }
    } catch {
      this.error.set('We could not find this quote. The link may be expired or invalid.');
    } finally {
      this.loading.set(false);
    }
  }

  async acceptQuote(): Promise<void> {
    const quote = this.quote();
    const token = this.token();

    if (!quote || !token || !this.canAccept(quote)) return;

    this.actioning.set('accept');
    this.error.set(null);
    this.notice.set(null);

    try {
      const response = await firstValueFrom(this.publicBookingApi.acceptPublicQuote(token));
      this.quote.set(response.data);
      this.notice.set(
        response.data.depositRequired && !response.data.depositPaidAt
          ? 'Quote accepted. Please pay the deposit to continue.'
          : 'Quote accepted. Choose an appointment time below.'
      );
      if (this.canSelfSchedule(response.data)) {
        void this.loadAvailability(response.data);
      }
    } catch {
      this.error.set('We could not accept this quote. Please contact the shop for help.');
    } finally {
      this.actioning.set(null);
    }
  }

  async declineQuote(): Promise<void> {
    const quote = this.quote();
    const token = this.token();

    if (!quote || !token || !this.canDecline(quote)) return;

    this.actioning.set('decline');
    this.error.set(null);
    this.notice.set(null);

    try {
      const response = await firstValueFrom(this.publicBookingApi.declinePublicQuote(token));
      this.quote.set(response.data);
      this.notice.set('Quote declined. Thanks for letting the shop know.');
    } catch {
      this.error.set('We could not decline this quote. Please contact the shop for help.');
    } finally {
      this.actioning.set(null);
    }
  }

  async payDeposit(): Promise<void> {
    const quote = this.quote();
    const token = this.token();

    if (!quote || !token || !this.canPayDeposit(quote)) return;

    this.actioning.set('deposit');
    this.error.set(null);
    this.notice.set(null);

    try {
      const response = await firstValueFrom(
        this.publicBookingApi.createPublicQuoteDepositCheckout(token)
      );

      window.location.href = response.url;
    } catch {
      this.error.set('We could not start the deposit payment. Please contact the shop for help.');
      this.actioning.set(null);
    }
  }

  private applyDepositReturnNotice(quote: PublicQuoteApprovalModel): void {
    const depositResult = this.route.snapshot.queryParamMap.get('deposit');

    if (depositResult === 'success') {
      if (this.isDepositPaid(quote)) {
        this.notice.set('Deposit paid. Choose an appointment time below to finish booking.');
        if (this.canSelfSchedule(quote)) {
          void this.loadAvailability(quote);
        }
        return;
      }

      this.notice.set('Deposit payment submitted. This page will update automatically once payment is confirmed.');
      this.scheduleDepositStatusRefresh();
    }

    if (depositResult === 'cancel') {
      this.notice.set('Deposit payment was canceled. You can restart payment when you are ready.');
    }
  }

  private scheduleDepositStatusRefresh(): void {
    if (this.depositSuccessRefreshAttempts >= 6) return;

    this.depositSuccessRefreshAttempts += 1;

    window.setTimeout(() => {
      void this.refreshDepositStatusAfterReturn();
    }, 2500);
  }

  private async refreshDepositStatusAfterReturn(): Promise<void> {
    const token = this.token();
    if (!token) return;

    try {
      const quote = await firstValueFrom(this.publicBookingApi.getPublicQuote(token));
      this.quote.set(quote);

      if (this.isDepositPaid(quote)) {
        this.notice.set('Deposit paid. Choose an appointment time below to finish booking.');
        return;
      }

      this.scheduleDepositStatusRefresh();
    } catch {
      // Keep the current quote displayed. The customer can refresh or contact the shop if needed.
    }
  }


  canSelfSchedule(quote: PublicQuoteApprovalModel): boolean {
    if (quote.requiresManualReview || quote.confidence !== 'template_confirmed' || !quote.estimatedTotalCents || quote.estimatedTotalCents <= 0) return false;
    if (['scheduled', 'converted', 'declined', 'expired', 'canceled'].includes(String(quote.status))) {
      return false;
    }

    if (quote.depositRequired && !this.isDepositPaid(quote)) {
      return false;
    }

    return ['accepted', 'deposit_paid'].includes(String(quote.status));
  }

  async loadAvailability(quote: PublicQuoteApprovalModel = this.quote()!): Promise<void> {
    if (!quote?.shop?.slug || !this.canSelfSchedule(quote) || this.scheduledResult()) return;

    this.availabilityLoading.set(true);
    this.availabilityError.set(null);

    try {
      const response = await firstValueFrom(
        this.publicBookingApi.getAvailability(quote.shop.slug, {
          quoteId: quote.quoteId,
          days: 14,
          slotMinutes: 15,
        })
      );
      this.availabilitySlots.set(response.data);

      const selected = this.selectedSlot();
      if (selected && !response.data.some((slot) => this.sameSlot(slot, selected))) {
        this.selectedSlot.set(null);
      }
    } catch {
      this.availabilityError.set('We could not load appointment times. Please try again.');
    } finally {
      this.availabilityLoading.set(false);
    }
  }

  selectSlot(slot: PublicAvailabilitySlot): void {
    this.selectedSlot.set(slot);
    this.availabilityError.set(null);
  }

  async scheduleSelectedSlot(): Promise<void> {
    const quote = this.quote();
    const slot = this.selectedSlot();

    if (!quote || !slot || !quote.shop.slug || !this.canSelfSchedule(quote)) return;

    const address = quote.request.address;
    if (quote.serviceMode === 'on_site' && (!address?.line1 || !address.city || !address.state || !address.postalCode)) {
      this.availabilityError.set('This on-site quote is missing a complete service address. Please contact the shop so they can update it.');
      return;
    }

    this.actioning.set('schedule');
    this.availabilityError.set(null);
    this.error.set(null);

    try {
      const response = await firstValueFrom(
        this.publicBookingApi.schedule(quote.shop.slug, {
          quoteId: quote.quoteId,
          startAt: slot.startAt,
          endAt: slot.endAt,
          candidateType: slot.candidateType === 'contractor' ? 'contractor' : 'internal',
          assignedUserId: slot.assignedUserId,
          contractorId: slot.contractorId,
          customer: {
            name: quote.customer.name ?? undefined,
            email: quote.customer.email ?? undefined,
            phone: quote.customer.phone ?? undefined,
          },
          address: quote.serviceMode === 'on_site' && address?.line1 && address.city && address.state && address.postalCode
            ? {
                label: address.label ?? undefined,
                line1: address.line1,
                line2: address.line2 ?? undefined,
                city: address.city,
                state: address.state,
                postalCode: address.postalCode,
                country: address.country ?? 'US',
                notes: address.notes ?? undefined,
              }
            : undefined,
          notes: quote.request.customerNotes ?? undefined,
        })
      );

      this.scheduledResult.set(response);
      this.availabilitySlots.set([]);
      this.selectedSlot.set(null);
      this.notice.set('Your repair appointment is scheduled. You are all set!');
      await this.loadQuote();
    } catch (err: any) {
      const code = err?.error?.error;
      if (code === 'slot_no_longer_available') {
        this.availabilityError.set('That appointment time was just taken. Please choose another time.');
        await this.loadAvailability(quote);
      } else if (code === 'quote_already_scheduled') {
        this.availabilityError.set('This quote has already been scheduled. Refresh the page to see the latest status.');
      } else {
        this.availabilityError.set('We could not schedule that appointment. Please try another time or contact the shop.');
      }
    } finally {
      this.actioning.set(null);
    }
  }

  slotDayLabel(slot: PublicAvailabilitySlot): string {
    return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(slot.startAt));
  }

  slotTimeLabel(slot: PublicAvailabilitySlot): string {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(slot.startAt));
  }

  sameSlot(a: PublicAvailabilitySlot, b: PublicAvailabilitySlot): boolean {
    return a.startAt === b.startAt && a.endAt === b.endAt && a.assignedUserId === b.assignedUserId && a.contractorId === b.contractorId;
  }

  isSelectedSlot(slot: PublicAvailabilitySlot): boolean {
    const selected = this.selectedSlot();
    return Boolean(selected && this.sameSlot(slot, selected));
  }

  trackingUrl(result: PublicScheduleResponse): string | null {
    return result.publicTrackingToken ? `/track/${encodeURIComponent(result.publicTrackingToken)}` : null;
  }


  quoteLineItems(quote: PublicQuoteApprovalModel): Array<{ id: string; type: string; name: string; description: string | null; quantity: number; unitPriceCents: number; lineTotalCents: number }> {
    return Array.isArray((quote as any).lineItems) ? (quote as any).lineItems : [];
  }

  quoteSubtotalFromItems(quote: PublicQuoteApprovalModel): number {
    return this.quoteLineItems(quote)
      .filter((item) => item.type !== 'discount')
      .reduce((sum, item) => sum + Math.max(0, Number(item.lineTotalCents ?? 0)), 0);
  }

  quoteDiscountFromItems(quote: PublicQuoteApprovalModel): number {
    return this.quoteLineItems(quote)
      .filter((item) => item.type === 'discount')
      .reduce((sum, item) => sum + Math.abs(Number(item.lineTotalCents ?? 0)), 0);
  }

  lineItemDisplayTotal(item: { lineTotalCents: number }): string {
    return this.money(Math.abs(Number(item.lineTotalCents ?? 0)));
  }

  canPayDeposit(quote: PublicQuoteApprovalModel): boolean {
    if (quote.requiresManualReview || quote.confidence !== 'template_confirmed' || !quote.estimatedTotalCents || quote.estimatedTotalCents <= 0) return false;
    return Boolean(
      quote.depositRequired &&
      !quote.depositPaidAt &&
      quote.depositAmountCents &&
      quote.depositAmountCents > 0 &&
      ['accepted', 'deposit_pending'].includes(String(quote.status))
    );
  }

  isDepositPaid(quote: PublicQuoteApprovalModel): boolean {
    return Boolean(quote.depositPaidAt || quote.status === 'deposit_paid');
  }

  depositDisplayAmount(quote: PublicQuoteApprovalModel): string {
    return this.money(quote.depositPaidAmountCents ?? quote.depositAmountCents);
  }

  canAccept(quote: PublicQuoteApprovalModel): boolean {
    if (quote.requiresManualReview || quote.confidence !== 'template_confirmed' || !quote.estimatedTotalCents || quote.estimatedTotalCents <= 0) return false;
    return ['quoted', 'sent'].includes(String(quote.status));
  }

  canDecline(quote: PublicQuoteApprovalModel): boolean {
    return ![
      'accepted',
      'deposit_pending',
      'deposit_paid',
      'declined',
      'expired',
      'canceled',
      'scheduled',
      'converted',
    ].includes(String(quote.status));
  }

  isAcceptedStatus(status: string): boolean {
    return ['accepted', 'deposit_pending', 'deposit_paid', 'scheduled', 'converted'].includes(status);
  }

  isDeclinedStatus(status: string): boolean {
    return status === 'declined';
  }

  isClosedStatus(status: string): boolean {
    return ['expired', 'canceled'].includes(status);
  }

  statusLabel(status: string): string {
    const labels: Record<string, string> = {
      draft: 'Draft',
      quote_requested: 'Requested',
      quoted: 'Quoted',
      sent: 'Sent',
      accepted: 'Accepted',
      declined: 'Declined',
      deposit_pending: 'Deposit pending',
      deposit_paid: 'Deposit paid',
      scheduled: 'Scheduled',
      converted: 'Converted',
      expired: 'Expired',
      canceled: 'Canceled',
    };

    return labels[status] ?? status;
  }

  deviceLabel(quote: PublicQuoteApprovalModel): string {
    return [quote.brand, quote.model].filter(Boolean).join(' ') || quote.category || 'Device';
  }

  serviceModeLabel(mode: string): string {
    return mode === 'on_site' ? 'On-site service' : 'In-shop / meetup';
  }

  money(cents: number | null | undefined): string {
    if (cents === null || cents === undefined) return '—';

    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(cents / 100);
  }

  shopInitials(name: string | null | undefined): string {
    const parts = String(name ?? 'Shop')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2);

    return (parts.map((part) => part[0]?.toUpperCase()).join('') || 'S').slice(0, 2);
  }

  shopAddressLines(quote: PublicQuoteApprovalModel): string[] {
    const shop = quote.shop;
    const cityLine = [shop.addressCity, shop.addressState, shop.addressPostalCode]
      .filter(Boolean)
      .join(', ')
      .replace(', ', ', ');

    return [shop.addressLine1, shop.addressLine2, cityLine, shop.addressCountry]
      .filter((line): line is string => Boolean(line));
  }

  requestAddressLines(quote: PublicQuoteApprovalModel): string[] {
    const address = quote.request.address;

    if (!address) return [];

    const cityLine = [address.city, address.state, address.postalCode]
      .filter(Boolean)
      .join(', ')
      .replace(', ', ', ');

    return [address.line1, address.line2, cityLine, address.country]
      .filter((line): line is string => Boolean(line));
  }
}

