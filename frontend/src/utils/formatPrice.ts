const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

/** All prices are displayed in USD, whatever the user's locale. */
export function formatPrice(cents: number): string {
  return usd.format(cents / 100);
}
