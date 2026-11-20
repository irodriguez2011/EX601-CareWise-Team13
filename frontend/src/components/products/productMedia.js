// Product photos and the "Find on FSA Store" link (PRODUCTS-ADR-0004).
//
// Photos live in src/assets/products/<product_id>.jpg (free Unsplash photos, credited in
// CREDITS.md there). Vite collects them at build time, so each one gets a content-hashed
// URL and the browser never shows a stale copy. A product with no photo gets null and the
// card keeps its plain placeholder.
const PHOTOS = import.meta.glob('../../assets/products/*.jpg', { eager: true, import: 'default' });

export function productPhoto(productId) {
  return PHOTOS[`../../assets/products/${productId}.jpg`] ?? null;
}

// A search on FSA Store, not a fixed product page: our catalog items are generic
// ("Dental night guard"), so a search shows the member the real options to buy.
// Only the product name goes in the URL, never anything about the member.
export const FSA_STORE_SEARCH = 'https://fsastore.com/search';

export function fsaStoreSearchUrl(productName) {
  return `${FSA_STORE_SEARCH}?q=${encodeURIComponent(productName)}`;
}
