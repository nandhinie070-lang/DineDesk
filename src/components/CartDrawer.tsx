import React, { useEffect, useState } from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import {
  TAX_RATE,
  type OrderDTO,
  type OrderType,
  type PaymentMethod,
  type RestaurantTableDTO,
} from '../shared/types.ts';
import { formatMoney } from '../utils/format.ts';
import { DishMedia } from './DishMedia.tsx';

export function CartDrawer() {
  const {
    cart,
    cartOpen,
    setCartOpen,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    cartSubtotalCents,
    user,
    navigate,
    notify,
  } = useApp();

  const [step, setStep] = useState<'bag' | 'checkout'>('bag');
  const [orderType, setOrderType] = useState<OrderType>('DINE_IN');
  const [tables, setTables] = useState<RestaurantTableDTO[]>([]);
  const [tableId, setTableId] = useState<number | ''>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH_AT_RESTAURANT');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.name);
      setCustomerPhone((prev) => prev || user.phone || '');
      setDeliveryAddress((prev) => prev || user.address || '');
    }
  }, [user]);

  useEffect(() => {
    if (cartOpen && orderType === 'DINE_IN' && tables.length === 0) {
      fetch('/api/tables')
        .then((r) => r.json())
        .then((d: { tables?: RestaurantTableDTO[] }) => {
          const avail = (d.tables || []).filter((t) => t.isAvailable);
          setTables(avail);
          if (avail[0]) setTableId(avail[0].id);
        })
        .catch(() => undefined);
    }
  }, [cartOpen, orderType, tables.length]);

  if (!cartOpen) return null;

  const estimatedTaxCents = Math.round(cartSubtotalCents * TAX_RATE);
  const estimatedTotalCents = cartSubtotalCents + estimatedTaxCents;

  const handleProceedToCheckout = () => {
    setErrorMsg('');
    if (!user) {
      setCartOpen(false);
      notify('info', 'Please sign in or register to place your order.');
      navigate({ page: 'auth' });
      return;
    }
    setStep('checkout');
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!user) {
      notify('error', 'Please sign in before checking out.');
      return;
    }

    if (orderType === 'DELIVERY' && deliveryAddress.trim().length < 5) {
      setErrorMsg('Please enter a full delivery address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          orderType,
          tableId: orderType === 'DINE_IN' && tableId ? Number(tableId) : null,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          deliveryAddress: orderType === 'DELIVERY' ? deliveryAddress.trim() : '',
          specialInstructions: specialInstructions.trim(),
          paymentMethod,
          items: cart.map((c) => ({
            menuItemId: c.menuItem.id,
            quantity: c.quantity,
            instructions: c.instructions,
          })),
        }),
      });

      const data = (await res.json()) as { order?: OrderDTO; error?: string };
      if (!res.ok || !data.order) {
        setErrorMsg(data.error || 'Could not place order. Please review your details.');
        return;
      }

      clearCart();
      setStep('bag');
      setSpecialInstructions('');
      setCartOpen(false);
      notify('success', `Order ${data.order.orderNumber} placed and sent to the kitchen!`);
      navigate({ page: 'orders' });
    } catch {
      setErrorMsg('Network error while submitting your order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag and Checkout"
    >
      <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-[#E4E0D4] flex items-center justify-between">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#1C1F1D]">
              {step === 'bag' ? 'Your Order Bag' : 'Checkout & Payment'}
            </h2>
            <p className="text-xs text-[#5A635D]">
              {step === 'bag'
                ? 'Prices and taxes are verified by the kitchen server'
                : 'Select dining preference and payment method'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Close bag"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[#5A635D] hover:bg-[#F2EFE7] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-14 h-14 rounded-full bg-[#F3F7F4] flex items-center justify-center text-[#163C2B] mb-4">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <h3 className="font-serif text-lg font-semibold text-[#1C1F1D] mb-1">
                Your bag is empty
              </h3>
              <p className="text-sm text-[#5A635D] max-w-xs mb-6">
                Browse our seasonal wood-fired dishes and add items to begin your order.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate({ page: 'menu' });
                }}
                className="px-5 py-2.5 rounded-lg bg-[#163C2B] text-white text-sm font-medium hover:bg-[#102C1F] cursor-pointer"
              >
                Explore Menu
              </button>
            </div>
          ) : step === 'bag' ? (
            <div className="space-y-4">
              {cart.map((item) => (
                <div
                  key={item.menuItem.id}
                  className="flex gap-3 pb-4 border-b border-[#E4E0D4]"
                >
                  <div className="w-20 h-20 rounded-lg overflow-hidden shrink-0 border border-[#E4E0D4]">
                    <DishMedia imageUrl={item.menuItem.imageUrl} name={item.menuItem.name} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[#1C1F1D] truncate">
                        {item.menuItem.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.menuItem.id)}
                        aria-label={`Remove ${item.menuItem.name}`}
                        className="text-[#5A635D] hover:text-red-700 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs font-mono tabular-nums text-[#5A635D] mt-0.5">
                      {formatMoney(item.menuItem.priceCents)} each
                    </p>
                    {item.instructions && (
                      <p className="text-xs text-[#C87D24] mt-1 line-clamp-1">
                        Note: {item.instructions}
                      </p>
                    )}

                    <div className="flex items-center justify-between mt-3">
                      <div className="inline-flex items-center border border-[#E4E0D4] rounded-lg bg-[#FAF8F3]">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.menuItem.id, -1)}
                          aria-label="Decrease quantity"
                          className="w-8 h-8 flex items-center justify-center text-[#1C1F1D] hover:bg-[#E4E0D4]/50 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-mono tabular-nums font-semibold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.menuItem.id, 1)}
                          aria-label="Increase quantity"
                          className="w-8 h-8 flex items-center justify-center text-[#1C1F1D] hover:bg-[#E4E0D4]/50 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-mono tabular-nums font-semibold text-[#1C1F1D]">
                        {formatMoney(item.menuItem.priceCents * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#3A403C] mb-1.5">
                  Service Type
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'DINE_IN', label: 'Dine-In' },
                      { id: 'PICKUP', label: 'Pickup' },
                      { id: 'DELIVERY', label: 'Delivery' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setOrderType(opt.id)}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        orderType === opt.id
                          ? 'bg-[#163C2B] text-white border-[#163C2B]'
                          : 'bg-white text-[#3A403C] border-[#E4E0D4] hover:bg-[#FAF8F3]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {orderType === 'DINE_IN' && (
                <div>
                  <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                    Table Selection
                  </label>
                  <select
                    value={tableId}
                    onChange={(e) => setTableId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E4E0D4] bg-white text-sm"
                  >
                    <option value="">Assign at host stand</option>
                    {tables.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.tableNumber} — {t.name} ({t.capacity} seats)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                    Guest Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full name"
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    required
                    minLength={6}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="(555) 123-4567"
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
                  />
                </div>
              </div>

              {orderType === 'DELIVERY' && (
                <div>
                  <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                    Delivery Address
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Street address, apartment, entry instructions"
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                  Kitchen / Allergy Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="Nut allergy, extra sauce on the side, etc."
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3A403C] mb-1.5">
                  Payment Method
                </label>
                <div className="space-y-2">
                  <label className="flex items-start gap-2.5 p-3 rounded-lg border border-[#E4E0D4] cursor-pointer hover:bg-[#FAF8F3]">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'CASH_AT_RESTAURANT'}
                      onChange={() => setPaymentMethod('CASH_AT_RESTAURANT')}
                      className="mt-0.5 accent-[#163C2B]"
                    />
                    <div>
                      <p className="text-sm font-medium text-[#1C1F1D]">Cash at Restaurant</p>
                      <p className="text-xs text-[#5A635D]">
                        Pay upon dining or pickup at the counter
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-lg border border-[#E4E0D4] cursor-pointer hover:bg-[#FAF8F3]">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'DEMO_CARD'}
                      onChange={() => setPaymentMethod('DEMO_CARD')}
                      className="mt-0.5 accent-[#163C2B]"
                    />
                    <div>
                      <p className="text-sm font-medium text-[#1C1F1D]">
                        Online Card Checkout (DEMO Mode)
                      </p>
                      <p className="text-xs text-[#5A635D]">
                        Simulated payment verification for preview testing — no card data collected
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-lg border border-[#E4E0D4] cursor-pointer hover:bg-[#FAF8F3]">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'DEMO_UPI'}
                      onChange={() => setPaymentMethod('DEMO_UPI')}
                      className="mt-0.5 accent-[#163C2B]"
                    />
                    <div>
                      <p className="text-sm font-medium text-[#1C1F1D]">
                        Instant UPI Pay (DEMO Mode)
                      </p>
                      <p className="text-xs text-[#5A635D]">
                        Simulated instant payment confirmation for preview testing
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Drawer Footer */}
        {cart.length > 0 && (
          <div className="px-5 py-4 border-t border-[#E4E0D4] bg-[#FAF8F3] space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#5A635D]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatMoney(cartSubtotalCents)}</span>
              </div>
              <div className="flex justify-between text-[#5A635D]">
                <span>Hospitality Tax (8%)</span>
                <span className="font-mono tabular-nums">{formatMoney(estimatedTaxCents)}</span>
              </div>
              <div className="flex justify-between font-semibold text-base text-[#1C1F1D] pt-1.5 border-t border-[#E4E0D4]">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatMoney(estimatedTotalCents)}</span>
              </div>
            </div>

            {step === 'bag' ? (
              <div key="bag-footer-actions" className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(false);
                    navigate({ page: 'menu' });
                  }}
                  className="flex-1 py-2.5 px-3 rounded-lg border border-[#E4E0D4] bg-white text-sm font-medium text-[#1C1F1D] hover:bg-[#F2EFE7] cursor-pointer"
                >
                  Continue Shopping
                </button>
                <button
                  type="button"
                  onClick={handleProceedToCheckout}
                  className="flex-1 py-2.5 px-3 rounded-lg bg-[#163C2B] text-white text-sm font-medium hover:bg-[#102C1F] cursor-pointer"
                >
                  Checkout
                </button>
              </div>
            ) : (
              <div key="checkout-footer-actions" className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep('bag')}
                  disabled={submitting}
                  className="px-4 py-2.5 rounded-lg border border-[#E4E0D4] bg-white text-sm font-medium text-[#1C1F1D] hover:bg-[#F2EFE7] cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#163C2B] text-white text-sm font-medium hover:bg-[#102C1F] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Placing Order...' : `Confirm Order · ${formatMoney(estimatedTotalCents)}`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
