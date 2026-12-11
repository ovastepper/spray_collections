import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { useCart } from '../context/CartContext';
import AuthModal from '../Components/AuthModal';

const Checkout = () => {
  const { cartItems, totalPrice, totalItems, submitOrder, currentUser } = useCart();
  const navigate = useNavigate();
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleConfirm = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    const fields = new FormData(event.currentTarget);
    setIsSubmitting(true);
    setOrderError('');
    const result = await submitOrder({
      items: cartItems,
      delivery: { address: fields.get('address'), phone: fields.get('phone') },
    });
    setIsSubmitting(false);
    if (result.success) navigate('/dashboard');
    else setOrderError(result.message);
  };

  return (
    <main className="page-shell">
      <div className="content-shell storefront-page">
        <Link to="/menu" className="store-text-link back-link"><FiArrowLeft aria-hidden="true" /> Continue shopping</Link>
        <header className="store-page-heading">
          <h1 className="store-page-title">Checkout</h1>
        </header>
        {!cartItems.length ? (
          <div className="store-empty">
            <h2>Your bag is empty</h2>
            <Link to="/menu" className="primary-button">Shop fragrances</Link>
          </div>
        ) : (
          <div className="order-layout">
            <div>
              <section className="order-layer" aria-labelledby="checkout-items">
                <h2 id="checkout-items" className="order-subtitle">Your items</h2>
                <ul>
                  {cartItems.map((item) => (
                    <li key={item.id} className="checkout-item">
                      <img src={item.image} alt="" width="67" height="82" />
                      <div>
                        <h3>{item.name}</h3>
                        <p className="store-muted">{item.category}</p>
                        <p className="store-muted">Quantity {item.qty}</p>
                      </div>
                      <p className="store-price">{'₵' + (item.price * item.qty).toFixed(2)}</p>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="order-layer" aria-labelledby="delivery-title">
                <h2 id="delivery-title" className="order-subtitle">Delivery details</h2>
                {currentUser ? (
                  <form id="checkout-delivery" key={currentUser.id} onSubmit={handleConfirm} className="order-delivery-form">
                    <div>
                      <label htmlFor="delivery-address">Delivery address</label>
                      <textarea
                        id="delivery-address"
                        name="address"
                        autoComplete="shipping street-address"
                        aria-describedby="delivery-address-hint"
                        defaultValue={currentUser.address}
                        required
                        rows={2}
                        maxLength={300}
                        className="field-control"
                      />
                      <small id="delivery-address-hint" className="store-muted">Include your town or city and a nearby landmark.</small>
                    </div>
                    <label>
                      Delivery phone number
                      <input name="phone" type="tel" autoComplete="shipping tel" defaultValue={currentUser.phone} required maxLength={50} className="field-control" />
                    </label>
                  </form>
                ) : <p className="store-muted">Sign in to add delivery details.</p>}
              </section>
            </div>

            <aside className="order-summary">
              <h2 className="order-subtitle">Order summary</h2>
              <dl>
                <div><dt>{totalItems} {totalItems === 1 ? 'item' : 'items'}</dt><dd>{'₵' + totalPrice.toFixed(2)}</dd></div>
                <div><dt>Delivery</dt><dd>Free</dd></div>
                <div className="order-total"><dt>Total</dt><dd className="store-price">{'₵' + totalPrice.toFixed(2)}</dd></div>
              </dl>
              {currentUser ? (
                <button type="submit" form="checkout-delivery" className="primary-button" disabled={isSubmitting}>
                  {isSubmitting ? 'Placing order…' : 'Place order'}
                </button>
              ) : (
                <button type="button" onClick={() => setIsAuthOpen(true)} className="primary-button">Sign in to place order</button>
              )}
              {orderError && <p role="alert" className="mt-4 text-sm text-red-700">{orderError}</p>}
            </aside>
          </div>
        )}
      </div>
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
    </main>
  );
};

export default Checkout;
