export function checkoutTotals(cents, settings, member, method, zone, promo = 0) {
  const percent = Math.max(member ? settings?.memberDiscount || 0 : 0, promo);
  const discount = Math.round((cents * percent) / 100);
  const rate = settings?.zones?.find((entry) => entry.name === zone)?.fee ?? settings?.deliveryFee ?? 0;
  const free = settings?.freeAbove > 0 && cents >= Math.round(settings.freeAbove * 100);
  const shipping = method === 'pickup' || free ? 0 : Math.round(rate * 100);
  return {
    subtotal: cents / 100,
    discount: discount / 100,
    shipping: shipping / 100,
    total: (cents - discount + shipping) / 100,
  };
}
