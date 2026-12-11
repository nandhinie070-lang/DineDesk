import { useApp } from '../context/AppContext.tsx';

export function Footer() {
  const { user, navigate } = useApp();
  const isKitchenOnly = user?.role === 'KITCHEN';

  return (
    <footer className="border-t border-[#E4E0D4] bg-[#F2EFE7] text-[#3A403C] mt-16">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
        <div>
          <p className="font-serif text-xl font-semibold text-[#163C2B] mb-2">DineDesk</p>
          <p className="text-sm leading-relaxed text-[#5A635D]">
            Seasonal wood-fired dining, real-time kitchen pacing, and seamless table hospitality.
          </p>
        </div>

        {!isKitchenOnly && (
          <div>
            <p className="text-sm font-semibold text-[#1C1F1D] mb-3">Dining & Ordering</p>
            <ul className="space-y-2 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'menu' })}
                  className="hover:text-[#163C2B] transition-colors cursor-pointer"
                >
                  Explore Menu
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'reserve' })}
                  className="hover:text-[#163C2B] transition-colors cursor-pointer"
                >
                  Reserve a Table
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'orders' })}
                  className="hover:text-[#163C2B] transition-colors cursor-pointer"
                >
                  Track Your Order
                </button>
              </li>
            </ul>
          </div>
        )}

        <div>
          <p className="text-sm font-semibold text-[#1C1F1D] mb-3">Hours & Location</p>
          <p className="text-sm text-[#5A635D] leading-relaxed">
            418 Orchard Street, Suite B<br />
            Daily: 11:30 AM – 10:30 PM<br />
            (555) 234-8910
          </p>
        </div>

        <div>
          <p className="text-sm font-semibold text-[#1C1F1D] mb-3">Staff & Operations</p>
          <ul className="space-y-2 text-sm">
            {isKitchenOnly ? (
              <li>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'kitchen' })}
                  className="hover:text-[#163C2B] transition-colors cursor-pointer"
                >
                  Kitchen Ticket Queue
                </button>
              </li>
            ) : (
              <>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'auth' })}
                    className="hover:text-[#163C2B] transition-colors cursor-pointer"
                  >
                    Staff & Admin Portal
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'profile' })}
                    className="hover:text-[#163C2B] transition-colors cursor-pointer"
                  >
                    Guest Account
                  </button>
                </li>
              </>
            )}
          </ul>
        </div>
      </div>

      <div className="border-t border-[#E4E0D4]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#5A635D]">
          <span>&copy; {new Date().getFullYear()} DineDesk Hospitality Platform.</span>
          <span>Freshly prepared to order · PostgreSQL backed operations</span>
        </div>
      </div>
    </footer>
  );
}
