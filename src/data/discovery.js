export const families = ['Floral', 'Fresh', 'Woody', 'Sweet', 'Amber', 'Aquatic'];
export const occasions = ['Everyday', 'Office', 'Evening', 'Special occasions'];
export const strengths = ['Light', 'Moderate', 'Bold'];
const patterns = [
  /floral|rose\b|jasmine|gardenia|peony|violet/i,
  /fresh|citrus|bergamot|lemon|grapefruit|mint/i,
  /wood|cedar|oud\b|vetiver/i,
  /sweet|vanilla|caramel|honey|praline/i,
  /amber|spicy|cinnamon|cardamom/i,
  /aquatic|marine|sea salt|ocean/i,
];
export function matchesScent(p, scent) {
  if (!scent) return true;
  return p.family === scent || !!patterns[families.indexOf(scent)]?.test(p.notes || '');
}
export function adviceUrl(info, preferences = []) {
  const phone = (info.phone || '0247283407').replace(/\D/g, '').replace(/^0/, '233');
  const notes = preferences.filter(Boolean).join(', ');
  return (
    'https://wa.me/' +
    phone +
    '?text=' +
    encodeURIComponent(
      'Hello Cianelle Luxe, could you help me choose a fragrance?' +
        (notes ? ' My preferences are ' + notes + '.' : ''),
    )
  );
}
