import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';

export default function StoreGuide() {
  const { companyInfo } = useCart();
  return (
    <main className="content-shell storefront-page">
      <article className="max-w-2xl mx-auto grid gap-6 leading-relaxed">
        <h1 className="store-section-title">Shopping at Cianelle Luxe</h1>
        <section>
          <h2 className="order-subtitle">Orders and payment</h2>
          <p>
            Check the fragrance, bottle size, quantity and total before placing an order. Stock is reserved
            when the order is placed. A pending order still needs store confirmation. Pay on delivery or
            collection unless you have already paid online.
          </p>
        </section>
        <section>
          <h2 className="order-subtitle">Delivery and pickup</h2>
          <p>
            Checkout shows the delivery fee before you order. Include a phone number and a nearby landmark for
            delivery. For free pickup at {companyInfo.address}, wait until your order is ready before
            travelling.
          </p>
          <p>
            Keep your guest tracking link private. Anyone with the link can see order progress. Members can
            check orders in My account.
          </p>
          <Link to="/track" className="store-text-link">
            Track an order
          </Link>
        </section>
        <section>
          <h2 className="order-subtitle">Changes and returns</h2>
          <p>
            Contact the store with your order number for changes, cancellations, damaged items or refund
            enquiries. Never send a password, bank PIN or card details.
          </p>
          <Link to="/contact" className="store-text-link">
            Contact the store
          </Link>
        </section>
        <section>
          <h2 className="order-subtitle">Privacy and storage</h2>
          <p>
            We use account and order information to sign you in, manage inventory, fulfil orders and arrange
            delivery. Store administrators can see customer and order details. Delivery requires sharing
            relevant contact and address details with the rider. Reviews are public.
          </p>
          <p>
            Vercel hosts the site and MongoDB Atlas stores account and order data. If you choose online
            payment, Paystack handles the transaction. Session cookies keep you signed in. Your browser saves
            your bag, favourites and recent views on this device.
          </p>
          <p>Contact the store to ask about your data or request corrections or deletion.</p>
        </section>
      </article>
    </main>
  );
}
