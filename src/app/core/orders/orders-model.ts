export type FulfillmentStatus = 'fulfilled' | 'unfulfilled';
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded' | 'voided';
export type OrderSource = 'pos' | 'booking' | 'online';
export type PaymentMethod = 'cash' | 'card' | 'other' | 'stripe';
export type RecordedPaymentMethod = PaymentMethod | 'gift_card';
export type OrderItemType = 'product' | 'service';
export type OrderPaymentType = 'payment' | 'refund';

export interface OrderItem {
  id: string;
  type: OrderItemType;
  productId: string | null;
  name: string;
  sku: string | null;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  notes: string | null;
}

export interface OrderPayment {
  id: string;
  type: OrderPaymentType;
  method: RecordedPaymentMethod;
  reference: string | null;
  amountCents: number;
  tipCents?: number;
  note: string | null;
  createdAt: string;
  createdBy: string;
}

export interface OrderTotals {
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  paidCents: number;
  refundedCents: number;
  balanceCents: number;
}

export interface OrderExternalRefs {
  stripePaymentIntentId: string | null;
  stripeChargeId: string | null;
  bookingId: string | null;
  sourceOrderId: string | null;
}

export interface Order {
  id: string;
  shopId: string;
  orderNumber: string;
  sequence: number;
  customerId: string | null;
  source: OrderSource;
  fulfillmentStatus: FulfillmentStatus;
  paymentStatus: PaymentStatus;
  tags: string[];
  notes: string | null;
  items: OrderItem[];
  payments: OrderPayment[];
  totals: OrderTotals;
  externalRefs: OrderExternalRefs;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string | null;
}

export interface OrderListResponse {
  data: Order[];
  nextCursor: string | null;
}

export interface OrderListParams {
  limit?: number;
  cursor?: string | null;
  customerId?: string;
  paymentStatus?: PaymentStatus;
  fulfillmentStatus?: FulfillmentStatus;
  tag?: string;
  search?: string;
  createdFrom?: string;
  createdTo?: string;
}

export interface CreateOrderItemPayload {
  type: OrderItemType;
  productId?: string | null;
  name: string;
  sku?: string | null;
  quantity: number;
  unitPriceCents: number;
  notes?: string | null;
}

export interface CreateOrderPayload {
  shopId?: string;
  customerId?: string | null;
  source?: OrderSource;
  tags?: string[];
  notes?: string | null;
  externalRefs?: Partial<OrderExternalRefs>;
  items: CreateOrderItemPayload[];
  discountCents?: number;
}

export interface ReplaceOrderItemsPayload {
  items: CreateOrderItemPayload[];
  discountCents?: number;
}

export interface PatchOrderPayload {
  customerId?: string | null;
  fulfillmentStatus?: FulfillmentStatus;
  tags?: string[];
  notes?: string | null;
  externalRefs?: Partial<OrderExternalRefs>;
}

export interface CreatePaymentPayload {
  amountCents: number;
  method: PaymentMethod;
  reference?: string | null;
  note?: string | null;
}

export interface CreateRefundPayload {
  amountCents: number;
  method: PaymentMethod;
  reference?: string | null;
  note?: string | null;
}

export interface CreateStripePaymentIntentPayload {
  amountCents?: number;
  customerEmail?: string;
  description?: string;
}

export interface CreateStripePaymentIntentResponse {
  ok: true;
  orderId: string;
  paymentIntentId: string;
  clientSecret: string | null;
  status: string;
  amountCents: number;
}

export interface RecordStripePaymentPayload {
  paymentIntentId: string;
}

export interface CreateStripeRefundPayload {
  amountCents: number;
  reason?: 'duplicate' | 'fraudulent' | 'requested_by_customer';
}