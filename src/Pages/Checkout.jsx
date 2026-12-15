import { request } from '../Services/client';
import { checkoutTotals } from '../../pricing';
import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { useCart } from '../context/CartContext';
import AuthModal from '../Components/AuthModal';
import { startPayment } from '../Services/backendApi';

const Checkout = () => {
  const {
    cartItems,
    totalPrice,
    totalItems,
    submitOrder,
    currentUser,
    paystackTest,
    paystackLive,
    companyInfo,
    authReady,
  } = useCart();
  const navigate = useNavigate();
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [orderError, setOrderError] = useState('');
  const alertRef = useRef(null);
  useEffect(() => {
    if (orderError) alertRef.current?.scrollIntoView({ block: 'center' });
  }, [orderError]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [startingPayment, setStartingPayment] = useState(false);

  const [method, setMethod] = useState('delivery');
  const [trackingCode] = useState(() => crypto.randomUUID().replaceAll('-', ''));
  const [promo, setPromo] = useState('');
  const [percent, setPercent] = useState(0);
  const [zone, setZone] = useState('');
  const pickup = method === 'pickup';
  const { total, discount, shipping } = checkoutTotals(
    Math.round(totalPrice * 100),
    companyInfo,
    !!currentUser,
    method,
    zone,
    percent,
  );

  const handlePayment = async (event) => {
    if (paystackLive && !event.currentTarget.form.reportValidity()) return;
    const delivery = {
      ...Object.fromEntries(new FormData(event.currentTarget.form)),
      method,
      zone,
      promo,
      requestId: trackingCode,
    };
    const email = event.currentTarget.form.elements.namedItem('email');
    if (email && !email.reportValidity()) return;
    setStartingPayment(true);
    setOrderError('');
    try {
      const { authorizationUrl, reference } = await startPayment(
        cartItems,
        email?.value,
        method,
        total,
        delivery,
        currentUser ? undefined : trackingCode,
      );
      if (paystackLive) sessionStorage.setItem('pendingPayment', reference);
      if (paystackLive && !currentUser) sessionStorage.setItem('pendingTracking', trackingCode);
      else sessionStorage.removeItem('pendingTracking');
      window.location.assign(authorizationUrl);
    } catch (error) {
      setOrderError(error.message);
      setStartingPayment(false);
    }
  };

  const handleConfirm = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    const fields = new FormData(event.currentTarget);
    setIsSubmitting(true);
    setOrderError('');
    const result = await submitOrder({
      items: cartItems,
      trackingCode: currentUser ? undefined : trackingCode,
      expectedTotal: total,
      delivery: {
        method,
        zone,
        promo,
        requestId: trackingCode,
        address: fields.get('address'),
        phone: fields.get('phone'),
        name: fields.get('name'),
        email: fields.get('email'),
      },
    });
    setIsSubmitting(false);
    if (result.success)
      navigate(currentUser ? '/dashboard' : '/track#' + trackingCode, {
        replace: true,
        state: { placed: result.orderId },
      });
    else setOrderError(result.message);
  };

  return (
    <main className="page-shell">
      <div className="content-shell storefront-page">
        <Link to="/menu" className="store-text-link back-link">
          <FiArrowLeft aria-hidden="true" /> Continue shopping
        </Link>
        <header className="store-page-heading">
          <h1 className="store-page-title">Checkout</h1>
        </header>
        {!authReady ? (
          <p role="status">Loading checkout…</p>
        ) : !cartItems.length ? (
          <div className="store-empty">
            <h2>Your bag is empty</h2>
            <Link to="/menu" className="primary-button">
              Shop fragrances
            </Link>
          </div>
        ) : (
          <div className="order-layout">
            <div>
              <details
                className="order-layer bag-review"
                open={window.matchMedia('(min-width: 660px)').matches}
              >
                <summary>
                  Review bag · {totalItems} {totalItems === 1 ? 'item' : 'items'} · GHS{' '}
                  {totalPrice.toFixed(2)}
                </summary>
                <ul>
                  {cartItems.map((item) => (
                    <li key={item.id} className="checkout-item">
                      <img src={item.image} alt="" width="67" height="82" />
                      <div>
                        <h3>
                          {item.name} {item.size}
                        </h3>
                        <p className="store-muted">{item.category}</p>
                        <p className="store-muted">Quantity {item.qty}</p>
                      </div>
                      <p className="store-price">{'₵' + (item.price * item.qty).toFixed(2)}</p>
                    </li>
                  ))}
                </ul>
              </details>
              <section className="order-layer" aria-labelledby="delivery-title">
                <h2 id="delivery-title" className="order-subtitle">
                  {currentUser ? 'Delivery details' : 'Guest checkout'}
                </h2>
                {!currentUser && (
                  <p className="store-muted">
                    No account needed.{' '}
                    <button type="button" className="store-text-link" onClick={() => setIsAuthOpen(true)}>
                      Sign in
                    </button>
                    {companyInfo.memberDiscount
                      ? ' for ' + companyInfo.memberDiscount + '% off and order history.'
                      : ' for order history and early access.'}
                  </p>
                )}
                <form id="checkout-delivery" onSubmit={handleConfirm} className="order-delivery-form">
                  {!currentUser && (
                    <>
                      <label>
                        Full name
                        <input
                          name="name"
                          autoComplete="name"
                          required
                          maxLength={150}
                          className="field-control"
                        />
                      </label>
                      <label>
                        Email address
                        <input
                          type="email"
                          name="email"
                          autoComplete="email"
                          required
                          maxLength={254}
                          className="field-control"
                        />
                      </label>
                    </>
                  )}
                  <label>
                    Phone number
                    <input
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      defaultValue={currentUser?.phone}
                      required
                      maxLength={50}
                      className="field-control"
                    />
                  </label>
                  <fieldset>
                    <legend className="font-semibold mb-2">How would you like to receive your order?</legend>
                    <div className="delivery-options">
                      <label>
                        <input
                          type="radio"
                          name="method"
                          checked={!pickup}
                          onChange={() => setMethod('delivery')}
                        />{' '}
                        Delivery
                      </label>
                      <label>
                        <input
                          type="radio"
                          name="method"
                          checked={pickup}
                          onChange={() => setMethod('pickup')}
                        />{' '}
                        Free pickup
                      </label>
                    </div>
                  </fieldset>
                  {!pickup && !!companyInfo.zones?.length && (
                    <label>
                      Delivery zone
                      <select
                        className="field-control"
                        value={zone}
                        onChange={(e) => setZone(e.target.value)}
                        required
                      >
                        <option value="">Choose a zone</option>
                        {companyInfo.zones.map((z) => (
                          <option key={z.name}>{z.name}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {pickup ? (
                    <p className="store-muted">
                      Collect at {companyInfo.address || 'Kwadaso-Kumasi'}. Wait for the order to be marked
                      ready before travelling.
                    </p>
                  ) : (
                    <div>
                      <label htmlFor="delivery-address">Delivery address</label>
                      <textarea
                        id="delivery-address"
                        name="address"
                        autoComplete="shipping street-address"
                        aria-describedby="delivery-address-hint"
                        defaultValue={currentUser?.address}
                        required
                        rows={2}
                        maxLength={300}
                        className="field-control"
                      />
                      <small id="delivery-address-hint" className="store-muted">
                        Include the town, street and a nearby landmark or GhanaPost GPS code.
                      </small>
                    </div>
                  )}
                </form>
                <details className="mt-5">
                  <summary className="cursor-pointer">Have a promo code?</summary>
                  <form
                    className="order-delivery-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        const result = await request('/promo', { code: promo });
                        setPercent(result.percent);
                        setOrderError('');
                      } catch (err) {
                        setOrderError(err.message);
                      }
                    }}
                  >
                    <label>
                      Promo code
                      <input
                        className="field-control"
                        value={promo}
                        onChange={(e) => {
                          setPromo(e.target.value.toUpperCase());
                          setPercent(0);
                        }}
                        required
                      />
                    </label>
                    <button className="secondary-button">Apply code</button>
                    {percent > 0 && <p role="status">Best available discount applied.</p>}
                  </form>
                </details>
              </section>
            </div>

            <aside className="order-summary checkout-summary">
              <h2 className="order-subtitle">Order summary</h2>
              <dl>
                <div>
                  <dt>
                    {totalItems} {totalItems === 1 ? 'item' : 'items'}
                  </dt>
                  <dd>{'₵' + totalPrice.toFixed(2)}</dd>
                </div>
                {discount > 0 && (
                  <div>
                    <dt>Discount</dt>
                    <dd>−₵{discount.toFixed(2)}</dd>
                  </div>
                )}
                <div>
                  <dt>{pickup ? 'Pickup' : 'Delivery'}</dt>
                  <dd>{shipping ? '₵' + shipping.toFixed(2) : 'Free'}</dd>
                </div>
                <div className="order-total">
                  <dt>Total</dt>
                  <dd className="store-price">{'₵' + total.toFixed(2)}</dd>
                </div>
              </dl>
              <p className="store-muted mb-4">
                Pay on {pickup ? 'pickup' : 'delivery'}.{' '}
                {currentUser
                  ? 'Follow progress in your account.'
                  : 'Save your private tracking link after checkout.'}
              </p>
              <button
                type="submit"
                form="checkout-delivery"
                className="primary-button submit-order"
                disabled={isSubmitting || startingPayment}
              >
                {isSubmitting ? 'Placing order…' : 'Place order'}
                {!isSubmitting && <span> · GHS {total.toFixed(2)}</span>}
              </button>
              {(paystackTest || paystackLive) && (
                <div className="mt-5">
                  <button
                    type="button"
                    form="checkout-delivery"
                    onClick={handlePayment}
                    disabled={isSubmitting || startingPayment}
                    className="secondary-button w-full"
                  >
                    {startingPayment
                      ? 'Opening Paystack…'
                      : paystackLive
                        ? 'Pay now with Paystack'
                        : 'Test payment with Paystack'}
                  </button>
                  <p className="store-muted mt-2">
                    {paystackLive
                      ? 'Complete payment within 30 minutes.'
                      : 'Test mode only. No money will be charged or order placed.'}
                  </p>
                </div>
              )}
              {orderError && (
                <p ref={alertRef} role="alert" className="mt-4 text-sm text-red-700">
                  {orderError}
                </p>
              )}
            </aside>
          </div>
        )}
      </div>
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
    </main>
  );
};

export default Checkout;
