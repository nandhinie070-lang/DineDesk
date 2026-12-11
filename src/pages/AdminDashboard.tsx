import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarCheck,
  ClipboardList,
  Pencil,
  Plus,
  Table2,
  Trash2,
  Upload,
  UserCog,
  Users,
  Utensils,
} from 'lucide-react';
import { DishMedia } from '../components/DishMedia.tsx';
import { useApp } from '../context/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type {
  FoodCategoryDTO,
  MenuItemDTO,
  OrderDTO,
  OrderStatus,
  ReservationDTO,
  RestaurantTableDTO,
} from '../shared/types.ts';
import {
  formatDateTime,
  formatMoney,
  formatShortDate,
  ORDER_STATUS_LABEL,
} from '../utils/format.ts';

type AdminSection =
  | 'overview'
  | 'menu'
  | 'orders'
  | 'tables'
  | 'reservations'
  | 'customers'
  | 'staff';

interface OverviewData {
  stats: {
    totalOrders: number;
    totalCustomers: number;
    totalReservations: number;
    todaySalesCents: number;
    weeklyRevenueCents: number;
    monthlyRevenueCents: number;
    pendingOrders: number;
    completedOrders: number;
  };
  dailyRevenue: Array<{ date: string; revenueCents: number; orderCount: number }>;
  popularDishes: Array<{ name: string; totalQty: number; totalRevenueCents: number }>;
  reservationStats: Array<{ status: string; count: number }>;
}

interface CustomerRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  isActive: boolean;
  createdAt: string;
  orderCount: number;
  totalSpentCents: number;
}

interface StaffRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  isActive: boolean;
  mustChangePassword: boolean;
  role: string;
  createdAt: string;
}

export function AdminDashboard() {
  const { user, navigate, notify } = useApp();
  const [section, setSection] = useState<AdminSection>('overview');

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [categories, setCategories] = useState<FoodCategoryDTO[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemDTO[]>([]);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [tables, setTables] = useState<RestaurantTableDTO[]>([]);
  const [reservations, setReservations] = useState<ReservationDTO[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');

  // Menu form state
  const [editingDishId, setEditingDishId] = useState<number | null>(null);
  const [dishCategoryId, setDishCategoryId] = useState<number>(1);
  const [dishName, setDishName] = useState('');
  const [dishDesc, setDishDesc] = useState('');
  const [dishPriceDollars, setDishPriceDollars] = useState('18.00');
  const [dishIngredients, setDishIngredients] = useState('');
  const [dishImageUrl, setDishImageUrl] = useState('');
  const [dishPrepMin, setDishPrepMin] = useState(15);
  const [dishIsVeg, setDishIsVeg] = useState(false);
  const [dishIsAvailable, setDishIsAvailable] = useState(true);
  const [dishIsFeatured, setDishIsFeatured] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  // Category quick create
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Table form state
  const [editingTableId, setEditingTableId] = useState<number | null>(null);
  const [tblNumber, setTblNumber] = useState('');
  const [tblName, setTblName] = useState('');
  const [tblCapacity, setTblCapacity] = useState(4);
  const [tblArea, setTblArea] = useState('Main Dining');
  const [tblAvailable, setTblAvailable] = useState(true);

  // Staff form state
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffAutoTemp, setStaffAutoTemp] = useState(true);
  const [staffRequireReset, setStaffRequireReset] = useState(true);
  const [issuedCredential, setIssuedCredential] = useState<{
    email: string;
    password: string;
    kind: 'created' | 'reset';
  } | null>(null);
  const [resetTargetId, setResetTargetId] = useState<number | null>(null);
  const [resetMode, setResetMode] = useState<'generate' | 'manual'>('generate');
  const [resetManualPassword, setResetManualPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  const loadAllAdminData = useCallback(async () => {
    if (!user || user.role !== 'ADMIN') {
      setLoading(false);
      return;
    }
    try {
      const [ovRes, menuRes, ordRes, tblRes, resRes, custRes, staffRes] = await Promise.all([
        authFetch('/api/admin/overview'),
        authFetch('/api/menu?includeUnavailable=true'),
        authFetch('/api/orders'),
        authFetch('/api/admin/tables'),
        authFetch('/api/reservations'),
        authFetch('/api/admin/customers'),
        authFetch('/api/admin/staff'),
      ]);

      if (ovRes.ok) setOverview((await ovRes.json()) as OverviewData);
      if (menuRes.ok) {
        const m = (await menuRes.json()) as {
          categories: FoodCategoryDTO[];
          items: MenuItemDTO[];
        };
        setCategories(m.categories || []);
        setMenuItems(m.items || []);
        if (m.categories?.[0]) setDishCategoryId((prev) => prev || m.categories[0].id);
      }
      if (ordRes.ok) setOrders(((await ordRes.json()) as { orders: OrderDTO[] }).orders || []);
      if (tblRes.ok)
        setTables(((await tblRes.json()) as { tables: RestaurantTableDTO[] }).tables || []);
      if (resRes.ok)
        setReservations(
          ((await resRes.json()) as { reservations: ReservationDTO[] }).reservations || [],
        );
      if (custRes.ok)
        setCustomers(((await custRes.json()) as { customers: CustomerRow[] }).customers || []);
      if (staffRes.ok)
        setStaff(((await staffRes.json()) as { staff: StaffRow[] }).staff || []);
    } catch {
      notify('error', 'Unable to load some admin data.');
    } finally {
      setLoading(false);
    }
  }, [user, notify]);

  useEffect(() => {
    loadAllAdminData();
  }, [loadAllAdminData]);

  if (!user || user.role !== 'ADMIN') {
    const isKitchenUser = user?.role === 'KITCHEN';
    return (
      <div className="max-w-[700px] mx-auto px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-semibold text-[#1C1F1D] mb-2">
          Administrator Authorization Required
        </h1>
        <p className="text-sm text-[#5A635D] mb-6">
          Only restaurant administrators can access menu management, staff accounts, and revenue
          analytics.
        </p>
        <button
          type="button"
          onClick={() =>
            navigate({ page: isKitchenUser ? 'kitchen' : user ? 'home' : 'auth' })
          }
          className="px-6 py-3 rounded-lg bg-[#163C2B] text-white text-sm font-semibold cursor-pointer"
        >
          {isKitchenUser ? 'Return to Kitchen Dashboard' : user ? 'Return Home' : 'Admin Sign In'}
        </button>
      </div>
    );
  }

  const resetDishForm = () => {
    setEditingDishId(null);
    setDishName('');
    setDishDesc('');
    setDishPriceDollars('18.00');
    setDishIngredients('');
    setDishImageUrl('');
    setDishPrepMin(15);
    setDishIsVeg(false);
    setDishIsAvailable(true);
    setDishIsFeatured(false);
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      notify('error', 'Image must be smaller than 2MB.');
      return;
    }
    setUploadingImg(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Read failed'));
        reader.readAsDataURL(file);
      });
      const res = await authFetch('/api/admin/upload-image', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      const data = (await res.json()) as { imageUrl?: string; error?: string };
      if (!res.ok || !data.imageUrl) {
        notify('error', data.error || 'Image upload failed.');
        return;
      }
      setDishImageUrl(data.imageUrl);
      notify('success', 'Dish photo uploaded.');
    } catch {
      notify('error', 'Unable to process image upload.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceCents = Math.round(Number(dishPriceDollars) * 100);
    if (!Number.isFinite(priceCents) || priceCents < 50) {
      notify('error', 'Enter a valid price of at least $0.50.');
      return;
    }

    const payload = {
      categoryId: Number(dishCategoryId),
      name: dishName.trim(),
      description: dishDesc.trim(),
      priceCents,
      imageUrl: dishImageUrl.trim() || 'svg://bowl',
      ingredients: dishIngredients.trim(),
      isVeg: dishIsVeg,
      isAvailable: dishIsAvailable,
      isFeatured: dishIsFeatured,
      prepTimeMinutes: Number(dishPrepMin),
    };

    const url = editingDishId ? `/api/admin/menu/${editingDishId}` : '/api/admin/menu';
    const method = editingDishId ? 'PATCH' : 'POST';

    const res = await authFetch(url, { method, body: JSON.stringify(payload) });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify('error', data.error || 'Failed to save menu item.');
      return;
    }
    notify('success', editingDishId ? 'Menu item updated.' : 'Menu item added.');
    resetDishForm();
    loadAllAdminData();
  };

  const handleDeleteDish = async (id: number) => {
    const res = await authFetch(`/api/admin/menu/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      notify('error', 'Unable to delete dish.');
      return;
    }
    notify('info', 'Dish removed from menu (past orders preserved).');
    loadAllAdminData();
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({
        name: newCatName.trim(),
        description: newCatDesc.trim(),
        sortOrder: categories.length + 1,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify('error', data.error || 'Could not create category.');
      return;
    }
    setNewCatName('');
    setNewCatDesc('');
    notify('success', 'Category created.');
    loadAllAdminData();
  };

  const handleSaveTable = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingTableId ? `/api/admin/tables/${editingTableId}` : '/api/admin/tables';
    const method = editingTableId ? 'PATCH' : 'POST';
    const res = await authFetch(url, {
      method,
      body: JSON.stringify({
        tableNumber: tblNumber.trim(),
        name: tblName.trim(),
        capacity: Number(tblCapacity),
        locationArea: tblArea.trim(),
        isAvailable: tblAvailable,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify('error', data.error || 'Failed to save table.');
      return;
    }
    notify('success', editingTableId ? 'Table updated.' : 'Table added.');
    setEditingTableId(null);
    setTblNumber('');
    setTblName('');
    setTblCapacity(4);
    loadAllAdminData();
  };

  const handleDeleteTable = async (id: number) => {
    const res = await authFetch(`/api/admin/tables/${id}`, { method: 'DELETE' });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify('error', data.error || 'Cannot delete table.');
      return;
    }
    notify('info', 'Table deleted.');
    loadAllAdminData();
  };

  const handleReservationStatus = async (id: number, status: string) => {
    const res = await authFetch(`/api/reservations/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      notify('error', 'Failed to update reservation.');
      return;
    }
    notify('success', `Reservation marked ${status.toLowerCase()}.`);
    loadAllAdminData();
  };

  const handleOrderStatus = async (id: number, status: OrderStatus) => {
    const res = await authFetch(`/api/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify('error', data.error || 'Unable to update order.');
      return;
    }
    notify('success', `Order updated to ${ORDER_STATUS_LABEL[status]}.`);
    loadAllAdminData();
  };

  const handleToggleCustomer = async (id: number, nextActive: boolean) => {
    const res = await authFetch(`/api/admin/customers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: nextActive }),
    });
    if (!res.ok) {
      notify('error', 'Could not update customer status.');
      return;
    }
    notify('success', nextActive ? 'Customer reactivated.' : 'Customer disabled.');
    loadAllAdminData();
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = staffEmail.trim().toLowerCase();
    const res = await authFetch('/api/admin/staff', {
      method: 'POST',
      body: JSON.stringify({
        name: staffName.trim(),
        email: targetEmail,
        password: staffAutoTemp ? undefined : staffPassword,
        generateTemporaryPassword: staffAutoTemp,
        requirePasswordChange: staffAutoTemp ? true : staffRequireReset,
        phone: staffPhone.trim(),
      }),
    });
    const data = (await res.json()) as {
      error?: string;
      temporaryPassword?: string | null;
    };
    if (!res.ok) {
      notify('error', data.error || 'Could not create kitchen staff account.');
      return;
    }
    if (data.temporaryPassword) {
      setIssuedCredential({
        email: targetEmail,
        password: data.temporaryPassword,
        kind: 'created',
      });
    } else {
      setIssuedCredential(null);
    }
    setStaffName('');
    setStaffEmail('');
    setStaffPassword('');
    setStaffPhone('');
    notify('success', 'Kitchen staff account created.');
    loadAllAdminData();
  };

  const handleResetStaffPassword = async (id: number, email: string) => {
    setResetBusy(true);
    try {
      const res = await authFetch(`/api/admin/staff/${id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({
          mode: resetMode,
          newPassword: resetMode === 'manual' ? resetManualPassword : undefined,
          requirePasswordChange: true,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        temporaryPassword?: string | null;
      };
      if (!res.ok) {
        notify('error', data.error || 'Could not reset staff password.');
        return;
      }
      if (data.temporaryPassword) {
        setIssuedCredential({
          email,
          password: data.temporaryPassword,
          kind: 'reset',
        });
      }
      setResetTargetId(null);
      setResetManualPassword('');
      notify('success', `Temporary password issued for ${email}. Staff must change it at next login.`);
      loadAllAdminData();
    } finally {
      setResetBusy(false);
    }
  };

  const handleToggleStaff = async (id: number, nextActive: boolean) => {
    const res = await authFetch(`/api/admin/staff/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: nextActive }),
    });
    if (!res.ok) {
      notify('error', 'Could not update staff account.');
      return;
    }
    notify('success', nextActive ? 'Staff account enabled.' : 'Staff account disabled.');
    loadAllAdminData();
  };

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview & Reports', icon: BarChart3 },
    { id: 'menu', label: 'Menu & Categories', icon: Utensils },
    { id: 'orders', label: 'Orders', icon: ClipboardList },
    { id: 'tables', label: 'Tables', icon: Table2 },
    { id: 'reservations', label: 'Reservations', icon: CalendarCheck },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'staff', label: 'Kitchen Staff', icon: UserCog },
  ];

  const maxDailyRevenue = Math.max(
    1,
    ...(overview?.dailyRevenue.map((d) => d.revenueCents) || [1]),
  );

  const filteredOrders = orders.filter((o) => {
    if (orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) return false;
    if (orderSearch.trim()) {
      const q = orderSearch.trim().toLowerCase();
      return `${o.orderNumber} ${o.customerName} ${o.customerPhone}`.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#C87D24] mb-1">
          Operations Console
        </p>
        <h1 className="font-serif text-3xl font-semibold text-[#1C1F1D]">
          DineDesk Administration
        </h1>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Responsive Navigation: Horizontal Scroll Tabs on Mobile/Tablet, Sidebar on Desktop */}
        <aside className="w-full lg:w-64 shrink-0">
          <div className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0 bg-white border border-[#E4E0D4] rounded-xl p-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#163C2B] text-white'
                      : 'text-[#3A403C] hover:bg-[#FAF8F3]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {loading ? (
            <div className="bg-white border border-[#E4E0D4] rounded-xl p-8 animate-pulse space-y-4">
              <div className="h-6 bg-[#F2EFE7] rounded w-48" />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-24 rounded-lg bg-[#F2EFE7]" />
                ))}
              </div>
            </div>
          ) : null}

          {/* SECTION 1: OVERVIEW & REPORTS */}
          {!loading && section === 'overview' && overview && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E4E0D4] rounded-xl p-5">
                  <p className="text-xs font-medium text-[#5A635D]">Today’s Sales</p>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#163C2B] mt-1">
                    {formatMoney(overview.stats.todaySalesCents)}
                  </p>
                  <p className="text-xs text-[#5A635D] mt-1">
                    7-day: {formatMoney(overview.stats.weeklyRevenueCents)}
                  </p>
                </div>

                <div className="bg-white border border-[#E4E0D4] rounded-xl p-5">
                  <p className="text-xs font-medium text-[#5A635D]">Total Orders</p>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#1C1F1D] mt-1">
                    {overview.stats.totalOrders}
                  </p>
                  <p className="text-xs text-[#5A635D] mt-1">
                    {overview.stats.pendingOrders} pending · {overview.stats.completedOrders} completed
                  </p>
                </div>

                <div className="bg-white border border-[#E4E0D4] rounded-xl p-5">
                  <p className="text-xs font-medium text-[#5A635D]">Registered Guests</p>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#1C1F1D] mt-1">
                    {overview.stats.totalCustomers}
                  </p>
                  <p className="text-xs text-[#5A635D] mt-1">
                    30-day revenue: {formatMoney(overview.stats.monthlyRevenueCents)}
                  </p>
                </div>

                <div className="bg-white border border-[#E4E0D4] rounded-xl p-5">
                  <p className="text-xs font-medium text-[#5A635D]">Table Reservations</p>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#1C1F1D] mt-1">
                    {overview.stats.totalReservations}
                  </p>
                  <p className="text-xs text-[#5A635D] mt-1">
                    {tables.length} active dining tables
                  </p>
                </div>
              </div>

              {/* 7-Day Revenue & Popular Dishes */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-7 bg-white border border-[#E4E0D4] rounded-xl p-6">
                  <h2 className="font-serif text-lg font-semibold text-[#1C1F1D] mb-4">
                    7-Day Revenue Report
                  </h2>
                  <div className="space-y-3">
                    {overview.dailyRevenue.map((day) => {
                      const pct = Math.round((day.revenueCents / maxDailyRevenue) * 100);
                      return (
                        <div key={day.date} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-mono text-[#3A403C]">
                              {formatShortDate(day.date)} ({day.orderCount} orders)
                            </span>
                            <span className="font-mono tabular-nums font-semibold text-[#163C2B]">
                              {formatMoney(day.revenueCents)}
                            </span>
                          </div>
                          <div className="h-2.5 rounded-full bg-[#F2EFE7] overflow-hidden">
                            <div
                              className="h-full bg-[#163C2B] rounded-full transition-all"
                              style={{ width: `${Math.max(pct, day.revenueCents > 0 ? 4 : 0)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="xl:col-span-5 bg-white border border-[#E4E0D4] rounded-xl p-6 space-y-5">
                  <div>
                    <h2 className="font-serif text-lg font-semibold text-[#1C1F1D] mb-3">
                      Popular Dishes
                    </h2>
                    {overview.popularDishes.length === 0 ? (
                      <p className="text-sm text-[#5A635D]">
                        No order volume recorded yet. Placed orders will populate top dishes here.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#F2EFE7]">
                        {overview.popularDishes.map((d) => (
                          <div
                            key={d.name}
                            className="py-2.5 flex items-center justify-between gap-2 text-sm"
                          >
                            <span className="font-medium text-[#1C1F1D] truncate">{d.name}</span>
                            <span className="font-mono tabular-nums text-xs text-[#5A635D] shrink-0">
                              {d.totalQty} sold · {formatMoney(d.totalRevenueCents)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-[#F2EFE7]">
                    <h3 className="font-serif text-base font-semibold text-[#1C1F1D] mb-2">
                      Reservation Breakdown
                    </h3>
                    {overview.reservationStats.length === 0 ? (
                      <p className="text-xs text-[#5A635D]">No reservation records yet.</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {overview.reservationStats.map((rs) => (
                          <div
                            key={rs.status}
                            className="p-2.5 rounded-lg bg-[#FAF8F3] border border-[#E4E0D4] flex justify-between text-xs"
                          >
                            <span className="font-medium">{rs.status}</span>
                            <span className="font-mono tabular-nums font-semibold">{rs.count}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: MENU & CATEGORIES */}
          {!loading && section === 'menu' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-5 space-y-6">
                <form
                  onSubmit={handleSaveDish}
                  className="bg-white border border-[#E4E0D4] rounded-xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-lg font-semibold text-[#1C1F1D]">
                      {editingDishId ? 'Edit Menu Item' : 'Add Menu Item'}
                    </h2>
                    {editingDishId && (
                      <button
                        type="button"
                        onClick={resetDishForm}
                        className="text-xs font-semibold text-[#5A635D] hover:underline cursor-pointer"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                        Category
                      </label>
                      <select
                        value={dishCategoryId}
                        onChange={(e) => setDishCategoryId(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm bg-white"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                        Price (USD)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.50"
                        required
                        value={dishPriceDollars}
                        onChange={(e) => setDishPriceDollars(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                      Dish Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={dishName}
                      onChange={(e) => setDishName(e.target.value)}
                      placeholder="Pan-Seared Sea Bass"
                      className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                      Description
                    </label>
                    <textarea
                      required
                      minLength={5}
                      rows={2}
                      value={dishDesc}
                      onChange={(e) => setDishDesc(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                      Ingredients
                    </label>
                    <input
                      type="text"
                      value={dishIngredients}
                      onChange={(e) => setDishIngredients(e.target.value)}
                      placeholder="Sea bass, fennel, citrus, olive oil"
                      className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#3A403C]">
                      Dish Photo (Upload or URL)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={dishImageUrl}
                        onChange={(e) => setDishImageUrl(e.target.value)}
                        placeholder="/uploads/... or https://..."
                        className="flex-1 px-3 py-2 rounded-lg border border-[#E4E0D4] text-xs"
                      />
                      <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#E4E0D4] bg-[#FAF8F3] text-xs font-semibold cursor-pointer hover:bg-[#F2EFE7]">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingImg ? 'Uploading...' : 'Upload File'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleImageFile}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-[#3A403C] mb-1">
                        Prep Time (min)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={dishPrepMin}
                        onChange={(e) => setDishPrepMin(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] font-mono"
                      />
                    </div>
                    <div className="flex flex-col justify-end gap-1.5">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={dishIsVeg}
                          onChange={(e) => setDishIsVeg(e.target.checked)}
                          className="accent-[#163C2B]"
                        />
                        <span>Vegetarian</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={dishIsAvailable}
                          onChange={(e) => setDishIsAvailable(e.target.checked)}
                          className="accent-[#163C2B]"
                        />
                        <span>Available Now</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={dishIsFeatured}
                          onChange={(e) => setDishIsFeatured(e.target.checked)}
                          className="accent-[#163C2B]"
                        />
                        <span>Featured on Home</span>
                      </label>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-lg bg-[#163C2B] text-white text-sm font-semibold hover:bg-[#102C1F] cursor-pointer"
                  >
                    {editingDishId ? 'Update Menu Item' : 'Add Dish to Menu'}
                  </button>
                </form>

                <form
                  onSubmit={handleCreateCategory}
                  className="bg-white border border-[#E4E0D4] rounded-xl p-6 space-y-3"
                >
                  <h3 className="font-serif text-base font-semibold text-[#1C1F1D]">
                    Add Food Category
                  </h3>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Category name (e.g. Wood-Fired Pizzas)"
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                  />
                  <input
                    type="text"
                    value={newCatDesc}
                    onChange={(e) => setNewCatDesc(e.target.value)}
                    placeholder="Short category description"
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#163C2B] text-[#163C2B] text-xs font-semibold hover:bg-[#F3F7F4] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Category</span>
                  </button>
                </form>
              </div>

              <div className="xl:col-span-7 bg-white border border-[#E4E0D4] rounded-xl p-6">
                <h2 className="font-serif text-lg font-semibold text-[#1C1F1D] mb-4">
                  Current Menu ({menuItems.length} dishes)
                </h2>
                <div className="divide-y divide-[#F2EFE7]">
                  {menuItems.map((item) => (
                    <div
                      key={item.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-16 h-16 rounded-lg overflow-hidden border border-[#E4E0D4] shrink-0">
                          <DishMedia imageUrl={item.imageUrl} name={item.name} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1C1F1D] truncate">
                            {item.name}
                          </p>
                          <p className="text-xs text-[#5A635D]">
                            {item.categoryName} · {item.isVeg ? 'Veg' : 'Non-Veg'} ·{' '}
                            <span
                              className={
                                item.isAvailable ? 'text-[#163C2B] font-medium' : 'text-red-700'
                              }
                            >
                              {item.isAvailable ? 'Available' : 'Out of Stock'}
                            </span>
                          </p>
                          <p className="font-mono tabular-nums text-xs font-semibold text-[#163C2B] mt-0.5">
                            {formatMoney(item.priceCents)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDishId(item.id);
                            setDishCategoryId(item.categoryId);
                            setDishName(item.name);
                            setDishDesc(item.description);
                            setDishPriceDollars((item.priceCents / 100).toFixed(2));
                            setDishIngredients(item.ingredients);
                            setDishImageUrl(item.imageUrl);
                            setDishPrepMin(item.prepTimeMinutes);
                            setDishIsVeg(item.isVeg);
                            setDishIsAvailable(item.isAvailable);
                            setDishIsFeatured(item.isFeatured);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E4E0D4] text-xs font-medium hover:bg-[#FAF8F3] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDish(item.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: ORDERS */}
          {!loading && section === 'orders' && (
            <div className="bg-white border border-[#E4E0D4] rounded-xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row gap-3 justify-between">
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search order #, guest name, phone..."
                  className="px-3.5 py-2 rounded-lg border border-[#E4E0D4] text-sm flex-1 max-w-md"
                />
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="px-3.5 py-2 rounded-lg border border-[#E4E0D4] text-sm bg-white"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="PENDING">Pending</option>
                  <option value="CONFIRMED">Confirmed</option>
                  <option value="PREPARING">Preparing</option>
                  <option value="READY">Ready</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>

              {filteredOrders.length === 0 ? (
                <p className="text-sm text-[#5A635D] py-8 text-center">
                  No orders match this filter.
                </p>
              ) : (
                <div className="space-y-3">
                  {filteredOrders.map((o) => (
                    <div
                      key={o.id}
                      className="p-4 rounded-xl border border-[#E4E0D4] bg-[#FAF8F3] flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A635D]">
                          <span className="font-mono font-semibold text-[#163C2B]">
                            {o.orderNumber}
                          </span>
                          <span>·</span>
                          <span>{formatDateTime(o.createdAt)}</span>
                          <span>·</span>
                          <span>{o.orderType}</span>
                        </div>
                        <p className="text-sm font-semibold text-[#1C1F1D]">
                          {o.customerName} ({o.customerPhone}) —{' '}
                          <span className="font-mono tabular-nums">
                            {formatMoney(o.totalCents)}
                          </span>
                        </p>
                        <p className="text-xs text-[#5A635D]">
                          {o.items.map((it) => `${it.quantity}x ${it.itemNameSnapshot}`).join(', ')}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold px-2.5 py-1 rounded bg-white border border-[#E4E0D4]">
                          {ORDER_STATUS_LABEL[o.status]}
                        </span>
                        {o.status === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() => handleOrderStatus(o.id, 'CONFIRMED')}
                            className="px-3 py-1.5 rounded-lg bg-[#163C2B] text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                        )}
                        {o.status === 'CONFIRMED' && (
                          <button
                            type="button"
                            onClick={() => handleOrderStatus(o.id, 'PREPARING')}
                            className="px-3 py-1.5 rounded-lg bg-[#163C2B] text-white text-xs font-semibold cursor-pointer"
                          >
                            Prepare
                          </button>
                        )}
                        {o.status === 'PREPARING' && (
                          <button
                            type="button"
                            onClick={() => handleOrderStatus(o.id, 'READY')}
                            className="px-3 py-1.5 rounded-lg bg-[#163C2B] text-white text-xs font-semibold cursor-pointer"
                          >
                            Mark Ready
                          </button>
                        )}
                        {o.status === 'READY' && (
                          <button
                            type="button"
                            onClick={() => handleOrderStatus(o.id, 'COMPLETED')}
                            className="px-3 py-1.5 rounded-lg bg-[#163C2B] text-white text-xs font-semibold cursor-pointer"
                          >
                            Complete
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SECTION 4: TABLES */}
          {!loading && section === 'tables' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleSaveTable}
                className="xl:col-span-4 bg-white border border-[#E4E0D4] rounded-xl p-6 space-y-4"
              >
                <h2 className="font-serif text-lg font-semibold text-[#1C1F1D]">
                  {editingTableId ? 'Edit Dining Table' : 'Add Dining Table'}
                </h2>
                <input
                  type="text"
                  required
                  value={tblNumber}
                  onChange={(e) => setTblNumber(e.target.value)}
                  placeholder="Table code (e.g. T07)"
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm font-mono"
                />
                <input
                  type="text"
                  required
                  value={tblName}
                  onChange={(e) => setTblName(e.target.value)}
                  placeholder="Table name (e.g. Corner Booth)"
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Seats</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      required
                      value={tblCapacity}
                      onChange={(e) => setTblCapacity(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Area</label>
                    <input
                      type="text"
                      required
                      value={tblArea}
                      onChange={(e) => setTblArea(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tblAvailable}
                    onChange={(e) => setTblAvailable(e.target.checked)}
                    className="accent-[#163C2B]"
                  />
                  <span>Table active for bookings</span>
                </label>
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-[#163C2B] text-white text-sm font-semibold cursor-pointer"
                >
                  {editingTableId ? 'Update Table' : 'Save Table'}
                </button>
              </form>

              <div className="xl:col-span-8 bg-white border border-[#E4E0D4] rounded-xl p-6">
                <h2 className="font-serif text-lg font-semibold text-[#1C1F1D] mb-4">
                  Floor Plan Tables ({tables.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {tables.map((t) => (
                    <div
                      key={t.id}
                      className="p-4 rounded-xl border border-[#E4E0D4] bg-[#FAF8F3] flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-mono text-xs font-semibold text-[#163C2B]">
                          {t.tableNumber} · {t.capacity} Seats
                        </p>
                        <p className="text-sm font-semibold text-[#1C1F1D]">{t.name}</p>
                        <p className="text-xs text-[#5A635D]">
                          {t.locationArea} · {t.isAvailable ? 'Active' : 'Disabled'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTableId(t.id);
                            setTblNumber(t.tableNumber);
                            setTblName(t.name);
                            setTblCapacity(t.capacity);
                            setTblArea(t.locationArea);
                            setTblAvailable(t.isAvailable);
                          }}
                          className="p-2 rounded-lg border border-[#E4E0D4] bg-white hover:bg-[#F2EFE7] cursor-pointer"
                          aria-label={`Edit ${t.tableNumber}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTable(t.id)}
                          className="p-2 rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50 cursor-pointer"
                          aria-label={`Delete ${t.tableNumber}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 5: RESERVATIONS */}
          {!loading && section === 'reservations' && (
            <div className="bg-white border border-[#E4E0D4] rounded-xl p-6 space-y-4">
              <h2 className="font-serif text-lg font-semibold text-[#1C1F1D]">
                Reservation Schedule ({reservations.length})
              </h2>
              {reservations.length === 0 ? (
                <p className="text-sm text-[#5A635D]">No table reservations yet.</p>
              ) : (
                <div className="space-y-3">
                  {reservations.map((r) => (
                    <div
                      key={r.id}
                      className="p-4 rounded-xl border border-[#E4E0D4] bg-[#FAF8F3] flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <p className="font-mono text-xs font-semibold text-[#163C2B]">
                          {r.reservationCode} · {formatShortDate(r.reservationDate)} at {r.timeSlot}
                        </p>
                        <p className="text-sm font-semibold text-[#1C1F1D]">
                          {r.customerName} ({r.partySize} guests) — Table {r.tableNumber} (
                          {r.tableName})
                        </p>
                        <p className="text-xs text-[#5A635D]">
                          {r.customerEmail} · {r.customerPhone} · Status: {r.status}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {r.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleReservationStatus(r.id, 'CONFIRMED')}
                              className="px-3 py-1.5 rounded-lg bg-[#163C2B] text-white text-xs font-semibold cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReservationStatus(r.id, 'REJECTED')}
                              className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold bg-white cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {r.status === 'CONFIRMED' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleReservationStatus(r.id, 'COMPLETED')}
                              className="px-3 py-1.5 rounded-lg bg-[#163C2B] text-white text-xs font-semibold cursor-pointer"
                            >
                              Seat / Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReservationStatus(r.id, 'CANCELLED')}
                              className="px-3 py-1.5 rounded-lg border border-[#E4E0D4] bg-white text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SECTION 6: CUSTOMERS */}
          {!loading && section === 'customers' && (
            <div className="bg-white border border-[#E4E0D4] rounded-xl p-6 space-y-4">
              <h2 className="font-serif text-lg font-semibold text-[#1C1F1D]">
                Guest Directory ({customers.length})
              </h2>
              {customers.length === 0 ? (
                <p className="text-sm text-[#5A635D]">No customer accounts registered yet.</p>
              ) : (
                <div className="space-y-3">
                  {customers.map((c) => (
                    <div
                      key={c.id}
                      className="p-4 rounded-xl border border-[#E4E0D4] bg-[#FAF8F3] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#1C1F1D]">{c.name}</p>
                        <p className="text-xs text-[#5A635D]">
                          {c.email} {c.phone ? `· ${c.phone}` : ''}
                        </p>
                        <p className="text-xs font-mono tabular-nums text-[#163C2B] mt-1">
                          {c.orderCount} orders · {formatMoney(c.totalSpentCents)} lifetime spend
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleCustomer(c.id, !c.isActive)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer self-start sm:self-auto ${
                          c.isActive
                            ? 'border-red-200 text-red-700 bg-white hover:bg-red-50'
                            : 'border-[#163C2B] text-[#163C2B] bg-white hover:bg-[#F3F7F4]'
                        }`}
                      >
                        {c.isActive ? 'Disable Account' : 'Reactivate'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SECTION 7: KITCHEN STAFF */}
          {!loading && section === 'staff' && (
            <div className="space-y-6">
              {issuedCredential && (
                <div className="bg-[#FDF6EC] border border-[#C87D24] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#9A5B13]">
                      {issuedCredential.kind === 'created'
                        ? 'New Staff Temporary Credentials (Shown Once)'
                        : 'Temporary Password Reset (Shown Once)'}
                    </p>
                    <p className="text-sm text-[#1C1F1D]">
                      Email: <span className="font-mono font-semibold">{issuedCredential.email}</span>
                    </p>
                    <p className="text-sm text-[#1C1F1D]">
                      Temporary Password:{' '}
                      <code className="px-2 py-0.5 rounded bg-white border border-[#E4E0D4] font-mono font-semibold select-all">
                        {issuedCredential.password}
                      </code>
                    </p>
                    <p className="text-xs text-[#5A635D]">
                      Copy and share this password securely now. It is stored hashed and will require
                      a new private password at first login.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(issuedCredential.password).catch(() => undefined);
                        notify('info', 'Temporary password copied to clipboard.');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#163C2B] text-white text-xs font-semibold cursor-pointer"
                    >
                      Copy Password
                    </button>
                    <button
                      type="button"
                      onClick={() => setIssuedCredential(null)}
                      className="px-3.5 py-2 rounded-lg border border-[#E4E0D4] bg-white text-xs font-semibold cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <form
                  onSubmit={handleCreateStaff}
                  className="xl:col-span-5 bg-white border border-[#E4E0D4] rounded-xl p-6 space-y-4"
                >
                  <h2 className="font-serif text-lg font-semibold text-[#1C1F1D]">
                    Create Kitchen Staff Account
                  </h2>
                  <p className="text-xs text-[#5A635D]">
                    Only administrators can provision kitchen staff credentials. Each staff login
                    uses its own unique email and hashed password and is restricted strictly to the
                    Kitchen Dashboard.
                  </p>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="Chef / Staff Name"
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                  />
                  <input
                    type="email"
                    required
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    placeholder="kitchen@dinedesk.com"
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                  />
                  <input
                    type="tel"
                    value={staffPhone}
                    onChange={(e) => setStaffPhone(e.target.value)}
                    placeholder="Phone (optional)"
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                  />

                  <div className="p-3.5 rounded-lg bg-[#FAF8F3] border border-[#E4E0D4] space-y-2.5">
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#1C1F1D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={staffAutoTemp}
                        onChange={(e) => setStaffAutoTemp(e.target.checked)}
                        className="accent-[#163C2B]"
                      />
                      <span>Generate secure temporary password (Recommended)</span>
                    </label>

                    {!staffAutoTemp && (
                      <>
                        <input
                          type="password"
                          required={!staffAutoTemp}
                          minLength={8}
                          value={staffPassword}
                          onChange={(e) => setStaffPassword(e.target.value)}
                          placeholder="Assign temporary password (8+ chars)"
                          className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] bg-white text-sm"
                        />
                        <label className="flex items-center gap-2 text-xs text-[#3A403C] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={staffRequireReset}
                            onChange={(e) => setStaffRequireReset(e.target.checked)}
                            className="accent-[#163C2B]"
                          />
                          <span>Require password change on first login</span>
                        </label>
                      </>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-lg bg-[#163C2B] text-white text-sm font-semibold hover:bg-[#102C1F] cursor-pointer"
                  >
                    Create Kitchen Staff
                  </button>
                </form>

                <div className="xl:col-span-7 bg-white border border-[#E4E0D4] rounded-xl p-6 space-y-4">
                  <h2 className="font-serif text-lg font-semibold text-[#1C1F1D]">
                    Active Kitchen Team ({staff.length})
                  </h2>
                  {staff.length === 0 ? (
                    <p className="text-sm text-[#5A635D]">
                      No kitchen staff accounts created yet. Use the form on the left to add your
                      first kitchen team login.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {staff.map((s) => (
                        <div
                          key={s.id}
                          className="p-4 rounded-xl border border-[#E4E0D4] bg-[#FAF8F3] space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-[#1C1F1D]">{s.name}</p>
                              <p className="text-xs text-[#5A635D]">
                                {s.email} · {s.isActive ? 'Active' : 'Disabled'}
                                {s.mustChangePassword ? ' · Password change pending' : ''}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setResetTargetId((prev) => (prev === s.id ? null : s.id));
                                  setResetMode('generate');
                                  setResetManualPassword('');
                                }}
                                className="px-3 py-1.5 rounded-lg border border-[#E4E0D4] bg-white text-xs font-semibold text-[#1C1F1D] hover:bg-[#F2EFE7] cursor-pointer"
                              >
                                Reset Password
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleStaff(s.id, !s.isActive)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                                  s.isActive
                                    ? 'border-red-200 text-red-700 bg-white'
                                    : 'border-[#163C2B] text-[#163C2B] bg-white'
                                }`}
                              >
                                {s.isActive ? 'Disable' : 'Enable'}
                              </button>
                            </div>
                          </div>

                          {resetTargetId === s.id && (
                            <div className="p-3.5 rounded-lg bg-white border border-[#E4E0D4] space-y-3">
                              <p className="text-xs font-semibold text-[#1C1F1D]">
                                Issue Temporary Password Reset for {s.name}
                              </p>
                              <div className="flex flex-wrap gap-3 text-xs">
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name={`reset-mode-${s.id}`}
                                    checked={resetMode === 'generate'}
                                    onChange={() => setResetMode('generate')}
                                    className="accent-[#163C2B]"
                                  />
                                  <span>Auto-generate one-time password</span>
                                </label>
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name={`reset-mode-${s.id}`}
                                    checked={resetMode === 'manual'}
                                    onChange={() => setResetMode('manual')}
                                    className="accent-[#163C2B]"
                                  />
                                  <span>Enter custom temporary password</span>
                                </label>
                              </div>

                              {resetMode === 'manual' && (
                                <input
                                  type="password"
                                  minLength={8}
                                  value={resetManualPassword}
                                  onChange={(e) => setResetManualPassword(e.target.value)}
                                  placeholder="New temporary password (8+ chars)"
                                  className="w-full px-3 py-2 rounded-lg border border-[#E4E0D4] text-xs"
                                />
                              )}

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={
                                    resetBusy ||
                                    (resetMode === 'manual' && resetManualPassword.length < 8)
                                  }
                                  onClick={() => handleResetStaffPassword(s.id, s.email)}
                                  className="px-3.5 py-2 rounded-lg bg-[#163C2B] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                                >
                                  {resetBusy ? 'Resetting...' : 'Confirm Password Reset'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setResetTargetId(null)}
                                  className="px-3 py-2 rounded-lg border border-[#E4E0D4] text-xs font-medium cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
