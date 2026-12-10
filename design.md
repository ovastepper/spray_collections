# Cianelle Luxe storefront

Use a clean, minimal design for the existing storefront and administration routes. Let actual fragrance photography provide most of the color. Use the brass tone sparingly for focus, selection, and links.

- **Storefront.** Use full-width hero photography with the whole bottle visible and the copy over a clear, dark area. Follow with a compact collection index and a product grid. Browse pages put search and filters directly above results. Avoid decorative badges.
- **Content.** Give the story and contact pages compact introductions, readable line lengths, and plain links or contact information.
- **Transactions.** Use one primary action in the bag, checkout, and account dialogs. Keep prices alongside product names. Put delivery fields in checkout and retain keyboard access to each dialog.
- **Administration.** Use the same typography and color in a denser layout, with a clear distinction between navigation, inventory, and order controls. Use status colors only for their corresponding states.
- **Typography.** Use the existing Inter stack at system fallback weights. Use large, tight but readable headings for the homepage and smaller display sizes for functional screens.
- **Surfaces.** Use warm white for the page, lightly tinted sections, charcoal type, and thin rules. Reserve fill and accents for actions and status.
- **Motion.** Use short color transitions. Honor reduced motion and avoid automatic transitions between featured photographs.

The shared palette, type, spacing, and shape tokens live in `tokens.css`. Shared component styles live in `src/storefront.css`. Existing catalogue, authentication, order, and admin rules remain the source of truth.
