import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { useCart } from '../context/CartContext';
import { verifyPayment } from '../Services/backendApi';

function Receipt({ reference }) {
  const { clearCart } = useCart();
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    verifyPayment(reference)
      .then((result) => {
        if (active) {
          setReceipt(result);
          if (result.live && result.paymentStatus === 'Paid' && sessionStorage.getItem('pendingPayment')===reference) {
            sessionStorage.removeItem('pendingPayment');
            clearCart();
          }
        }
      })
      .catch((issue) => {
        if (active) setError(issue.message);
      });
    return () => {
      active = false;
    };
  }, [reference, clearCart]);

  if (error)
    return (
      <>
        <p role="alert">{error}</p>
        <button className="secondary-button mt-4" onClick={() => window.location.reload()}>
          Check again
        </button>
      </>
    );
  if (!receipt) return <p role="status">Checking your payment with Paystack…</p>;
  if (receipt.live)
    return (
      <div role="status">
        <p>
          {receipt.orderNumber} · {receipt.paymentStatus} · GHS {(receipt.amount / 100).toFixed(2)}
        </p>
        <p className="break-all">{receipt.reference}</p>
        <Link
          className="store-text-link"
          to={
            sessionStorage.getItem('pendingTracking')
              ? '/track#' + sessionStorage.getItem('pendingTracking')
              : '/dashboard'
          }
        >
          View order
        </Link>
        <button className="secondary-button ml-3" onClick={() => window.print()}>
          Print receipt
        </button>
      </div>
    );
  return (
    <div role="status">
      <p>Test payment of GHS {(receipt.amount / 100).toFixed(2)} verified.</p>
      <p className="store-muted break-all">Reference {receipt.reference}</p>
      <p className="store-muted">This simulation left your bag intact. No order was placed.</p>
    </div>
  );
}

export default function PaymentReturn() {
  const [params] = useSearchParams();
  const reference = params.get('reference') || params.get('trxref');
  const { currentUser, authReady } = useCart();

  return (
    <main className="content-shell storefront-page">
      <h1 className="store-section-title mb-6">Paystack payment</h1>
      {!authReady && <p role="status">Loading your account…</p>}
      {authReady && <Receipt key={(currentUser?.id || 'guest') + reference} reference={reference} />}
      <p className="mt-6">
        <Link className="store-text-link" to="/checkout">
          Return to checkout
        </Link>
      </p>
    </main>
  );
}
