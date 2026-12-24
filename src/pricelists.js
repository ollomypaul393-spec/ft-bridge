/**
 * Official price lists. A shop's list here is written into its settings ONCE (per `seed` name),
 * so later changes the admin makes in "Services & prices" are kept.
 * Prices are for washing ("Kufua" = wash & iron) unless shown otherwise.
 */
const K = 'Kufua', H = 'House hold';
const ht = [
  // ---- KUFUA (left column) ----
  ['Suit', 6000], ['S/Suit', 4000], ['S/Coat', 4000], ['L/Suit', 5000], ['L/Coat', 4000], ['Shirt', 2000], ['T-Shirt', 2000],
  ['Trouser', 2000], ['Pensi', 2000], ['Vest', 2000], ['Boxer', 2000], ['Blouse', 2000], ['Gown', 5000], ['Coat', 5000],
  ['Coat Jeans', 5000], ['Socks', 1000], ['Dera', 3000], ['Mtandio', 2000], ['Kanga', 2000], ['Shela Kubwa', 20000],
  ['Shela Ndogo', 15000], ['Towel Kubwa', 4000], ['Towel Ndogo', 3000], ['Bed Sheet', 3000], ['Pillow', 1000],
  ['Bed Cover Kubwa', 8000], ['Bed Cover Ndogo', 6000], ['Blanket Kubwa', 8000], ['Blanket Ndogo', 7000],
  // ---- KUFUA (right column) ----
  ['Leather Jacket', 10000], ['Leather Cap', 5000], ['Bag', 3000], ['Viatu', 5000], ['Tight', 2000], ['Shumizi', 2000],
  ['Cap', 2000], ['Kanzu', 5000], ['Spy Coat', 6000], ['Linen Shirt', 3000], ['Combat', 7000], ['Sweta', 3000],
  ['Joho', 5000], ['Pajama', 3000], ['Truck Suit', 5000], ['Baibui', 3000], ['Jacket Kubwa', 5000], ['Jacket Ndogo', 3000],
  ['Tie', 1000], ['Pazia Kubwa', 4000], ['Pazia Ndogo', 4000], ['Pazia Nyepesi', 3000], ['Skert', 2000],
  ['L/Kitenge', 4000], ['L/Coat Kitenge', 3000],
].map(([name, wash], i) => ({ id: 'ht' + (i + 1), cat: K, name, prices: { dry: 0, wash, iron: 0 } }));
const htHouse = [
  ['Sofa Set 4pcs', 35000], ['Sofa Set 5pcs', 45000], ['Sofa Set 6pcs', 55000], ['Sofa Set 7pcs', 65000],
  ['Carpet Kubwa', 30000], ['Carpet Ndogo', 15000], ['Domart', 5000], ['Visitor Chair', 5000], ['Office Chair', 4000],
].map(([name, wash], i) => ({ id: 'hth' + (i + 1), cat: H, name, prices: { dry: 0, wash, iron: 0 } }));

export const PRICE_LISTS = {
  ht: { seed: 'ht-pricelist-2026-12', priceList: [...ht, ...htHouse] },
};

/** Writes a company's official list into its settings the first time this seed is seen. */
export async function seedPriceList(D, coId) {
  const p = PRICE_LISTS[coId]; if (!p) return false;
  const s = D.get('settings', 'shop') || {};
  if (s.priceListSeed === p.seed) return false;
  await D.put('settings', 'shop', { ...s, priceList: p.priceList, priceListSeed: p.seed });
  return true;
}
