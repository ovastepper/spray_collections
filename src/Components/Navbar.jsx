import { useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { FiChevronDown, FiMenu, FiShoppingBag, FiUser, FiX } from 'react-icons/fi';
import { categoryFolders } from '../data/productData';
import { useCart } from '../context/CartContext';
import AuthModal from './AuthModal';

const primaryLinks = [
  { to: '/menu', label: 'Shop' },
  { to: '/about', label: 'Our story' },
  { to: '/track', label: 'Track order' },
  { to: '/contact', label: 'Contact' },
];

const Navbar = ({ onOpenCart }) => {
  const collections = useRef(null);
  const mobileToggle = useRef(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const { totalItems, currentUser } = useCart();

  const closeMenus = () => {
    setMobileOpen(false);
    if (collections.current) collections.current.open = false;
  };

  return (
    <header className="store-header">
      <div className="content-shell store-nav">
        <Link to="/" className="store-wordmark" aria-label="Cianelle Luxe home" onClick={closeMenus}>Cianelle <span>Luxe</span></Link>
        <nav className="store-nav-links" aria-label="Main navigation">
          <NavLink to="/menu">Shop</NavLink>
          <details
            ref={collections}
            className="store-collections"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.currentTarget.open = false;
              event.currentTarget.querySelector('summary')?.focus();
            }}
          >
            <summary>Collections <FiChevronDown aria-hidden="true" /></summary>
            <ul>
              {categoryFolders.map(({ slug, name }) => (
                <li key={slug}><NavLink to={'/categories/' + slug} onClick={closeMenus}>{name}</NavLink></li>
              ))}
            </ul>
          </details>
          {primaryLinks.slice(1).map(({ to, label }) => <NavLink key={to} to={to}>{label}</NavLink>)}
        </nav>
        <div className="store-nav-actions">
          {currentUser ? (
            <Link to="/dashboard" className="store-icon-button" onClick={closeMenus} aria-label="My account"><FiUser aria-hidden="true" /></Link>
          ) : (
            <button type="button" onClick={() => { closeMenus(); setAuthOpen(true); }} className="store-icon-button" aria-label="Sign in"><FiUser aria-hidden="true" /></button>
          )}
          <button type="button" onClick={() => { closeMenus(); onOpenCart(); }} className="store-icon-button nav-bag" aria-label={'Shopping bag with ' + totalItems + ' items'}>
            <FiShoppingBag aria-hidden="true" />
            <span aria-hidden="true">{totalItems}</span>
          </button>
          <span className="sr-only" role="status">{totalItems} {totalItems === 1 ? 'item' : 'items'} in your shopping bag</span>
          <button
            ref={mobileToggle}
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            className="store-icon-button mobile-trigger"
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
          >
            {mobileOpen ? <FiX aria-hidden="true" /> : <FiMenu aria-hidden="true" />}
          </button>
        </div>
      </div>

      <nav
        id="mobile-navigation"
        aria-label="Mobile navigation"
        className="mobile-navigation"
        hidden={!mobileOpen}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          closeMenus();
          mobileToggle.current?.focus();
        }}
      >
        <div className="content-shell">
          {primaryLinks.map(({ to, label }) => <NavLink key={to} to={to} onClick={closeMenus}>{label}</NavLink>)}
          <p className="store-kicker">Collections</p>
          <ul>
            {categoryFolders.map(({ slug, name }) => (
              <li key={slug}><NavLink to={'/categories/' + slug} onClick={closeMenus}>{name}</NavLink></li>
            ))}
          </ul>
        </div>
      </nav>
      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
    </header>
  );
};

export default Navbar;
