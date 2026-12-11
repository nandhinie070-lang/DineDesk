import { useEffect, useState } from 'react';
import { ArrowRight, CalendarDays, Clock, MapPin, Phone, Star, Utensils } from 'lucide-react';
import { DishMedia } from '../components/DishMedia.tsx';
import { useApp } from '../context/AppContext.tsx';
import type { FoodCategoryDTO, MenuItemDTO, ReviewDTO } from '../shared/types.ts';
import { formatMoney } from '../utils/format.ts';

export function HomePage() {
  const { navigate, addToCart } = useApp();
  const [featured, setFeatured] = useState<MenuItemDTO[]>([]);
  const [categories, setCategories] = useState<FoodCategoryDTO[]>([]);
  const [reviews, setReviews] = useState<ReviewDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([fetch('/api/menu'), fetch('/api/reviews')])
      .then(async ([menuRes, revRes]) => {
        if (!menuRes.ok) throw new Error('Unable to load menu');
        const menuData = (await menuRes.json()) as {
          categories: FoodCategoryDTO[];
          items: MenuItemDTO[];
        };
        const revData = revRes.ok
          ? ((await revRes.json()) as { reviews: ReviewDTO[] })
          : { reviews: [] };

        if (!active) return;
        setCategories(menuData.categories || []);
        setFeatured((menuData.items || []).filter((i) => i.isFeatured).slice(0, 6));
        setReviews((revData.reviews || []).slice(0, 3));
      })
      .catch(() => {
        if (active) setError('Could not load restaurant highlights right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      {/* Hero Split Showcase */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 lg:pt-10 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center py-4 lg:py-8">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#C87D24] mb-3">
              Seasonal Kitchen · Orchard Street
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-[#1C1F1D] leading-[1.12] mb-5">
              Wood-fired dining, crafted to order and timed to your table.
            </h1>
            <p className="text-base sm:text-lg text-[#5A635D] leading-relaxed max-w-xl mb-8">
              Explore seasonal coastal seafood, hearth-roasted meats, and house-fermented
              sourdough. Order straight from your table or reserve an evening booth with live
              kitchen updates.
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => navigate({ page: 'menu' })}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#163C2B] text-white text-sm font-semibold hover:bg-[#102C1F] transition-colors min-h-[44px] cursor-pointer"
              >
                <span>Browse Menu</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate({ page: 'reserve' })}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg border border-[#D4CFC2] bg-white text-[#1C1F1D] text-sm font-semibold hover:bg-[#F2EFE7] transition-colors min-h-[44px] cursor-pointer"
              >
                <CalendarDays className="w-4 h-4 text-[#163C2B]" />
                <span>Reserve a Table</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="w-full h-64 sm:h-80 lg:h-full min-h-[340px] rounded-xl overflow-hidden border border-[#E4E0D4] shadow-sm">
              <img
                src="/src/assets/images/hero_dining_table_1797013245781.jpg"
                alt="DineDesk forest green banquette dining room with plated signature dishes"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-Width Key Hospitality Strip */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-y border-[#E4E0D4] py-5">
          <div className="flex items-start gap-3">
            <Utensils className="w-5 h-5 text-[#163C2B] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#1C1F1D]">Made to Order</p>
              <p className="text-xs text-[#5A635D]">Local harvests & wood-hearth cooking</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-[#163C2B] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#1C1F1D]">Live Kitchen Pacing</p>
              <p className="text-xs text-[#5A635D]">Real-time ticket status from prep to pass</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <CalendarDays className="w-5 h-5 text-[#163C2B] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#1C1F1D]">Instant Table Holds</p>
              <p className="text-xs text-[#5A635D]">Zero double-booking slot guarantees</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-[#163C2B] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#1C1F1D]">Dine-In, Pickup & Delivery</p>
              <p className="text-xs text-[#5A635D]">418 Orchard Street · Daily 11:30–22:30</p>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Signature Dishes */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold tracking-wider uppercase text-[#C87D24] mb-1">
              Chef’s Selection
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1F1D]">
              Featured Dishes
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate({ page: 'menu' })}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#163C2B] hover:text-[#102C1F] cursor-pointer self-start sm:self-auto"
          >
            <span>View Full Menu</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800 mb-6">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="rounded-xl border border-[#E4E0D4] bg-white overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#F2EFE7]" />
                <div className="p-5 space-y-3">
                  <div className="h-4 bg-[#F2EFE7] rounded w-2/3" />
                  <div className="h-3 bg-[#F2EFE7] rounded w-full" />
                  <div className="h-9 bg-[#F2EFE7] rounded w-full mt-4" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {featured.map((item) => (
              <article
                key={item.id}
                className="rounded-xl border border-[#E4E0D4] bg-white overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => navigate({ page: 'dish', dishId: item.id })}
                  className="aspect-[4/3] w-full overflow-hidden bg-[#F2EFE7] text-left cursor-pointer"
                >
                  <DishMedia imageUrl={item.imageUrl} name={item.name} />
                </button>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center gap-2 text-xs text-[#5A635D] mb-1.5">
                    <span>{item.categoryName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.isVeg ? 'Vegetarian' : 'Non-Vegetarian'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{item.prepTimeMinutes} min</span>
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
                      {item.isAvailable ? 'Add to Bag' : 'Sold Out'}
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
      </section>

      {/* Popular Categories & Seasonal Offer / Craft Section */}
      <section className="bg-[#F2EFE7] border-y border-[#E4E0D4] py-14">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#C87D24]">
              About Our Kitchen & Seasonal Offer
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1F1D]">
              Hearth cooking meets calm, transparent service.
            </h2>
            <p className="text-sm sm:text-base text-[#3A403C] leading-relaxed">
              Every plate at DineDesk is prepared to order using 72-hour fermented doughs, line-caught
              fish, and farm-direct produce. Join us Tuesday through Thursday before 6:30 PM for our
              Chef’s Tasting Pairing: complimentary artisanal flatbread with any two signature mains.
            </p>
            <div className="pt-2 flex flex-wrap gap-3 text-sm text-[#5A635D]">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-4 h-4 text-[#163C2B]" />
                (555) 234-8910
              </span>
              <span aria-hidden="true">·</span>
              <span>hello@dinedesk.example</span>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {categories.slice(0, 4).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate({ page: 'menu' })}
                className="text-left p-5 rounded-xl bg-white border border-[#E4E0D4] hover:border-[#163C2B] transition-colors cursor-pointer"
              >
                <p className="font-serif text-lg font-semibold text-[#1C1F1D] mb-1">
                  {cat.name}
                </p>
                <p className="text-sm text-[#5A635D] leading-relaxed mb-3">
                  {cat.description}
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#163C2B]">
                  Browse category <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Guest Reviews */}
      {reviews.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="mb-8">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#C87D24] mb-1">
              Guest Impressions
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1F1D]">
              Verified Dining Reviews
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="p-6 rounded-xl bg-white border border-[#E4E0D4] flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-1 text-[#C87D24] mb-3" aria-label={`${rev.rating} out of 5 stars`}>
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="w-4 h-4 fill-current" />
                    ))}
                  </div>
                  <p className="text-sm text-[#3A403C] leading-relaxed">“{rev.comment}”</p>
                </div>

                <div className="pt-3 border-t border-[#F2EFE7] text-xs">
                  <p className="font-semibold text-[#1C1F1D]">{rev.authorName}</p>
                  <p className="text-[#5A635D]">{rev.authorRole}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
