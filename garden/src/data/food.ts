// Food tracking: a small built-in food list, your own foods, home-cooked
// estimates, barcode lookups (Open Food Facts) and the daily targets.

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snacks';
export const MEALS: { id: Meal; name: string }[] = [
  { id: 'breakfast', name: 'Breakfast' },
  { id: 'lunch', name: 'Lunch' },
  { id: 'dinner', name: 'Dinner' },
  { id: 'snacks', name: 'Snacks' },
];

export interface Macros {
  kcal: number;
  p: number;
  c: number;
  f: number;
}

export interface Food extends Macros {
  id: string;
  name: string;
  /** 'g': macros are per 100 g. 'portion': macros are per portion. */
  unit: 'g' | 'portion';
  /** default amount: grams for 'g', portions for 'portion' */
  serving: number;
  /** what one portion is, e.g. "1 egg" */
  portionName?: string;
  group: 'basic' | 'home' | 'mine';
  barcode?: string;
}

export interface FoodLog extends Macros {
  id: string;
  meal: Meal;
  name: string;
  amount: number;
  unit: 'g' | 'portion';
  foodId?: string;
}

export interface SavedMeal {
  id: string;
  name: string;
  items: Omit<FoodLog, 'id' | 'meal'>[];
}

/** "Ate clean" ticks itself from this day: calories within 10% and enough protein. */
export const FOOD_SINCE = '2026-12-21';
export const DEFAULT_KCAL = 3000;
export const DEFAULT_PROTEIN = 150;

export function cleanRange(kcal: number, protein: number) {
  return { lo: Math.round(kcal * 0.9), hi: Math.round(kcal * 1.1), p: Math.round(protein * 0.9) };
}

export function isClean(total: Macros, kcal: number, protein: number): boolean {
  const r = cleanRange(kcal, protein);
  return total.kcal >= r.lo && total.kcal <= r.hi && total.p >= r.p;
}

export function sum(items: Macros[]): Macros {
  return items.reduce((a, x) => ({ kcal: a.kcal + x.kcal, p: a.p + x.p, c: a.c + x.c, f: a.f + x.f }), { kcal: 0, p: 0, c: 0, f: 0 });
}

/** Macros for an amount of a food. */
export function macrosFor(food: Food, amount: number): Macros {
  const k = food.unit === 'g' ? amount / 100 : amount;
  const r = (v: number) => Math.round(v * k * 10) / 10;
  return { kcal: Math.round(food.kcal * k), p: r(food.p), c: r(food.c), f: r(food.f) };
}

const g = (id: string, name: string, kcal: number, p: number, c: number, f: number, serving = 100): Food => ({
  id,
  name,
  unit: 'g',
  serving,
  kcal,
  p,
  c,
  f,
  group: 'basic',
});
const portion = (id: string, name: string, portionName: string, kcal: number, p: number, c: number, f: number, group: Food['group'] = 'basic'): Food => ({
  id,
  name,
  unit: 'portion',
  serving: 1,
  portionName,
  kcal,
  p,
  c,
  f,
  group,
});

/** Typical values. Packaged foods differ a bit: scan them for exact numbers. */
export const BASIC_FOODS: Food[] = [
  g('chicken', 'Chicken breast (cooked)', 165, 31, 0, 3.6, 150),
  g('beef-mince', 'Lean beef mince 5% (raw)', 125, 21, 0, 5, 125),
  g('salmon', 'Salmon fillet', 208, 20, 0, 13, 125),
  g('tuna', 'Tuna in water (drained)', 116, 26, 0, 1, 112),
  portion('egg', 'Egg', '1 egg', 78, 6.3, 0.6, 5.3),
  g('quark', 'Magere kwark (quark)', 57, 10, 3.6, 0.2, 250),
  g('greek-yogurt', 'Greek yogurt 2%', 73, 10, 4, 2, 200),
  g('milk', 'Semi-skimmed milk (ml)', 46, 3.5, 4.8, 1.5, 250),
  portion('whey', 'Whey protein', '1 scoop (30 g)', 120, 24, 3, 1.5),
  g('oats', 'Oats', 372, 13.5, 59, 7, 80),
  g('rice', 'White rice (cooked)', 130, 2.7, 28, 0.3, 250),
  g('pasta', 'Pasta (cooked)', 158, 5.8, 31, 0.9, 250),
  g('potatoes', 'Potatoes (boiled)', 77, 2, 17, 0.1, 300),
  portion('bread', 'Whole-wheat bread', '1 slice', 85, 4, 14, 1),
  portion('cheese', 'Gouda cheese 48+', '1 slice (20 g)', 71, 5, 0, 5.6),
  g('peanut-butter', 'Peanut butter', 588, 25, 20, 50, 16),
  g('olive-oil', 'Olive oil', 884, 0, 0, 100, 10),
  g('almonds', 'Almonds', 579, 21, 22, 50, 30),
  g('avocado', 'Avocado', 160, 2, 9, 15, 75),
  portion('banana', 'Banana', '1 banana', 105, 1.3, 27, 0.4),
  portion('apple', 'Apple', '1 apple', 95, 0.5, 25, 0.3),
  g('broccoli', 'Broccoli', 34, 2.8, 7, 0.4, 150),
  g('veg-mix', 'Mixed vegetables', 40, 2, 7, 0.3, 200),
];

/** A normal dinner plate of home cooking. Pick 0.75 for small, 1.5 for a big plate. */
export const HOME_FOODS: Food[] = [
  portion('h-stamppot', 'Stamppot with rookworst', '1 plate', 650, 22, 55, 37, 'home'),
  portion('h-bolognese', 'Pasta bolognese', '1 plate', 650, 32, 80, 20, 'home'),
  portion('h-rice-chicken', 'Rice with chicken and vegetables', '1 plate', 600, 40, 75, 14, 'home'),
  portion('h-chili', 'Chili con carne with rice', '1 plate', 650, 35, 80, 18, 'home'),
  portion('h-avg', 'Potatoes, meat and vegetables', '1 plate', 650, 35, 60, 28, 'home'),
  portion('h-nasi', 'Nasi or bami', '1 plate', 700, 25, 85, 27, 'home'),
  portion('h-lasagne', 'Lasagne', '1 piece', 600, 30, 50, 30, 'home'),
  portion('h-soup', 'Soup with 2 slices of bread', '1 bowl', 400, 16, 55, 12, 'home'),
];

export const uid = () => Math.random().toString(36).slice(2, 10);

/** Look a barcode up in Open Food Facts. */
export async function lookupBarcode(code: string): Promise<Food | null> {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_nl,brands,nutriments,serving_quantity`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = (await res.json()) as {
    status?: number;
    product?: {
      product_name?: string;
      product_name_nl?: string;
      brands?: string;
      serving_quantity?: number | string;
      nutriments?: Record<string, number | string | undefined>;
    };
  };
  const p = data.product;
  if (!data.status || !p?.nutriments) return null;
  const n = p.nutriments;
  const num = (k: string) => Number(n[k] ?? 0) || 0;
  let kcal = num('energy-kcal_100g');
  if (!kcal && num('energy_100g')) kcal = num('energy_100g') / 4.184;
  if (!kcal) return null;
  const name = [p.brands?.split(',')[0]?.trim(), p.product_name_nl || p.product_name].filter(Boolean).join(' ') || `Product ${code}`;
  return {
    id: `bc-${code}`,
    name,
    unit: 'g',
    serving: Math.round(Number(p.serving_quantity) || 100),
    kcal: Math.round(kcal),
    p: Math.round(num('proteins_100g') * 10) / 10,
    c: Math.round(num('carbohydrates_100g') * 10) / 10,
    f: Math.round(num('fat_100g') * 10) / 10,
    group: 'mine',
    barcode: code,
  };
}
