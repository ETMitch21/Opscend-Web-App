
import { Component, OnInit, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import {
  FormBuilder,
  FormControl,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Router } from '@angular/router';

import { BookingAdminService } from '../../../core/booking/service';
import {
  BookingSettings,
  BookingSettingsPatch,
} from '../../../core/booking/model';
import { SettingsLayoutComponent } from '../settings-layout/settings-layout';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';
type BookingSettingsTab = 'general' | 'pricing' | 'scheduling' | 'embed';

@Component({
  selector: 'app-shop-bookings',
  standalone: true,
  imports: [SettingsLayoutComponent, ReactiveFormsModule],
  templateUrl: './shop-bookings.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './shop-bookings.scss',
})
export class ShopBookingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly bookingApi = inject(BookingAdminService);
  private readonly router = inject(Router);

  readonly techSpecsCategoryOptions = [
    'Smartphones',
    'Desktops',
    'Displays',
    'Tablets',
    'Smartwatches',
    'GPUs',
    'Laptops',
  ];

  readonly loading = signal(true);
  readonly saveState = signal<SaveState>('idle');
  readonly error = signal<string | null>(null);
  readonly activeTab = signal<BookingSettingsTab>('general');
  readonly settings = signal<BookingSettings | null>(null);

  readonly selectedPublicCatalogCategoryCount = computed(
    () =>
      this.linesToArray(
        this.settingsForm.controls.publicCatalogCategories.value,
      ).length,
  );

  readonly publicBookingUrl = computed(() => {
    const settings = this.settings() as (BookingSettings & {
      shopSlug?: string | null;
    }) | null;
    const slug = settings?.shopSlug?.trim();
    return slug
      ? `${this.publicAppOrigin()}/book/${encodeURIComponent(slug)}`
      : '';
  });

  readonly iframeCode = computed(() => {
    const url = this.publicBookingUrl();
    return url
      ? `<iframe src="${url}" width="100%" height="850" style="border:0; border-radius:24px;" loading="lazy" title="Repair quote"></iframe>`
      : '';
  });

  readonly launcherUrl = computed(() => {
    const url = this.publicBookingUrl();
    return url ? `${url}/launcher?category=Smartphones` : '';
  });

  readonly launcherIframeCode = computed(() => {
    const url = this.launcherUrl();
    return url
      ? `<iframe src="${url}" width="100%" height="58" style="border:0; background:transparent; overflow:hidden;" scrolling="no" loading="eager" title="Get my repair price"></iframe>`
      : '';
  });

  readonly settingsForm = this.fb.group({
    enabled: [false],
    embedEnabled: [true],

    defaultMarkupMultiplier: [1.8, [Validators.required, Validators.min(0.01)]],
    defaultLaborDollars: [40, [Validators.required, Validators.min(0)]],
    roundingMode: ['nearest_nine', Validators.required],

    publicCatalogCategories: new FormControl('', { nonNullable: true }),

    minimumRetailDollars: [null as number | null],
    minimumAutomaticQuoteDollars: [null as number | null, Validators.min(0)],
    maximumRetailDollars: [null as number | null],

    defaultDepositMode: ['none'],
    defaultDepositAmountDollars: [null as number | null, Validators.min(0.01)],
    defaultDepositShippingDollars: [5, [Validators.required, Validators.min(0)]],
    defaultDepositIncludeProcessingFees: [true],
    defaultDepositIncludeInstantPayoutFee: [false],
    depositProcessingFeePercent: [2.9, [Validators.required, Validators.min(0)]],
    depositProcessingFeeFixedDollars: [0.3, [Validators.required, Validators.min(0)]],
    depositInstantPayoutFeePercent: [1, [Validators.required, Validators.min(0)]],

    sameDayEnabled: [true],
    sameDayCutoffTime: ['14:00'],
    sameDayBufferMins: [120, [Validators.required, Validators.min(0)]],

    inStockLeadDays: [0, [Validators.required, Validators.min(0)]],
    outOfStockLeadDays: [2, [Validators.required, Validators.min(0)]],
    notCarriedLeadDays: [2, [Validators.required, Validators.min(0)]],
    manualReviewLeadDays: [2, [Validators.required, Validators.min(0)]],

    defaultDurationMins: [60, [Validators.required, Validators.min(5)]],
    quoteExpirationHours: [24, [Validators.required, Validators.min(1)]],
    quoteDisclaimer: [''],
    allowedEmbedOriginsText: [''],
  });

  ngOnInit(): void {
    void this.loadSettings();
  }

  setActiveTab(tab: BookingSettingsTab): void {
    this.activeTab.set(tab);
  }

  goToRepairPricing(): void {
    void this.router.navigate(['/settings/shop/repair-pricing']);
  }

  isPublicCatalogCategorySelected(category: string): boolean {
    return this.linesToArray(
      this.settingsForm.controls.publicCatalogCategories.value,
    ).includes(category);
  }

  togglePublicCatalogCategory(category: string): void {
    const selected = new Set(
      this.linesToArray(
        this.settingsForm.controls.publicCatalogCategories.value,
      ),
    );

    if (selected.has(category)) selected.delete(category);
    else selected.add(category);

    this.settingsForm.controls.publicCatalogCategories.setValue(
      this.techSpecsCategoryOptions
        .filter((option) => selected.has(option))
        .join('\n'),
    );
  }

  private async loadSettings(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      const settings = await firstValueFrom(this.bookingApi.getSettings());
      this.settings.set(settings);
      this.patchSettingsForm(settings);
    } catch (error) {
      console.error(error);
      this.error.set('Could not load public booking settings.');
    } finally {
      this.loading.set(false);
    }
  }

  saveSettings(): void {
    if (this.settingsForm.invalid) {
      this.settingsForm.markAllAsTouched();
      return;
    }

    const raw = this.settingsForm.getRawValue();
    if (
      raw.defaultDepositMode === 'custom' &&
      this.optionalDollarsToCents(raw.defaultDepositAmountDollars) == null
    ) {
      this.settingsForm.controls.defaultDepositAmountDollars.markAsTouched();
      this.error.set('Enter a fixed deposit amount before saving.');
      return;
    }

    this.saveState.set('saving');
    this.error.set(null);

    const body: BookingSettingsPatch = {
      enabled: Boolean(raw.enabled),
      embedEnabled: Boolean(raw.embedEnabled),
      defaultMarkupMultiplier: Number(raw.defaultMarkupMultiplier ?? 1.8),
      defaultLaborCents: this.dollarsToCents(raw.defaultLaborDollars),
      roundingMode: raw.roundingMode as BookingSettingsPatch['roundingMode'],
      publicCatalogCategories: this.linesToArray(raw.publicCatalogCategories),
      minimumAutomaticQuoteCents: this.optionalDollarsToCents(raw.minimumAutomaticQuoteDollars),
      minimumRetailCents:
        raw.minimumRetailDollars == null
          ? null
          : this.dollarsToCents(raw.minimumRetailDollars),
      maximumRetailCents:
        raw.maximumRetailDollars == null
          ? null
          : this.dollarsToCents(raw.maximumRetailDollars),
      defaultDepositMode: raw.defaultDepositMode as BookingSettingsPatch['defaultDepositMode'],
      defaultDepositAmountCents:
        raw.defaultDepositMode === 'custom'
          ? this.optionalDollarsToCents(raw.defaultDepositAmountDollars)
          : null,
      defaultDepositShippingCents: this.dollarsToCents(
        raw.defaultDepositShippingDollars,
      ),
      defaultDepositIncludeProcessingFees: Boolean(
        raw.defaultDepositIncludeProcessingFees,
      ),
      defaultDepositIncludeInstantPayoutFee: Boolean(
        raw.defaultDepositIncludeInstantPayoutFee,
      ),
      depositProcessingFeeBps: this.percentToBps(
        raw.depositProcessingFeePercent,
      ),
      depositProcessingFeeFixedCents: this.dollarsToCents(
        raw.depositProcessingFeeFixedDollars,
      ),
      depositInstantPayoutFeeBps: this.percentToBps(
        raw.depositInstantPayoutFeePercent,
      ),
      sameDayEnabled: Boolean(raw.sameDayEnabled),
      sameDayCutoffMin: this.timeToMinutes(raw.sameDayCutoffTime),
      sameDayBufferMins: Number(raw.sameDayBufferMins ?? 120),
      inStockLeadDays: Number(raw.inStockLeadDays ?? 0),
      outOfStockLeadDays: Number(raw.outOfStockLeadDays ?? 2),
      notCarriedLeadDays: Number(raw.notCarriedLeadDays ?? 2),
      manualReviewLeadDays: Number(raw.manualReviewLeadDays ?? 2),
      defaultDurationMins: Number(raw.defaultDurationMins ?? 60),
      quoteExpirationHours: Number(raw.quoteExpirationHours ?? 24),
      quoteDisclaimer: this.nullableTrim(raw.quoteDisclaimer),
      allowedEmbedOrigins: this.linesToArray(raw.allowedEmbedOriginsText),
    };

    this.bookingApi.updateSettings(body).subscribe({
      next: (settings) => {
        this.settings.set(settings);
        this.patchSettingsForm(settings);
        this.saveState.set('saved');
        window.setTimeout(() => {
          if (this.saveState() === 'saved') this.saveState.set('idle');
        }, 1800);
      },
      error: (error) => {
        console.error(error);
        this.saveState.set('error');
        this.error.set('Could not save booking settings.');
      },
    });
  }

  copyIframeCode(): void {
    this.copyEmbedCode(this.iframeCode(), 'Could not copy iframe code.');
  }

  copyLauncherIframeCode(): void {
    this.copyEmbedCode(
      this.launcherIframeCode(),
      'Could not copy quick quote launcher code.',
    );
  }

  private copyEmbedCode(code: string, errorMessage: string): void {
    if (!code || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(code).catch((error) => {
      console.error(errorMessage, error);
    });
  }

  minutesToTime(value: number | null | undefined): string {
    if (value == null) return '';
    const hours = Math.floor(value / 60);
    const minutes = value % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }

  private patchSettingsForm(settings: BookingSettings): void {
    this.settingsForm.patchValue({
      enabled: settings.enabled,
      embedEnabled: settings.embedEnabled,
      defaultMarkupMultiplier: Number(settings.defaultMarkupMultiplier),
      defaultLaborDollars: this.centsToDollars(settings.defaultLaborCents),
      roundingMode: settings.roundingMode,
      publicCatalogCategories: (settings.publicCatalogCategories ?? []).join(
        '\n',
      ),
      minimumAutomaticQuoteDollars: settings.minimumAutomaticQuoteCents == null ? null : this.centsToDollars(settings.minimumAutomaticQuoteCents),
      minimumRetailDollars:
        settings.minimumRetailCents == null
          ? null
          : this.centsToDollars(settings.minimumRetailCents),
      maximumRetailDollars:
        settings.maximumRetailCents == null
          ? null
          : this.centsToDollars(settings.maximumRetailCents),
      defaultDepositMode: settings.defaultDepositMode ?? 'none',
      defaultDepositAmountDollars:
        settings.defaultDepositAmountCents == null
          ? null
          : this.centsToDollars(settings.defaultDepositAmountCents),
      defaultDepositShippingDollars: this.centsToDollars(
        settings.defaultDepositShippingCents ?? 500,
      ),
      defaultDepositIncludeProcessingFees:
        settings.defaultDepositIncludeProcessingFees ?? true,
      defaultDepositIncludeInstantPayoutFee:
        settings.defaultDepositIncludeInstantPayoutFee ?? false,
      depositProcessingFeePercent:
        Number(settings.depositProcessingFeeBps ?? 290) / 100,
      depositProcessingFeeFixedDollars: this.centsToDollars(
        settings.depositProcessingFeeFixedCents ?? 30,
      ),
      depositInstantPayoutFeePercent:
        Number(settings.depositInstantPayoutFeeBps ?? 100) / 100,
      sameDayEnabled: settings.sameDayEnabled,
      sameDayCutoffTime: this.minutesToTime(settings.sameDayCutoffMin),
      sameDayBufferMins: settings.sameDayBufferMins,
      inStockLeadDays: settings.inStockLeadDays,
      outOfStockLeadDays: settings.outOfStockLeadDays,
      notCarriedLeadDays: settings.notCarriedLeadDays,
      manualReviewLeadDays: settings.manualReviewLeadDays,
      defaultDurationMins: settings.defaultDurationMins,
      quoteExpirationHours: settings.quoteExpirationHours,
      quoteDisclaimer: settings.quoteDisclaimer ?? '',
      allowedEmbedOriginsText: settings.allowedEmbedOrigins.join('\n'),
    });
  }

  private publicAppOrigin(): string {
    if (typeof window === 'undefined' || !window.location?.origin) {
      return 'https://app.opscend.com';
    }
    return window.location.origin.replace(/\/$/, '');
  }

  private timeToMinutes(value: string | null | undefined): number | null {
    if (!value) return null;
    const [hoursRaw, minutesRaw] = value.split(':');
    const hours = Number(hoursRaw);
    const minutes = Number(minutesRaw);
    return Number.isFinite(hours) && Number.isFinite(minutes)
      ? hours * 60 + minutes
      : null;
  }

  private dollarsToCents(value: number | string | null | undefined): number {
    return Math.round(Number(value ?? 0) * 100);
  }

  private centsToDollars(value: number): number {
    return Math.round(value) / 100;
  }

  private optionalDollarsToCents(
    value: number | string | null | undefined,
  ): number | null {
    if (value == null || value === '') return null;
    const amount = Number(value);
    return Number.isFinite(amount) && amount > 0
      ? Math.round(amount * 100)
      : null;
  }

  private percentToBps(
    value: number | string | null | undefined,
  ): number {
    const percent = Number(value ?? 0);
    return Number.isFinite(percent) ? Math.max(0, Math.round(percent * 100)) : 0;
  }

  private nullableTrim(value: string | null | undefined): string | null {
    const trimmed = String(value ?? '').trim();
    return trimmed || null;
  }

  private linesToArray(value: string | null | undefined): string[] {
    return String(value ?? '')
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean);
  }
}
