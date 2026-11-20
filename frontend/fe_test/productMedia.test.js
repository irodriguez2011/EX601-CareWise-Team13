import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import catalog from '../../backend/carewise/products/catalog.json';
import { fsaStoreSearchUrl, productPhoto } from '../src/components/products/productMedia';

const ASSETS = join(process.cwd(), 'src', 'assets', 'products');   // tests run from frontend/

describe('productMedia (PRODUCTS-ADR-0004)', () => {
  it('every FSA-eligible catalog product has a photo', () => {
    const missing = catalog.products.filter((p) => p.fsa_eligible && !productPhoto(p.product_id));
    expect(missing.map((p) => p.product_id)).toEqual([]);
  });

  it('every photo in src/assets/products belongs to a catalog product and is credited', () => {
    const ids = new Set(catalog.products.map((p) => p.product_id));
    const photos = readdirSync(ASSETS).filter((f) => f.endsWith('.jpg'));
    expect(photos.filter((f) => !ids.has(f.replace(/\.jpg$/, '')))).toEqual([]);
    const credits = readFileSync(join(ASSETS, 'CREDITS.md'), 'utf8');
    expect(photos.filter((f) => !credits.includes(`\`${f}\``))).toEqual([]);
  });

  it('an unknown product has no photo', () => {
    expect(productPhoto('p-unknown')).toBeNull();
  });

  it('builds an FSA Store search link from the product name only', () => {
    expect(fsaStoreSearchUrl('SPF 50 & more')).toBe('https://fsastore.com/search?q=SPF%2050%20%26%20more');
  });
});
