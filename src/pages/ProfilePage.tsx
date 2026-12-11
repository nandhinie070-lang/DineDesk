import React, { useEffect, useState } from 'react';
import { LogOut, User } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { OrderDTO, ReservationDTO } from '../shared/types.ts';
import { formatMoney, formatShortDate, ORDER_STATUS_LABEL } from '../utils/format.ts';

export function ProfilePage() {
  const { user, setSessionUser, logout, navigate, notify } = useApp();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [recentOrders, setRecentOrders] = useState<OrderDTO[]>([]);
  const [recentReservations, setRecentReservations] = useState<ReservationDTO[]>([]);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setPhone(user.phone || '');
    setAddress(user.address || '');

    Promise.all([authFetch('/api/orders'), authFetch('/api/reservations')])
      .then(async ([ordRes, resRes]) => {
        if (ordRes.ok) {
          const d = (await ordRes.json()) as { orders: OrderDTO[] };
          setRecentOrders((d.orders || []).slice(0, 5));
        }
        if (resRes.ok) {
          const d = (await resRes.json()) as { reservations: ReservationDTO[] };
          setRecentReservations((d.reservations || []).slice(0, 5));
        }
      })
      .catch(() => undefined);
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-[700px] mx-auto px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-semibold text-[#1C1F1D] mb-2">
          Guest Account
        </h1>
        <p className="text-sm text-[#5A635D] mb-6">
          Sign in to edit your profile and review your dining history.
        </p>
        <button
          type="button"
          onClick={() => navigate({ page: 'auth' })}
          className="px-6 py-3 rounded-lg bg-[#163C2B] text-white text-sm font-semibold cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
        }),
      });
      const data = (await res.json()) as { user?: typeof user; error?: string };
      if (!res.ok || !data.user) {
        notify('error', data.error || 'Could not update profile.');
        return;
      }
      setSessionUser(data.user);
      notify('success', 'Profile details saved.');
    } catch {
      notify('error', 'Network error while updating profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold tracking-wider uppercase text-[#C87D24] mb-1">
            Account Settings
          </p>
          <h1 className="font-serif text-3xl font-semibold text-[#1C1F1D]">
            {user.name}
          </h1>
          <p className="text-sm text-[#5A635D]">
            {user.email} · Role: {user.role}
          </p>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E4E0D4] bg-white text-sm font-medium text-[#1C1F1D] hover:bg-red-50 hover:text-red-800 hover:border-red-200 self-start sm:self-auto cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 bg-white border border-[#E4E0D4] rounded-xl p-6 space-y-4 self-start"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-[#F2EFE7]">
            <User className="w-4 h-4 text-[#163C2B]" />
            <h2 className="font-serif text-lg font-semibold text-[#1C1F1D]">
              Personal Information
            </h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3A403C] mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3A403C] mb-1">
              Phone Number
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(555) 123-4567"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3A403C] mb-1">
              Default Delivery Address
            </label>
            <textarea
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street address, unit, delivery instructions"
              className="w-full px-3.5 py-2 rounded-lg border border-[#E4E0D4] text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 px-4 rounded-lg bg-[#163C2B] text-white text-sm font-semibold hover:bg-[#102C1F] disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-[#E4E0D4] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-serif text-lg font-semibold text-[#1C1F1D]">
                Recent Orders
              </h2>
              <button
                type="button"
                onClick={() => navigate({ page: 'orders' })}
                className="text-xs font-semibold text-[#163C2B] hover:underline cursor-pointer"
              >
                View All
              </button>
            </div>
            {recentOrders.length === 0 ? (
              <p className="text-sm text-[#5A635D]">No orders placed yet.</p>
            ) : (
              <div className="divide-y divide-[#F2EFE7]">
                {recentOrders.map((o) => (
                  <div
                    key={o.id}
                    className="py-3 flex items-center justify-between gap-4 text-sm"
                  >
                    <div>
                      <p className="font-mono text-xs font-semibold text-[#163C2B]">
                        {o.orderNumber}
                      </p>
                      <p className="text-xs text-[#5A635D]">
                        {formatShortDate(o.createdAt)} · {ORDER_STATUS_LABEL[o.status]}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums font-semibold">
                      {formatMoney(o.totalCents)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E4E0D4] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-serif text-lg font-semibold text-[#1C1F1D]">
                Recent Reservations
              </h2>
              <button
                type="button"
                onClick={() => navigate({ page: 'reserve' })}
                className="text-xs font-semibold text-[#163C2B] hover:underline cursor-pointer"
              >
                Book Table
              </button>
            </div>
            {recentReservations.length === 0 ? (
              <p className="text-sm text-[#5A635D]">No reservations found.</p>
            ) : (
              <div className="divide-y divide-[#F2EFE7]">
                {recentReservations.map((r) => (
                  <div
                    key={r.id}
                    className="py-3 flex items-center justify-between gap-4 text-sm"
                  >
                    <div>
                      <p className="font-mono text-xs font-semibold text-[#163C2B]">
                        {r.reservationCode}
                      </p>
                      <p className="text-xs text-[#5A635D]">
                        {formatShortDate(r.reservationDate)} at {r.timeSlot} · Table {r.tableNumber}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#3A403C]">{r.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
