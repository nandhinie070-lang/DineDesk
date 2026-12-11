import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  auth,
  authFetch,
  getMemorySessionToken,
  logOutFirebase,
  setMemorySessionToken,
  signInWithGoogle,
} from '../lib/firebase.ts';
import type { AuthUser, CartItem, MenuItemDTO } from '../shared/types.ts';

export type AppRoute =
  | { page: 'home' }
  | { page: 'menu' }
  | { page: 'dish'; dishId: number }
  | { page: 'reserve' }
  | { page: 'orders' }
  | { page: 'profile' }
  | { page: 'auth' }
  | { page: 'kitchen' }
  | { page: 'admin' };

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  route: AppRoute;
  navigate: (next: AppRoute) => void;
  user: AuthUser | null;
  authLoading: boolean;
  setSessionUser: (user: AuthUser | null, token?: string | null) => void;
  loginWithGoogle: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (item: MenuItemDTO, quantity?: number, instructions?: string) => void;
  updateCartQuantity: (menuItemId: number, delta: number) => void;
  removeFromCart: (menuItemId: number) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotalCents: number;
  toasts: ToastMessage[];
  notify: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: number) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function parsePathToRoute(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/home') return { page: 'home' };
  if (clean === '/menu') return { page: 'menu' };
  if (clean.startsWith('/menu/')) {
    const id = Number(clean.slice('/menu/'.length));
    if (Number.isInteger(id) && id > 0) return { page: 'dish', dishId: id };
  }
  if (clean === '/reserve') return { page: 'reserve' };
  if (clean === '/orders') return { page: 'orders' };
  if (clean === '/profile') return { page: 'profile' };
  if (clean === '/auth') return { page: 'auth' };
  if (clean === '/kitchen') return { page: 'kitchen' };
  if (clean === '/admin') return { page: 'admin' };
  return { page: 'home' };
}

function routeToPath(route: AppRoute): string {
  switch (route.page) {
    case 'home':
      return '/';
    case 'menu':
      return '/menu';
    case 'dish':
      return `/menu/${route.dishId}`;
    case 'reserve':
      return '/reserve';
    case 'orders':
      return '/orders';
    case 'profile':
      return '/profile';
    case 'auth':
      return '/auth';
    case 'kitchen':
      return '/kitchen';
    case 'admin':
      return '/admin';
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() => parsePathToRoute(window.location.pathname));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    const targetPath = routeToPath(next);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(parsePathToRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await authFetch('/api/auth/me');
      if (res.ok) {
        const data = (await res.json()) as { user: AuthUser };
        setUser(data.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (getMemorySessionToken()) {
        setAuthLoading(false);
        return;
      }
      if (fbUser) {
        await refreshProfile();
      } else {
        setUser(null);
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, [refreshProfile]);

  const setSessionUser = useCallback((nextUser: AuthUser | null, token?: string | null) => {
    if (token !== undefined) {
      setMemorySessionToken(token);
    }
    setUser(nextUser);
    setAuthLoading(false);
  }, []);

  const loginWithGoogle = useCallback(async (): Promise<AuthUser | null> => {
    setMemorySessionToken(null);
    await signInWithGoogle();
    const res = await authFetch('/api/auth/me');
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Failed to sync Google account.');
    }
    const data = (await res.json()) as { user: AuthUser };
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    await logOutFirebase();
    setUser(null);
    setRoute({ page: 'home' });
    window.history.pushState({}, '', '/');
    notify('info', 'Signed out of DineDesk.');
  }, [notify]);

  const addToCart = useCallback(
    (menuItem: MenuItemDTO, quantity = 1, instructions = '') => {
      if (!menuItem.isAvailable) {
        notify('error', `${menuItem.name} is currently unavailable.`);
        return;
      }
      setCart((prev) => {
        const existing = prev.find((c) => c.menuItem.id === menuItem.id);
        if (existing) {
          return prev.map((c) =>
            c.menuItem.id === menuItem.id
              ? {
                  ...c,
                  quantity: Math.min(50, c.quantity + quantity),
                  instructions: instructions || c.instructions,
                }
              : c,
          );
        }
        return [...prev, { menuItem, quantity, instructions }];
      });
      notify('success', `Added ${menuItem.name} to your bag.`);
    },
    [notify],
  );

  const updateCartQuantity = useCallback((menuItemId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.menuItem.id === menuItemId ? { ...c, quantity: c.quantity + delta } : c,
        )
        .filter((c) => c.quantity > 0),
    );
  }, []);

  const removeFromCart = useCallback((menuItemId: number) => {
    setCart((prev) => prev.filter((c) => c.menuItem.id !== menuItemId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartCount = cart.reduce((sum, c) => sum + c.quantity, 0);
  const cartSubtotalCents = cart.reduce(
    (sum, c) => sum + c.menuItem.priceCents * c.quantity,
    0,
  );

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        user,
        authLoading,
        setSessionUser,
        loginWithGoogle,
        logout,
        refreshProfile,
        cart,
        cartOpen,
        setCartOpen,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        cartCount,
        cartSubtotalCents,
        toasts,
        notify,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
