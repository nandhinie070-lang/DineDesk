import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCircle2, ChefHat, Clock, KeyRound, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { AuthUser, OrderDTO, OrderStatus } from '../shared/types.ts';
import { formatDateTime, formatMoney, ORDER_STATUS_LABEL } from '../utils/format.ts';

type KitchenFilter = 'ACTIVE' | 'PENDING' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED';

const NEXT_ACTION: Partial<Record<OrderStatus, { next: OrderStatus; label: string }>> = {
  PENDING: { next: 'CONFIRMED', label: 'Accept Order' },
  CONFIRMED: { next: 'PREPARING', label: 'Start Preparing' },
  PREPARING: { next: 'READY', label: 'Mark Ready' },
  READY: { next: 'COMPLETED', label: 'Mark Completed' },
};

export function KitchenDashboard() {
  const { user, setSessionUser, navigate, notify } = useApp();
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [filter, setFilter] = useState<KitchenFilter>('ACTIVE');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [newIncomingAlert, setNewIncomingAlert] = useState(0);
  const prevPendingCountRef = useRef<number | null>(null);

  const [showPasswordPanel, setShowPasswordPanel] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  const loadOrders = useCallback(async () => {
    if (!user || (user.role !== 'KITCHEN' && user.role !== 'ADMIN') || user.mustChangePassword) {
      setLoading(false);
      return;
    }
    try {
      const res = await authFetch('/api/orders');
      if (!res.ok) throw new Error('Unable to load kitchen queue');
      const data = (await res.json()) as { orders: OrderDTO[] };
      const list = data.orders || [];
      const pendingCount = list.filter((o) => o.status === 'PENDING').length;

      if (
        prevPendingCountRef.current !== null &&
        pendingCount > prevPendingCountRef.current
      ) {
        setNewIncomingAlert((prev) => prev + (pendingCount - prevPendingCountRef.current!));
      }
      prevPendingCountRef.current = pendingCount;
      setOrders(list);
    } catch {
      notify('error', 'Failed to refresh kitchen queue.');
    } finally {
      setLoading(false);
    }
  }, [user, notify]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (!user || (user.role !== 'KITCHEN' && user.role !== 'ADMIN') || user.mustChangePassword) {
      return;
    }
    const timer = setInterval(() => {
      loadOrders();
    }, 5000);
    return () => clearInterval(timer);
  }, [user, loadOrders]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    setPasswordBusy(true);
    try {
      const res = await authFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setPasswordError(data.error || 'Could not update password.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswordPanel(false);
      setSessionUser(data.user);
      notify('success', 'Password updated. Welcome to the Kitchen Dashboard.');
    } catch {
      setPasswordError('Network error updating password.');
    } finally {
      setPasswordBusy(false);
    }
  };

  if (!user || (user.role !== 'KITCHEN' && user.role !== 'ADMIN')) {
    return (
      <div className="max-w-[700px] mx-auto px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-semibold text-[#1C1F1D] mb-2">
          Kitchen Access Required
        </h1>
        <p className="text-sm text-[#5A635D] mb-6">
          Only authorized kitchen staff and administrators can access the live kitchen ticket board.
        </p>
        <button
          type="button"
          onClick={() => navigate({ page: user ? 'home' : 'auth' })}
          className="px-6 py-3 rounded-lg bg-[#163C2B] text-white text-sm font-semibold cursor-pointer"
        >
          {user ? 'Return Home' : 'Staff Sign In'}
        </button>
      </div>
    );
  }

  if (user.mustChangePassword) {
    return (
      <div className="max-w-[520px] mx-auto px-4 py-12">
        <div className="bg-white border border-[#E4E0D4] rounded-xl p-6 sm:p-8 shadow-sm space-y-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C87D24] mb-1">
              <KeyRound className="w-4 h-4" />
              <span>First-Login Security Step</span>
            </div>
            <h1 className="font-serif text-2xl font-semibold text-[#1C1F1D]">
              Update Your Temporary Password
            </h1>
            <p className="text-sm text-[#5A635D] mt-1">
              Signed in as <span className="font-semibold text-[#1C1F1D]">{user.email}</span>.
              Before viewing live kitchen tickets, choose a new private password (at least 8
              characters including a letter and a number).
            </p>
          </div>

          {passwordError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {passwordError}
            </div>
          )}

          <form onSubmit={handlePasswordChange} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                Current Temporary Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter temporary password"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                New Private Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters (letter + number)"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={passwordBusy}
              className="w-full py-2.5 px-4 rounded-lg bg-[#163C2B] text-white text-sm font-semibold hover:bg-[#102C1F] min-h-[44px] cursor-pointer"
            >
              {passwordBusy ? 'Updating Password...' : 'Save Password & Enter Kitchen'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const handleAdvanceStatus = async (orderId: number, targetStatus: OrderStatus) => {
    setUpdatingId(orderId);
    try {
      const res = await authFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: targetStatus }),
      });
      const data = (await res.json()) as { order?: OrderDTO; error?: string };
      if (!res.ok || !data.order) {
        notify('error', data.error || 'Could not update order status.');
        return;
      }
      setOrders((prev) => prev.map((o) => (o.id === orderId ? data.order! : o)));
      if (targetStatus === 'CONFIRMED') setNewIncomingAlert(0);
      notify('success', `Order ${data.order.orderNumber} updated to ${ORDER_STATUS_LABEL[targetStatus]}.`);
    } catch {
      notify('error', 'Network error updating order.');
    } finally {
      setUpdatingId(null);
    }
  };

  const counts = {
    ACTIVE: orders.filter((o) => ['PENDING', 'CONFIRMED', 'PREPARING', 'READY'].includes(o.status))
      .length,
    PENDING: orders.filter((o) => o.status === 'PENDING').length,
    CONFIRMED: orders.filter((o) => o.status === 'CONFIRMED').length,
    PREPARING: orders.filter((o) => o.status === 'PREPARING').length,
    READY: orders.filter((o) => o.status === 'READY').length,
    COMPLETED: orders.filter((o) => o.status === 'COMPLETED').length,
  };

  const visibleOrders = orders.filter((o) => {
    if (filter === 'ACTIVE') {
      return ['PENDING', 'CONFIRMED', 'PREPARING', 'READY'].includes(o.status);
    }
    return o.status === filter;
  });

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C87D24] mb-1">
            <ChefHat className="w-4 h-4" />
            <span>Kitchen Display System · {user.name}</span>
          </div>
          <h1 className="font-serif text-3xl font-semibold text-[#1C1F1D]">
            Live Order Queue
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {newIncomingAlert > 0 && (
            <button
              type="button"
              onClick={() => {
                setFilter('PENDING');
                setNewIncomingAlert(0);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#C87D24] text-white text-xs font-semibold cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              <span>{newIncomingAlert} New Incoming Order(s)</span>
            </button>
          )}
          {user.role === 'KITCHEN' && (
            <button
              type="button"
              onClick={() => setShowPasswordPanel((prev) => !prev)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E4E0D4] bg-white text-sm font-medium text-[#1C1F1D] hover:bg-[#FAF8F3] cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>Change Password</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadOrders}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E4E0D4] bg-white text-sm font-medium text-[#1C1F1D] hover:bg-[#FAF8F3] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Sync Tickets</span>
          </button>
        </div>
      </div>

      {showPasswordPanel && (
        <form
          onSubmit={handlePasswordChange}
          className="mb-6 bg-white border border-[#E4E0D4] rounded-xl p-5 space-y-3 max-w-xl"
        >
          <h2 className="font-serif text-base font-semibold text-[#1C1F1D]">
            Rotate Kitchen Staff Password
          </h2>
          {passwordError && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {passwordError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              className="px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (8+ chars)"
              className="px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              className="px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={passwordBusy}
              className="px-4 py-2 rounded-lg bg-[#163C2B] text-white text-xs font-semibold cursor-pointer"
            >
              {passwordBusy ? 'Saving...' : 'Update Password'}
            </button>
            <button
              type="button"
              onClick={() => setShowPasswordPanel(false)}
              className="px-4 py-2 rounded-lg border border-[#E4E0D4] text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-6">
        {(
          [
            { id: 'ACTIVE', label: 'Active Queue' },
            { id: 'PENDING', label: 'Incoming Pending' },
            { id: 'CONFIRMED', label: 'Confirmed' },
            { id: 'PREPARING', label: 'Preparing' },
            { id: 'READY', label: 'Ready' },
            { id: 'COMPLETED', label: 'Completed' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setFilter(tab.id);
              if (tab.id === 'PENDING') setNewIncomingAlert(0);
            }}
            className={`px-4 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              filter === tab.id
                ? 'bg-[#163C2B] text-white'
                : 'bg-white border border-[#E4E0D4] text-[#3A403C] hover:bg-[#F2EFE7]'
            }`}
          >
            {tab.label} ({counts[tab.id]})
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 animate-pulse">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-64 rounded-xl bg-white border border-[#E4E0D4]" />
          ))}
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="bg-white border border-[#E4E0D4] rounded-xl p-12 text-center">
          <CheckCircle2 className="w-10 h-10 text-[#163C2B] opacity-70 mx-auto mb-3" />
          <h2 className="font-serif text-xl font-semibold text-[#1C1F1D] mb-1">
            Queue Clear
          </h2>
          <p className="text-sm text-[#5A635D]">
            No orders currently match the {filter.toLowerCase()} stage.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {visibleOrders.map((order) => {
            const action = NEXT_ACTION[order.status];
            return (
              <article
                key={order.id}
                className="bg-white border border-[#E4E0D4] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#F2EFE7]">
                    <div>
                      <p className="font-mono text-sm font-semibold text-[#163C2B]">
                        {order.orderNumber}
                      </p>
                      <p className="text-xs text-[#5A635D] flex items-center gap-1 mt-0.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{formatDateTime(order.createdAt)}</span>
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-semibold text-[#1C1F1D] block">
                        {ORDER_STATUS_LABEL[order.status]}
                      </span>
                      <span className="text-xs text-[#C87D24] font-medium">
                        {order.orderType === 'DINE_IN'
                          ? `Dine-In${order.tableNumber ? ` · ${order.tableNumber}` : ''}`
                          : order.orderType}
                      </span>
                    </div>
                  </div>

                  <div className="text-xs text-[#5A635D]">
                    Guest: <span className="font-semibold text-[#1C1F1D]">{order.customerName}</span>{' '}
                    · <span className="font-mono tabular-nums">{formatMoney(order.totalCents)}</span>
                  </div>

                  {/* Line Items */}
                  <ul className="space-y-2.5">
                    {order.items.map((item) => (
                      <li key={item.id} className="text-sm">
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono tabular-nums font-bold text-[#163C2B]">
                            {item.quantity}x
                          </span>
                          <span className="font-medium text-[#1C1F1D]">
                            {item.itemNameSnapshot}
                          </span>
                        </div>
                        {item.itemInstructions && (
                          <p className="text-xs text-[#C87D24] pl-6 mt-0.5">
                            Prep note: {item.itemInstructions}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>

                  {order.specialInstructions && (
                    <div className="p-3 rounded-lg bg-[#FDF6EC] border border-[#EED6B3] text-xs text-[#7D4910]">
                      Guest Note: {order.specialInstructions}
                    </div>
                  )}
                </div>

                {action && (
                  <button
                    type="button"
                    disabled={updatingId === order.id}
                    onClick={() => handleAdvanceStatus(order.id, action.next)}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#163C2B] text-white text-sm font-semibold hover:bg-[#102C1F] disabled:opacity-60 transition-colors min-h-[42px] cursor-pointer"
                  >
                    {updatingId === order.id ? 'Updating...' : action.label}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
