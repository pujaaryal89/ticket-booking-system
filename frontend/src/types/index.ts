// Shapes returned by the backend API. Money is always in integer cents (USD).

export interface Tier {
  id: number;
  name: string;
  priceCents: number;
  available: number;
}

export type PaymentMethod = 'esewa' | 'khalti';

export type BookingStatus = 'pending' | 'confirmed' | 'failed' | 'expired';

export interface CreateBookingRequest {
  tierId: number;
  quantity: number;
  paymentMethod: PaymentMethod;
}

/** How the browser reaches the gateway (eSewa posts a form, Khalti redirects). */
export type PaymentInstructions =
  | { type: 'redirect'; url: string }
  | { type: 'form'; url: string; fields: Record<string, string> };

export interface Booking {
  id: number;
  tierId: number;
  quantity: number;
  amountCents: number;
  status: BookingStatus;
  paymentMethod: PaymentMethod;
  paymentReference: string | null;
  createdAt: string;
  /** Set while `pending`: where to send the user to pay. */
  payment: PaymentInstructions | null;
}

/** One page of a list endpoint. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export type Role = 'user' | 'admin';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: Role;
}

export interface AuthResponse {
  accessToken: string;
  /** Token lifetime in seconds. */
  expiresIn: number;
  user: AuthUser;
}

export interface TierInput {
  name: string;
  priceCents: number;
  available: number;
}
