import type { PaymentInstructions } from '../types';

/**
 * Sends the browser to the gateway's payment page. Khalti gives a URL to
 * open; eSewa needs a signed form POSTed from the browser. Either way the
 * page leaves the app, and the gateway brings the user back to #/payment/:id.
 */
export function startPayment(payment: PaymentInstructions): void {
  if (payment.type === 'redirect') {
    window.location.assign(payment.url);
    return;
  }

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = payment.url;
  for (const [name, value] of Object.entries(payment.fields)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}
