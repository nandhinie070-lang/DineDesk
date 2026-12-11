import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, Minus, Plus, Star, XCircle } from 'lucide-react';
import { DishMedia } from '../components/DishMedia.tsx';
import { useApp } from '../context/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { MenuItemDTO, ReviewDTO } from '../shared/types.ts';
import { formatMoney, formatShortDate } from '../utils/format.ts';

export function DishDetailPage({ dishId }: { dishId: number }) {
  const { navigate, addToCart, user, notify, setCartOpen } = useApp();
  const [item, setItem] = useState<MenuItemDTO | null>(null);
  const [reviews, setReviews] = useState<ReviewDTO[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [instructions, setInstructions] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/menu/${dishId}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Dish not found');
        return (await res.json()) as { item: MenuItemDTO; reviews: ReviewDTO[] };
      })
      .then((data) => {
        if (!active) return;
        setItem(data.item);
        setReviews(data.reviews || []);
        setError('');
      })
      .catch(() => {
        if (active) setError('Could not load dish details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dishId]);

  const handleAdd = () => {
    if (!item) return;
    addToCart(item, quantity, instructions.trim());
    setCartOpen(true);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !item) return;
    setSubmittingReview(true);
    try {
      const res = await authFetch('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          menuItemId: item.id,
          rating,
          comment: comment.trim(),
        }),
      });
      const data = (await res.json()) as { review?: ReviewDTO; error?: string };
      if (!res.ok || !data.review) {
        notify('error', data.error || 'Could not submit review.');
        return;
      }
      setReviews((prev) => [data.review!, ...prev]);
      setComment('');
      notify('success', 'Thank you for sharing your review.');
    } catch {
      notify('error', 'Failed to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-12 animate-pulse">
        <div className="h-6 bg-[#F2EFE7] rounded w-32 mb-6" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div className="aspect-[4/3] bg-[#F2EFE7] rounded-xl" />
          <div className="space-y-4">
            <div className="h-8 bg-[#F2EFE7] rounded w-3/4" />
            <div className="h-4 bg-[#F2EFE7] rounded w-full" />
            <div className="h-24 bg-[#F2EFE7] rounded w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="max-w-[900px] mx-auto px-4 py-16 text-center">
        <h1 className="font-serif text-2xl font-semibold text-[#1C1F1D] mb-2">
          Dish Unavailable
        </h1>
        <p className="text-sm text-[#5A635D] mb-6">{error || 'This dish could not be found.'}</p>
        <button
          type="button"
          onClick={() => navigate({ page: 'menu' })}
          className="px-5 py-2.5 rounded-lg bg-[#163C2B] text-white text-sm font-medium cursor-pointer"
        >
          Return to Menu
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <button
        type="button"
        onClick={() => navigate({ page: 'menu' })}
        className="inline-flex items-center gap-2 text-sm font-medium text-[#5A635D] hover:text-[#163C2B] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Menu</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div className="lg:col-span-6">
          <div className="aspect-[4/3] rounded-xl overflow-hidden border border-[#E4E0D4] bg-white">
            <DishMedia imageUrl={item.imageUrl} name={item.name} />
          </div>
        </div>

        {/* Contiguous Purchase Module */}
        <div className="lg:col-span-6 bg-white border border-[#E4E0D4] rounded-xl p-6 sm:p-8 space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A635D] mb-2">
              <span>{item.categoryName}</span>
              <span aria-hidden="true">·</span>
              <span>{item.isVeg ? 'Vegetarian' : 'Non-Vegetarian'}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {item.prepTimeMinutes} min prep
              </span>
            </div>

            <div className="flex items-start justify-between gap-4">
              <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1F1D]">
                {item.name}
              </h1>
              <span className="font-mono tabular-nums text-2xl font-semibold text-[#163C2B] shrink-0">
                {formatMoney(item.priceCents)}
              </span>
            </div>

            <div className="mt-2">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  item.isAvailable ? 'text-[#163C2B]' : 'text-red-700'
                }`}
              >
                {item.isAvailable ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Available for Dine-In, Pickup & Delivery
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4" />
                    Currently Out of Stock
                  </>
                )}
              </span>
            </div>
          </div>

          <p className="text-sm sm:text-base text-[#3A403C] leading-relaxed">
            {item.description}
          </p>

          {item.ingredients && (
            <div className="pt-4 border-t border-[#F2EFE7]">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5A635D] mb-1.5">
                Key Ingredients
              </p>
              <p className="text-sm text-[#3A403C] leading-relaxed">{item.ingredients}</p>
            </div>
          )}

          <div className="pt-4 border-t border-[#F2EFE7] space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#3A403C] mb-1.5">
                Special Preparation Notes (Optional)
              </label>
              <input
                type="text"
                maxLength={200}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="No garlic, dressing on the side, extra crisp..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm focus:outline-none focus:ring-2 focus:ring-[#163C2B]"
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="inline-flex items-center justify-between border border-[#E4E0D4] rounded-lg bg-[#FAF8F3] px-1">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-11 h-11 flex items-center justify-center text-[#1C1F1D] cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 font-mono tabular-nums font-semibold text-base">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  aria-label="Increase quantity"
                  className="w-11 h-11 flex items-center justify-center text-[#1C1F1D] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={!item.isAvailable}
                onClick={handleAdd}
                className="flex-1 py-3 px-6 rounded-lg bg-[#163C2B] text-white text-sm font-semibold hover:bg-[#102C1F] disabled:bg-[#E4E0D4] disabled:text-[#5A635D] transition-colors min-h-[44px] cursor-pointer"
              >
                {item.isAvailable
                  ? `Add to Bag · ${formatMoney(item.priceCents * quantity)}`
                  : 'Currently Unavailable'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Dish Reviews */}
      <section className="mt-14 pt-10 border-t border-[#E4E0D4] grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5">
          <h2 className="font-serif text-2xl font-semibold text-[#1C1F1D] mb-2">
            Guest Reviews
          </h2>
          <p className="text-sm text-[#5A635D] mb-6">
            Verified tasting feedback from DineDesk guests.
          </p>

          {user ? (
            <form
              onSubmit={handleReviewSubmit}
              className="p-5 rounded-xl bg-white border border-[#E4E0D4] space-y-4"
            >
              <p className="text-sm font-semibold text-[#1C1F1D]">Leave a Review</p>
              <div>
                <label className="block text-xs font-medium text-[#5A635D] mb-1">Rating</label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      aria-label={`Rate ${n} stars`}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          n <= rating ? 'text-[#C87D24] fill-current' : 'text-[#D4CFC2]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A635D] mb-1">Comment</label>
                <textarea
                  required
                  minLength={5}
                  maxLength={500}
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share how this dish tasted..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submittingReview}
                className="w-full py-2.5 rounded-lg bg-[#163C2B] text-white text-sm font-medium hover:bg-[#102C1F] disabled:opacity-60 cursor-pointer"
              >
                {submittingReview ? 'Submitting...' : 'Post Review'}
              </button>
            </form>
          ) : (
            <div className="p-5 rounded-xl bg-[#F2EFE7] border border-[#E4E0D4] text-sm text-[#3A403C]">
              Sign in to share your feedback on this dish.
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          {reviews.length === 0 ? (
            <div className="p-8 rounded-xl bg-white border border-[#E4E0D4] text-center text-sm text-[#5A635D]">
              No reviews yet for this dish. Be the first guest to share your thoughts.
            </div>
          ) : (
            reviews.map((rev) => (
              <div
                key={rev.id}
                className="p-5 rounded-xl bg-white border border-[#E4E0D4] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 text-[#C87D24]">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="w-4 h-4 fill-current" />
                    ))}
                  </div>
                  <span className="text-xs text-[#5A635D]">{formatShortDate(rev.createdAt)}</span>
                </div>
                <p className="text-sm text-[#3A403C] leading-relaxed">{rev.comment}</p>
                <p className="text-xs font-semibold text-[#1C1F1D]">
                  {rev.authorName} · <span className="font-normal text-[#5A635D]">{rev.authorRole}</span>
                </p>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
