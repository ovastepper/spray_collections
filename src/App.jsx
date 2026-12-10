import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { CartProvider } from './context/CartContext';
import Navbar from './Components/Navbar';
import CartDrawer from './Components/CartDrawer';
import MainFooter from './Components/MainFooter';
import Home from './Pages/Home';

const About = lazy(() => import('./Pages/About'));
const Menu = lazy(() => import('./Pages/Menu'));
const Contact = lazy(() => import('./Pages/Contact'));
const CategoryPage = lazy(() => import('./Pages/CategoryPage'));
const AdminDashboard = lazy(() => import('./Pages/AdminDashboard'));
const Checkout = lazy(() => import('./Pages/Checkout'));
const UserDashboard = lazy(() => import('./Pages/UserDashboard'));

function ScrollToPage() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

function App() {
  const [isCartOpen, setIsCartOpen] = useState(false);

  return (
    <CartProvider>
      <Router>
        <div className="store-layout">
          <ScrollToPage />
          <a href="#main-content" className="store-skip primary-button">Skip to content</a>
          <Navbar onOpenCart={() => setIsCartOpen(true)} />
          <CartDrawer isOpen={isCartOpen} onClose={() => setIsCartOpen(false)} />

          <div id="main-content" tabIndex={-1} className="grow">
            <Suspense fallback={<main className="content-shell storefront-page"><p role="status" className="store-muted">Loading…</p></main>}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/about" element={<About />} />
                <Route path="/menu" element={<Menu />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/categories/:category" element={<CategoryPage />} />
                <Route path="/checkout" element={<Checkout />} />
                <Route path="/dashboard" element={<UserDashboard />} />
                <Route path="/admin" element={<AdminDashboard />} />
              </Routes>
            </Suspense>
          </div>
          <MainFooter />
        </div>
      </Router>
    </CartProvider>
  );
}

export default App;
