import { registerAs } from '@nestjs/config';

/**
 * Payment gateway settings. The defaults point at the SANDBOX of each gateway.
 * eSewa's UAT merchant (EPAYTEST + its secret) is public and shared by everyone;
 * Khalti needs your own key from https://test-admin.khalti.com.
 */
export default registerAs('payment', () => ({
  // Where the browser is sent after a payment (the React app).
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173',
  // This API as the BROWSER reaches it; gateways redirect the user here.
  publicApiUrl: process.env.PUBLIC_API_URL ?? 'http://localhost:3000',
  // Prices are stored in USD cents; the gateways charge NPR paisa.
  // 1 keeps sandbox amounts small (a $10 ticket is charged Rs 10).
  nprPerUsd: Number(process.env.PAYMENT_NPR_PER_USD ?? 1),
  // How long a gateway call may take before we give up.
  timeoutMs: Number(process.env.PAYMENT_TIMEOUT_MS ?? 10_000),

  esewa: {
    formUrl:
      process.env.ESEWA_FORM_URL ??
      'https://rc-epay.esewa.com.np/api/epay/main/v2/form',
    statusUrl:
      process.env.ESEWA_STATUS_URL ??
      'https://rc.esewa.com.np/api/epay/transaction/status/',
    productCode: process.env.ESEWA_PRODUCT_CODE ?? 'EPAYTEST',
    secretKey: process.env.ESEWA_SECRET_KEY ?? '8gBm/:&EnhH.1/q',
  },

  khalti: {
    baseUrl: process.env.KHALTI_BASE_URL ?? 'https://dev.khalti.com/api/v2',
    secretKey: process.env.KHALTI_SECRET_KEY ?? '',
  },
}));
