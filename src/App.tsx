import { CartDrawer } from './components/CartDrawer.tsx';
import { Footer } from './components/Footer.tsx';
import { Navbar } from './components/Navbar.tsx';
import { ToastContainer } from './components/ToastContainer.tsx';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { AdminDashboard } from './pages/AdminDashboard.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { DishDetailPage } from './pages/DishDetailPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { KitchenDashboard } from './pages/KitchenDashboard.tsx';
import { MenuPage } from './pages/MenuPage.tsx';
import { OrdersPage } from './pages/OrdersPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { ReservationPage } from './pages/ReservationPage.tsx';

function AppShell() {
  const { route, user } = useApp();
  const isKitchenOnly = user?.role === 'KITCHEN';

  const renderPage = () => {
    if (isKitchenOnly) {
      if (route.page === 'admin') {
        return <AdminDashboard />;
      }
      return <KitchenDashboard />;
    }

    switch (route.page) {
      case 'home':
        return <HomePage />;
      case 'menu':
        return <MenuPage />;
      case 'dish':
        return <DishDetailPage dishId={route.dishId} />;
      case 'reserve':
        return <ReservationPage />;
      case 'orders':
        return <OrdersPage />;
      case 'profile':
        return <ProfilePage />;
      case 'auth':
        return <AuthPage />;
      case 'kitchen':
        return <KitchenDashboard />;
      case 'admin':
        return <AdminDashboard />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F3] text-[#1C1F1D]">
      <Navbar />
      <main className="flex-1">{renderPage()}</main>
      <Footer />
      {!isKitchenOnly && <CartDrawer />}
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
