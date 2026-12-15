import { Security } from '../Components/Security';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiSearch } from 'react-icons/fi';
import AuthModal from '../Components/AuthModal';
import { useCart } from '../context/CartContext';

const statusStyles = {
  Delivered: 'bg-emerald-100 text-emerald-800',
  Cancelled: 'bg-red-100 text-red-800',
  Ready: 'bg-blue-100 text-blue-800',
};

const UserDashboard = () => {
  const { orderHistory, currentUser, authReady, logout } = useCart();
  const [query, setQuery] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');

  const filteredOrders = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return orderHistory;
    return orderHistory.filter(
      (order) =>
        order.id.toLowerCase().includes(search) ||
        order.items?.some((item) => item.name.toLowerCase().includes(search)),
    );
  }, [orderHistory, query]);

  const signOut = async () => {
    setSigningOut(true);
    setError('');
    try {
      await logout();
    } catch (issue) {
      setError(issue.message);
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <main className="page-shell">
      <div className="content-shell storefront-page">
        <header className="store-section-heading">
          <div>
            <h1 className="store-page-title">My account</h1>
            {currentUser && <p className="store-muted mt-2 break-all">{currentUser.email}</p>}
          </div>
          {currentUser && (
            <button type="button" className="secondary-button" onClick={signOut} disabled={signingOut}>
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          )}
        </header>
        {error && (
          <p role="alert" className="mb-4 text-sm text-red-700">
            {error}
          </p>
        )}
        {!authReady ? (
          <p role="status" className="store-muted">
            Loading your account…
          </p>
        ) : currentUser ? (
          <>
            {currentUser.role === 'admin' && (
              <Link to="/admin" className="primary-button mb-5">
                Manage store
              </Link>
            )}
            <Security />
            <dl className="store-stat-list">
              <div>
                <dt>Orders</dt>
                <dd>{orderHistory.length}</dd>
              </div>
              <div>
                <dt>In progress</dt>
                <dd>
                  {orderHistory.filter((order) => !['Delivered', 'Cancelled'].includes(order.status)).length}
                </dd>
              </div>
              <div>
                <dt>Delivered</dt>
                <dd>{orderHistory.filter((order) => order.status === 'Delivered').length}</dd>
              </div>
            </dl>
            <section className="store-section" aria-labelledby="order-history-title">
              <div className="store-section-heading">
                <h2 id="order-history-title" className="store-section-title">
                  Order history
                </h2>
                {Boolean(orderHistory.length) && (
                  <label className="catalog-search">
                    <span className="sr-only">Search orders</span>
                    <FiSearch aria-hidden="true" />
                    <input
                      type="search"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Order ID or fragrance"
                      className="field-control"
                    />
                  </label>
                )}
              </div>
              {filteredOrders.length === 0 ? (
                <div className="store-empty">
                  <h2>{orderHistory.length ? 'No matching orders' : 'No orders yet'}</h2>
                  {orderHistory.length ? (
                    <p>Try a different order ID or fragrance name.</p>
                  ) : (
                    <Link to="/menu" className="secondary-button">
                      Shop fragrances
                    </Link>
                  )}
                </div>
              ) : (
                <div className="order-list">
                  {filteredOrders.map((order) => (
                    <article key={order.id}>
                      <div className="store-section-heading mb-0!">
                        <div>
                          <h3 className="order-subtitle mb-0!">{'Order ' + order.id}</h3>
                          <p className="store-muted">
                            {order.method === 'pickup' ? 'Pickup at ' + order.deliveryAddress : 'Delivery'}
                          </p>
                          {order.courier && order.status === 'Out for delivery' && (
                            <p>
                              {order.courier} {order.riderPhone} · Expected {order.eta}
                            </p>
                          )}
                          {order.paymentStatus && <p>{order.paymentStatus}</p>}
                          {order.discount > 0 && <p>Member savings ₵{order.discount.toFixed(2)}</p>}
                          {order.shipping > 0 && <p>Delivery fee ₵{order.shipping.toFixed(2)}</p>}
                          <p className="store-muted">
                            {order.date ? 'Placed ' + order.date : 'Placed recently'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={
                              'rounded-sm px-2.5 py-1 text-xs font-semibold ' +
                              (statusStyles[order.status] || 'bg-amber-100 text-amber-900')
                            }
                          >
                            {order.status}
                          </span>
                          <span className="store-price">{'₵' + Number(order.total || 0).toFixed(2)}</span>
                        </div>
                      </div>
                      <ul className="order-items">
                        {order.items?.map((item) => (
                          <li key={item.id} className="flex flex-wrap justify-between gap-x-3 text-sm">
                            <span>
                              {item.name} <span className="store-muted">× {item.qty}</span>
                            </span>
                            <span className="store-price">
                              {'₵' + Number(item.lineTotal ?? item.price * item.qty).toFixed(2)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : (
          <div className="store-empty">
            <h2>Sign in to see your orders</h2>
            <p>Check order history and delivery updates.</p>
            <button type="button" className="primary-button" onClick={() => setAuthOpen(true)}>
              Sign in
            </button>
          </div>
        )}
      </div>
      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
    </main>
  );
};

export default UserDashboard;
