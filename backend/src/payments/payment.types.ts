export interface PaymentOrder {
  orderId: string;
  amount: number;
  currency: string;
  bookingReference: string;
  keyId: string | null;
}

export interface PaymentVerificationInput {
  orderId: string;
  paymentId: string;
  signature: string;
}
