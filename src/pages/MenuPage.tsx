import { useEffect, useState } from 'react';
import { CheckCircle2, Search, XCircle } from 'lucide-react';
import { DishMedia } from '../components/DishMedia.tsx';
import { useApp } from '../context/AppContext.tsx';
import type { FoodCategoryDTO, MenuItemDTO } from '../shared/types.ts';
import { formatMoney } from '../utils/format.ts';

export function MenuPage() {
  const { navigate, addToCart } = useApp();
  const [categories, setCategories] = useState<FoodCategoryDTO[]>([]);
  const [items, setItems] = useState<MenuItemDTO[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'non-veg'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (selectedCategory !== 'all') params.set('category', selectedCategory);
    if (dietFilter === 'veg') params.set('veg', 'true');
    if (dietFilter === 'non-veg') params.set('veg', 'false');

    setLoading(true);
    fetch(`/api/menu?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Failed to load menu');
        return (await res.json()) as {
          categories: FoodCategoryDTO[];
          items: MenuItemDTO[];
        };
      })
      .then((data) => {
        if (!active) return;
        setCategories(data.categories || []);
        setItems(data.items || []);
        setError('');
      })
      .catch(() => {
        if (active) setError('Could not load menu items. Please retry.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, selectedCategory, dietFilter]);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <div className="mb-8">
        <p className="text-xs font-semibold tracking-wider uppercase text-[#C87D24] mb-1">
          Seasonal Menu
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1C1F1D] mb-2">
          Crafted Fresh to Order
        </h1>
        <p className="text-sm sm:text-base text-[#5A635D] max-w-2xl">
          Filter by kitchen category or dietary preference. Click any dish for full ingredient
          details and custom preparation notes.
        </p>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white border border-[#E4E0D4] rounded-xl p-4 mb-8 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#5A635D] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes, ingredients, or courses..."
              aria-label="Search menu items"
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#E4E0D4] bg-[#FAF8F3] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#163C2B]"
            />
          </div>

          <div
            role="group"
            aria-label="Dietary preference filter"
            className="inline-flex p-1 rounded-lg bg-[#F2EFE7] self-start md:self-auto"
          >
            {(
              [
                { id: 'all', label: 'All Dishes' },
                { id: 'veg', label: 'Vegetarian' },
                { id: 'non-veg', label: 'Non-Veg' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDietFilter(opt.id)}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  dietFilter === opt.id
                    ? 'bg-white text-[#163C2B] shadow-sm'
                    : 'text-[#5A635D] hover:text-[#1C1F1D]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-[#163C2B] text-white'
                : 'bg-[#FAF8F3] text-[#3A403C] hover:bg-[#F2EFE7]'
            }`}
          >
            All Courses
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.slug)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === cat.slug
                  ? 'bg-[#163C2B] text-white'
                  : 'bg-[#FAF8F3] text-[#3A403C] hover:bg-[#F2EFE7]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800 mb-6">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="rounded-xl border border-[#E4E0D4] bg-white overflow-hidden animate-pulse"
            >
              <div className="aspect-[4/3] bg-[#F2EFE7]" />
              <div className="p-5 space-y-3">
                <div className="h-4 bg-[#F2EFE7] rounded w-2/3" />
                <div className="h-3 bg-[#F2EFE7] rounded w-full" />
                <div className="h-9 bg-[#F2EFE7] rounded w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-[#E4E0D4] bg-white p-12 text-center">
          <h2 className="font-serif text-xl font-semibold text-[#1C1F1D] mb-2">
            No matching dishes found
          </h2>
          <p className="text-sm text-[#5A635D] mb-5">
            Try clearing your search query or switching dietary and course filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSelectedCategory('all');
              setDietFilter('all');
            }}
            className="px-5 py-2.5 rounded-lg bg-[#163C2B] text-white text-sm font-medium cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-[#E4E0D4] bg-white overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
            >
              <button
                type="button"
                onClick={() => navigate({ page: 'dish', dishId: item.id })}
                className="aspect-[4/3] w-full overflow-hidden bg-[#F2EFE7] cursor-pointer"
              >
                <DishMedia imageUrl={item.imageUrl} name={item.name} />
              </button>

              <div className="p-5 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2 text-xs text-[#5A635D] mb-1.5">
                  <div className="flex items-center gap-1.5 truncate">
                    <span>{item.categoryName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.isVeg ? 'Veg' : 'Non-Veg'}</span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 font-medium shrink-0 ${
                      item.isAvailable ? 'text-[#163C2B]' : 'text-red-700'
                    }`}
                  >
                    {item.isAvailable ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Available
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" />
                        Unavailable
                      </>
                    )}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-3 mb-2">
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'dish', dishId: item.id })}
                    className="font-serif text-lg font-semibold text-[#1C1F1D] hover:text-[#163C2B] text-left cursor-pointer"
                  >
                    {item.name}
                  </button>
                  <span className="font-mono tabular-nums text-base font-semibold text-[#163C2B] shrink-0">
                    {formatMoney(item.priceCents)}
                  </span>
                </div>

                <p className="text-sm text-[#5A635D] leading-relaxed line-clamp-2 mb-5 flex-1">
                  {item.description}
                </p>

                <div className="flex items-center gap-2 pt-3 border-t border-[#F2EFE7]">
                  <button
                    type="button"
                    disabled={!item.isAvailable}
                    onClick={() => addToCart(item, 1)}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-[#163C2B] text-white text-sm font-medium hover:bg-[#102C1F] disabled:bg-[#E4E0D4] disabled:text-[#5A635D] transition-colors min-h-[40px] cursor-pointer"
                  >
                    {item.isAvailable ? 'Add to Bag' : 'Out of Stock'}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'dish', dishId: item.id })}
                    className="py-2.5 px-3.5 rounded-lg border border-[#E4E0D4] text-sm font-medium text-[#1C1F1D] hover:bg-[#FAF8F3] min-h-[40px] cursor-pointer"
                  >
                    Details
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
