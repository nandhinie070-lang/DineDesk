import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock, Users, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import {
  RESERVATION_TIME_SLOTS,
  type ReservationDTO,
  type RestaurantTableDTO,
} from '../shared/types.ts';
import { formatShortDate, RESERVATION_STATUS_LABEL } from '../utils/format.ts';

interface TableWithSlot extends RestaurantTableDTO {
  isBookedForSlot?: boolean;
}

export function ReservationPage() {
  const { user, navigate, notify } = useApp();
  const today = new Date().toISOString().slice(0, 10);

  const [reservationDate, setReservationDate] = useState(today);
  const [timeSlot, setTimeSlot] = useState('19:30');
  const [partySize, setPartySize] = useState(2);
  const [tables, setTables] = useState<TableWithSlot[]>([]);
  const [selectedTableId, setSelectedTableId] = useState<number | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [loadingTables, setLoadingTables] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [myReservations, setMyReservations] = useState<ReservationDTO[]>([]);
  const [loadingMine, setLoadingMine] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.name);
      setCustomerEmail((prev) => prev || user.email);
      setCustomerPhone((prev) => prev || user.phone || '');
    }
  }, [user]);

  const fetchTables = useCallback(async () => {
    setLoadingTables(true);
    try {
      const params = new URLSearchParams({
        date: reservationDate,
        timeSlot,
        partySize: String(partySize),
      });
      const res = await fetch(`/api/tables?${params.toString()}`);
      if (!res.ok) throw new Error('Unable to check tables');
      const data = (await res.json()) as { tables: TableWithSlot[] };
      const list = data.tables || [];
      setTables(list);
      const firstOpen = list.find((t) => t.isAvailable);
      setSelectedTableId((prev) =>
        list.some((t) => t.id === prev && t.isAvailable) ? prev : firstOpen?.id ?? null,
      );
    } catch {
      notify('error', 'Failed to refresh table availability.');
    } finally {
      setLoadingTables(false);
    }
  }, [reservationDate, timeSlot, partySize, notify]);

  const fetchMyReservations = useCallback(async () => {
    if (!user) {
      setMyReservations([]);
      return;
    }
    setLoadingMine(true);
    try {
      const res = await authFetch('/api/reservations');
      if (res.ok) {
        const data = (await res.json()) as { reservations: ReservationDTO[] };
        setMyReservations(data.reservations || []);
      }
    } finally {
      setLoadingMine(false);
    }
  }, [user]);

  useEffect(() => {
    fetchTables();
  }, [fetchTables]);

  useEffect(() => {
    fetchMyReservations();
  }, [fetchMyReservations]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!user) {
      notify('info', 'Please sign in to confirm your table reservation.');
      navigate({ page: 'auth' });
      return;
    }
    if (!selectedTableId) {
      setFormError('Please select an available table for your party size.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/reservations', {
        method: 'POST',
        body: JSON.stringify({
          tableId: selectedTableId,
          reservationDate,
          timeSlot,
          partySize,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerPhone: customerPhone.trim(),
          specialRequests: specialRequests.trim(),
        }),
      });
      const data = (await res.json()) as { reservation?: ReservationDTO; error?: string };
      if (!res.ok || !data.reservation) {
        setFormError(data.error || 'Unable to book this table.');
        await fetchTables();
        return;
      }

      notify(
        'success',
        `Reservation ${data.reservation.reservationCode} submitted for ${formatShortDate(reservationDate)} at ${timeSlot}.`,
      );
      setSpecialRequests('');
      await Promise.all([fetchTables(), fetchMyReservations()]);
    } catch {
      setFormError('Network error while booking your table.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: number) => {
    try {
      const res = await authFetch(`/api/reservations/${id}/cancel`, {
        method: 'POST',
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify('error', data.error || 'Could not cancel reservation.');
        return;
      }
      setConfirmCancelId(null);
      notify('info', 'Reservation cancelled and table released.');
      await Promise.all([fetchTables(), fetchMyReservations()]);
    } catch {
      notify('error', 'Failed to cancel reservation.');
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <div className="mb-8">
        <p className="text-xs font-semibold tracking-wider uppercase text-[#C87D24] mb-1">
          Table Hospitality
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1C1F1D] mb-2">
          Reserve Your Table
        </h1>
        <p className="text-sm sm:text-base text-[#5A635D] max-w-2xl">
          Live floor availability prevents overlapping bookings. Choose your date, evening seating,
          and preferred dining area.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Booking Form & Table Picker */}
        <form
          onSubmit={handleBook}
          className="lg:col-span-7 bg-white border border-[#E4E0D4] rounded-xl p-6 sm:p-8 space-y-6"
        >
          {formError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#3A403C] mb-1.5">
                Date
              </label>
              <div className="relative">
                <CalendarDays className="w-4 h-4 text-[#5A635D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  required
                  min={today}
                  value={reservationDate}
                  onChange={(e) => setReservationDate(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#E4E0D4] text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3A403C] mb-1.5">
                Seating Time
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 text-[#5A635D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#E4E0D4] text-sm font-mono tabular-nums bg-white"
                >
                  {RESERVATION_TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3A403C] mb-1.5">
                Guests
              </label>
              <div className="relative">
                <Users className="w-4 h-4 text-[#5A635D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={partySize}
                  onChange={(e) => setPartySize(Number(e.target.value))}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#E4E0D4] text-sm font-mono tabular-nums bg-white"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'Guest' : 'Guests'}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Available Tables Grid */}
          <div>
            <p className="text-xs font-semibold text-[#3A403C] mb-2.5">
              Select Available Table ({reservationDate} · {timeSlot})
            </p>

            {loadingTables ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-pulse">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-20 rounded-lg bg-[#F2EFE7]" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {tables.map((t) => {
                  const tooSmall = t.capacity < partySize;
                  const unavailable = !t.isAvailable;
                  const selected = selectedTableId === t.id && t.isAvailable;

                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={unavailable}
                      onClick={() => setSelectedTableId(t.id)}
                      className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                        selected
                          ? 'border-[#163C2B] bg-[#F3F7F4] ring-1 ring-[#163C2B]'
                          : 'border-[#E4E0D4] bg-white hover:bg-[#FAF8F3]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-mono text-xs font-semibold text-[#163C2B]">
                          {t.tableNumber} · {t.capacity} Seats
                        </span>
                        {t.isAvailable ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#163C2B]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Open
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#5A635D]">
                            <XCircle className="w-3.5 h-3.5" />
                            {t.isBookedForSlot ? 'Booked' : tooSmall ? 'Seats Fewer' : 'Unavailable'}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-[#1C1F1D]">{t.name}</p>
                      <p className="text-xs text-[#5A635D]">{t.locationArea}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Guest Details */}
          <div className="pt-4 border-t border-[#F2EFE7] space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="guest@example.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                  Special Requests (Optional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  placeholder="Anniversary, high chair, quiet corner"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedTableId}
              className="w-full py-3 px-6 rounded-lg bg-[#163C2B] text-white text-sm font-semibold hover:bg-[#102C1F] disabled:opacity-55 transition-colors min-h-[44px] cursor-pointer"
            >
              {submitting
                ? 'Confirming Reservation...'
                : user
                  ? 'Confirm Table Reservation'
                  : 'Sign In to Confirm Reservation'}
            </button>
          </div>
        </form>

        {/* Right: My Reservations */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-[#E4E0D4] rounded-xl p-6">
            <h2 className="font-serif text-xl font-semibold text-[#1C1F1D] mb-1">
              Your Reservations
            </h2>
            <p className="text-xs text-[#5A635D] mb-5">
              Track confirmation status or cancel upcoming bookings.
            </p>

            {!user ? (
              <div className="p-5 rounded-lg bg-[#FAF8F3] border border-[#E4E0D4] text-sm text-[#3A403C] space-y-3">
                <p>Sign in to view and manage your table bookings.</p>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'auth' })}
                  className="px-4 py-2 rounded-lg bg-[#163C2B] text-white text-xs font-semibold cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            ) : loadingMine ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-24 rounded-lg bg-[#F2EFE7]" />
                <div className="h-24 rounded-lg bg-[#F2EFE7]" />
              </div>
            ) : myReservations.length === 0 ? (
              <div className="p-6 rounded-lg bg-[#FAF8F3] border border-[#E4E0D4] text-center text-sm text-[#5A635D]">
                You do not have any table reservations yet.
              </div>
            ) : (
              <div className="space-y-3">
                {myReservations.map((res) => (
                  <div
                    key={res.id}
                    className="p-4 rounded-lg border border-[#E4E0D4] bg-[#FAF8F3] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#163C2B]">
                        {res.reservationCode}
                      </span>
                      <span className="text-xs font-semibold text-[#3A403C]">
                        {RESERVATION_STATUS_LABEL[res.status] || res.status}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-[#1C1F1D]">
                      {formatShortDate(res.reservationDate)} at {res.timeSlot} · {res.partySize}{' '}
                      {res.partySize === 1 ? 'Guest' : 'Guests'}
                    </p>
                    <p className="text-xs text-[#5A635D]">
                      Table {res.tableNumber} ({res.tableName}) · {res.locationArea}
                    </p>

                    {['PENDING', 'CONFIRMED'].includes(res.status) && (
                      <div className="pt-2">
                        {confirmCancelId === res.id ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCancel(res.id)}
                              className="px-3 py-1.5 rounded bg-red-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              Confirm Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(null)}
                              className="px-3 py-1.5 rounded border border-[#E4E0D4] bg-white text-xs font-medium cursor-pointer"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(res.id)}
                            className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                          >
                            Cancel Reservation
                          </button>
                        )}
                      </div>
                    )}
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
