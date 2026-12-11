import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, RefreshCw, UtensilsCrossed } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { ORDER_STATUS_FLOW, type OrderDTO } from '../shared/types.ts';
import {
  formatDateTime,
  formatMoney,
  ORDER_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
} from '../utils/format.ts';

export function OrdersPage() {
  const { user, navigate, notify } = useApp();
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);

  const loadOrders = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      const res = await authFetch('/api/orders');
      if (!res.ok) throw new Error('Unable to load orders');
      const data = (await res.json()) as { orders: OrderDTO[] };
      setOrders(data.orders || []);
      setError('');
    } catch {
      setError('Could not load your orders.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  // Live polling every 6 seconds while active orders are in flight
  useEffect(() => {
    if (!user) return;
    const hasActive = orders.some((o) =>
      ['PENDING', 'CONFIRMED', 'PREPARING', 'READY'].includes(o.status),
    );
    if (!hasActive) return;
    const timer = setInterval(() => {
      loadOrders();
    }, 6000);
    return () => clearInterval(timer);
  }, [user, orders, loadOrders]);

  const handleCancelOrder = async (orderId: number) => {
    try {
      const res = await authFetch(`/api/orders/${orderId}/cancel`, { method: 'POST' });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify('error', data.error || 'Could not cancel order.');
        return;
      }
      setConfirmCancelId(null);
      notify('info', 'Order cancelled.');
      loadOrders();
    } catch {
      notify('error', 'Failed to cancel order.');
    }
  };

  if (!user) {
    return (
      <div className="max-w-[700px] mx-auto px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-semibold text-[#1C1F1D] mb-2">
          Track Your Orders
        </h1>
        <p className="text-sm text-[#5A635D] mb-6">
          Sign in to view live kitchen preparation updates and your past order receipts.
        </p>
        <button
          type="button"
          onClick={() => navigate({ page: 'auth' })}
          className="px-6 py-3 rounded-lg bg-[#163C2B] text-white text-sm font-semibold cursor-pointer"
        >
          Sign In to View Orders
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold tracking-wider uppercase text-[#C87D24] mb-1">
            Order Tracking
          </p>
          <h1 className="font-serif text-3xl font-semibold text-[#1C1F1D]">
            Your Orders & Live Status
          </h1>
        </div>
        <button
          type="button"
          onClick={loadOrders}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E4E0D4] bg-white text-sm font-medium text-[#1C1F1D] hover:bg-[#FAF8F3] self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 mb-6">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 rounded-xl bg-white border border-[#E4E0D4]" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#E4E0D4] rounded-xl p-12 text-center">
          <UtensilsCrossed className="w-10 h-10 text-[#163C2B] opacity-70 mx-auto mb-3" />
          <h2 className="font-serif text-xl font-semibold text-[#1C1F1D] mb-2">
            No orders placed yet
          </h2>
          <p className="text-sm text-[#5A635D] mb-6">
            Explore our menu to place a dine-in, pickup, or delivery order.
          </p>
          <button
            type="button"
            onClick={() => navigate({ page: 'menu' })}
            className="px-5 py-2.5 rounded-lg bg-[#163C2B] text-white text-sm font-medium cursor-pointer"
          >
            Browse Menu
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => {
            const currentStepIdx = ORDER_STATUS_FLOW.indexOf(order.status);
            const isCancelled = order.status === 'CANCELLED';

            return (
              <article
                key={order.id}
                className="bg-white border border-[#E4E0D4] rounded-xl p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F2EFE7]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A635D]">
                      <span className="font-mono font-semibold text-[#163C2B]">
                        {order.orderNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTime(order.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {order.orderType === 'DINE_IN'
                          ? `Dine-In${order.tableNumber ? ` (Table ${order.tableNumber})` : ''}`
                          : order.orderType === 'DELIVERY'
                            ? 'Delivery'
                            : 'Counter Pickup'}
                      </span>
                    </div>
                    <h2 className="font-serif text-xl font-semibold text-[#1C1F1D] mt-1">
                      {ORDER_STATUS_LABEL[order.status] || order.status}
                    </h2>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="font-mono tabular-nums text-lg font-semibold text-[#1C1F1D]">
                      {formatMoney(order.totalCents)}
                    </p>
                    {order.payment && (
                      <p className="text-xs text-[#5A635D]">
                        {PAYMENT_METHOD_LABEL[order.payment.method] || order.payment.method} ·{' '}
                        <span
                          className={
                            order.payment.status === 'PAID'
                              ? 'text-[#163C2B] font-semibold'
                              : 'text-[#C87D24] font-semibold'
                          }
                        >
                          {order.payment.status}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Order Progress Timeline */}
                {!isCancelled ? (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {ORDER_STATUS_FLOW.map((step, idx) => {
                      const reached = currentStepIdx >= idx;
                      const current = currentStepIdx === idx;
                      return (
                        <div
                          key={step}
                          className={`p-2.5 rounded-lg border text-xs flex items-center gap-2 ${
                            current
                              ? 'border-[#163C2B] bg-[#F3F7F4] text-[#163C2B] font-semibold'
                              : reached
                                ? 'border-[#E4E0D4] bg-[#FAF8F3] text-[#1C1F1D]'
                                : 'border-[#E4E0D4] bg-white text-[#8C948E]'
                          }`}
                        >
                          {reached ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#163C2B] shrink-0" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span className="truncate">{ORDER_STATUS_LABEL[step]}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800">
                    This order was cancelled.
                  </div>
                )}

                {/* Items */}
                <div className="divide-y divide-[#F2EFE7]">
                  {order.items.map((item) => (
                    <div
                      key={item.id}
                      className="py-2.5 flex items-center justify-between gap-4 text-sm"
                    >
                      <div>
                        <span className="font-mono tabular-nums font-semibold text-[#163C2B] mr-2">
                          {item.quantity}x
                        </span>
                        <span className="text-[#1C1F1D] font-medium">
                          {item.itemNameSnapshot}
                        </span>
                        {item.itemInstructions && (
                          <p className="text-xs text-[#C87D24] mt-0.5">
                            Note: {item.itemInstructions}
                          </p>
                        )}
                      </div>
                      <span className="font-mono tabular-nums text-[#3A403C]">
                        {formatMoney(item.lineTotalCents)}
                      </span>
                    </div>
                  ))}
                </div>

                {order.specialInstructions && (
                  <p className="text-xs text-[#5A635D] bg-[#FAF8F3] p-3 rounded-lg">
                    Order Note: {order.specialInstructions}
                  </p>
                )}

                {order.status === 'PENDING' && (
                  <div className="pt-2 flex justify-end">
                    {confirmCancelId === order.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCancelOrder(order.id)}
                          className="px-3.5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="px-3.5 py-2 rounded-lg border border-[#E4E0D4] text-xs font-medium cursor-pointer"
                        >
                          Keep Order
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(order.id)}
                        className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                      >
                        Cancel Pending Order
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
