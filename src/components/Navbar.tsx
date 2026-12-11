import { useState } from 'react';
import { LogOut, Menu, ShoppingBag, X } from 'lucide-react';
import { useApp, type AppRoute } from '../context/AppContext.tsx';

export function Navbar() {
  const { route, navigate, user, logout, cartCount, setCartOpen } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (next: AppRoute) => {
    setMobileMenuOpen(false);
    navigate(next);
  };

  const isKitchenOnly = user?.role === 'KITCHEN';

  const navLinks: Array<{ label: string; target: AppRoute; active: boolean }> = isKitchenOnly
    ? [{ label: 'Kitchen Dashboard', target: { page: 'kitchen' }, active: true }]
    : [
        { label: 'Menu', target: { page: 'menu' }, active: route.page === 'menu' || route.page === 'dish' },
        { label: 'Reserve', target: { page: 'reserve' }, active: route.page === 'reserve' },
        { label: 'Orders', target: { page: 'orders' }, active: route.page === 'orders' },
      ];

  if (!isKitchenOnly && user?.role === 'ADMIN') {
    navLinks.push({
      label: 'Kitchen',
      target: { page: 'kitchen' },
      active: route.page === 'kitchen',
    });
    navLinks.push({
      label: 'Admin',
      target: { page: 'admin' },
      active: route.page === 'admin',
    });
  }

  if (!isKitchenOnly && user) {
    navLinks.push({
      label: 'Account',
      target: { page: 'profile' },
      active: route.page === 'profile',
    });
  }

  return (
    <header className="sticky top-0 z-40 bg-[#FAF8F3]/95 backdrop-blur-sm border-b border-[#E4E0D4]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleNav(isKitchenOnly ? { page: 'kitchen' } : { page: 'home' })}
          className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#163C2B] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#163C2B] rounded"
        >
          DineDesk
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#3A403C]"
        >
          {navLinks.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNav(item.target)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#163C2B] rounded-sm ${
                item.active
                  ? 'border-[#163C2B] text-[#163C2B] font-semibold'
                  : 'border-transparent hover:text-[#163C2B] hover:border-[#C87D24]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Primary action + mobile menu toggle */}
        <div className="flex items-center gap-3 shrink-0">
          {!user ? (
            <button
              type="button"
              onClick={() => handleNav({ page: 'auth' })}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-[#163C2B] hover:text-[#102C1F] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          ) : null}

          {isKitchenOnly ? (
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[#E4E0D4] bg-white text-[#1C1F1D] text-sm font-medium hover:bg-red-50 hover:text-red-800 hover:border-red-200 transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="Open shopping bag"
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#163C2B] text-white text-sm font-medium hover:bg-[#102C1F] transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#163C2B]"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="tabular-nums">Bag ({cartCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-[#E4E0D4] bg-white text-[#1C1F1D] hover:bg-[#F2EFE7] transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#E4E0D4] bg-white px-4 py-4 space-y-1">
          {navLinks.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNav(item.target)}
              className={`w-full text-left px-3 py-3 rounded-lg text-base font-medium transition-colors flex items-center justify-between min-h-[44px] cursor-pointer ${
                item.active
                  ? 'bg-[#F3F7F4] text-[#163C2B] font-semibold'
                  : 'text-[#1C1F1D] hover:bg-[#FAF8F3]'
              }`}
            >
              <span>{item.label}</span>
            </button>
          ))}
          {!user && (
            <button
              type="button"
              onClick={() => handleNav({ page: 'auth' })}
              className="w-full text-left px-3 py-3 rounded-lg text-base font-medium text-[#163C2B] hover:bg-[#F3F7F4] min-h-[44px] cursor-pointer"
            >
              Sign In / Create Account
            </button>
          )}
          {isKitchenOnly && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                logout();
              }}
              className="w-full text-left px-3 py-3 rounded-lg text-base font-medium text-red-700 hover:bg-red-50 min-h-[44px] cursor-pointer"
            >
              Sign Out
            </button>
          )}
        </div>
      )}
    </header>
  );
}
