import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { trackOrder } from '../Services/backendApi';

function TrackingDetails({ code }) {
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const result = await trackOrder(code);
        if (active) {
          setOrder(result.order);
          setError('');
        }
      } catch (issue) {
        if (active) setError(issue.message);
      }
    }
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [code]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setError('Copy the link from your browser address bar.');
    }
  }

  const pickup = order?.method === 'pickup';
  return (
    <>
      <section className="order-layer">
        <h2 className="order-subtitle">Private tracking code</h2>
        <p className="break-all select-all">{code}</p>
        <p className="store-muted">Save this link or code to check progress without signing in.</p>
        <button type="button" className="secondary-button mt-4" onClick={copyLink}>
          {copied ? 'Link copied' : 'Copy tracking link'}
        </button>
        {error && <p role="alert">{error}</p>}
      </section>
      {!order && !error && <p role="status">Checking order…</p>}
      {order && (
        <section className="order-layer">
          <h2 className="order-subtitle">
            {order.orderNumber} · ₵{order.total.toFixed(2)}
          </h2>
          <p role="status">
            {pickup ? 'Pickup' : 'Delivery'} ·{' '}
            {pickup && order.status === 'Delivered' ? 'Collected' : order.status}
          </p>
          {pickup && <p>{order.pickupAddress}</p>}
          {order.paymentStatus && <p>{order.paymentStatus}</p>}
          {order.status === 'Out for delivery' && (
            <p>
              Courier · {order.courier} {order.riderPhone}
              <br />
              Expected arrival · {order.eta}
            </p>
          )}
          <ol className="mt-5 space-y-3">
            {order.history.map((step) => (
              <li key={step.status} className="flex flex-wrap justify-between gap-2">
                <strong>{pickup && step.status === 'Delivered' ? 'Collected' : step.status}</strong>
                <time className="store-muted" dateTime={step.at}>
                  {new Date(step.at).toLocaleString('en-GB')}
                </time>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

export default function TrackOrder() {
  const { hash, state } = useLocation();
  const navigate = useNavigate();
  const code = hash.slice(1);
  return (
    <main className="content-shell storefront-page">
      <div className="max-w-xl mx-auto">
        <h1 className="store-section-title mb-6">{state?.placed ? 'Order received' : 'Track your order'}</h1>
        {code && <TrackingDetails code={code} key={code} />}
        <form
          className="order-delivery-form"
          onSubmit={(event) => {
            event.preventDefault();
            const entry = new FormData(event.currentTarget).get('code').trim();
            navigate('/track#' + entry.toLowerCase());
          }}
        >
          <label>
            {code ? 'Track another order' : 'Private tracking code'}
            <input
              className="field-control"
              name="code"
              autoComplete="off"
              pattern="[a-fA-F0-9]{32}"
              title="Enter the 32-character code from checkout."
              required
            />
          </label>
          <button className="primary-button">Check status</button>
        </form>
        <Link className="store-text-link mt-4" to="/dashboard">
          Member order history
        </Link>
      </div>
    </main>
  );
}
