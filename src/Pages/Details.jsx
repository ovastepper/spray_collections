import { useCallback, useEffect, useState, useRef } from 'react';
import { Link, useParams, useLocation, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { request } from '../Services/client';
import ProductCard from '../Components/ProductCard';

const stored = (key) => JSON.parse(localStorage.getItem(key) || '[]');

function Fragrance({ product }) {
  const { products, addToCart, currentUser, mailReady, cartItems, favourites, toggleFavourite, companyInfo } =
    useCart();
  const { name, id, price, description, notes, size, images } = product;
  const [photo, setPhoto] = useState(product.image);
  const saved = favourites.includes(id);
  const zoom = useRef(null),
    start = useRef(null);
  const locationState = useLocation().state,
    navigate = useNavigate();
  const versions = products.filter(
    (p) => p.size && p.name.toLowerCase() === name.toLowerCase() && p.slug === product.slug,
  );
  const facts = [
    ['Scent family', product.family],
    ['Top notes', product.topNotes],
    ['Heart notes', product.heartNotes],
    ['Base notes', product.baseNotes],
    ['Intensity', product.strength],
    ['Longevity', product.longevity],
    ['Occasion', product.occasion],
  ].filter(([, v]) => v);
  const gallery = images?.length ? images.map((i) => '/api/photos/' + i) : [photo];
  function swipe(e) {
    if (start.current === null) return;
    const dx = e.changedTouches[0].clientX - start.current;
    start.current = null;
    if (Math.abs(dx) > 50)
      setPhoto(gallery[(gallery.indexOf(photo) + (dx > 0 ? -1 : 1) + gallery.length) % gallery.length]);
  }
  const [reviews, setReviews] = useState([]);
  const [message, setMessage] = useState('');
  const others = products.filter((p) => p.id !== id && p.slug === product.slug).slice(0, 4);
  const qty = cartItems.find((item) => item.id === id)?.qty || 0;
  const max = product.trackInventory === false ? 20 : Math.min(20, product.stock);
  const load = useCallback(
    () =>
      request('/reviews/' + encodeURIComponent(id))
        .then((r) => setReviews(r.reviews))
        .catch((err) => setMessage(err.message)),
    [id],
  );
  useEffect(() => {
    localStorage.setItem(
      'recent',
      JSON.stringify([id, ...stored('recent').filter((i) => i !== id)].slice(0, 12)),
    );
    const title = document.title;
    document.title = name + ' · Cianelle Luxe';
    const meta = document.querySelector('meta[name="description"]');
    const previous = meta.content;
    meta.content = (description || name).slice(0, 155);
    load();
    return () => {
      document.title = title;
      meta.content = previous;
    };
  }, [id, name, description, load]);
  function toggle() {
    toggleFavourite(id);
  }
  return (
    <main className="content-shell storefront-page">
      {locationState?.fromShop ? (
        <button className="store-text-link" onClick={() => navigate(-1)}>
          Back to fragrances
        </button>
      ) : (
        <Link className="store-text-link" to="/menu">
          Back to fragrances
        </Link>
      )}
      <section className="grid md:grid-cols-2 gap-8 my-8 items-start">
        <div className="min-w-0">
          {photo && (
            <>
              <button
                className="zoom-trigger"
                onClick={() => zoom.current.showModal()}
                onTouchStart={(e) => (start.current = e.touches[0].clientX)}
                onTouchEnd={swipe}
              >
                <img src={photo} alt={name} />
                <span>Enlarge</span>
              </button>
              <dialog className="photo-zoom" ref={zoom} aria-label="Enlarged product photo">
                <button className="secondary-button" onClick={() => zoom.current.close()}>
                  Close photo
                </button>
                <img src={photo} alt={name} />
              </dialog>
            </>
          )}
          {images?.length > 1 && (
            <div className="flex flex-wrap gap-3 mt-4">
              {images.map((key, index) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={photo === '/api/photos/' + key}
                  onClick={() => setPhoto('/api/photos/' + key)}
                >
                  <img
                    className="w-16 h-20 object-contain"
                    src={'/api/photos/' + key}
                    alt={'View photo ' + (index + 1)}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="grid gap-5 min-w-0 break-words">
          <span className="product-category">{product.category}</span>
          <h1 className="store-section-title">
            {name} {size}
          </h1>
          <p className="store-price">GHS {price.toFixed(2)}</p>
          {versions.length > 1 && (
            <div className="choices">
              {versions.map((v) => (
                <Link
                  key={v.id}
                  className="secondary-button"
                  aria-current={id === v.id ? 'page' : undefined}
                  state={locationState}
                  replace
                  to={'/product/' + encodeURIComponent(v.id)}
                >
                  {v.size}
                </Link>
              ))}
            </div>
          )}
          <p>{description}</p>
          {facts.length > 0 && (
            <dl className="scent-facts">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
          <Link className="store-muted" to="/store-guide">
            Free pickup ·{' '}
            {companyInfo.zones?.length
              ? 'Delivery by area'
              : companyInfo.deliveryFee
                ? 'Delivery GHS ' + companyInfo.deliveryFee
                : 'Delivery fee shown at checkout'}
          </Link>
          {notes && (
            <p>
              <strong>Scent notes</strong>
              <br />
              {notes}
            </p>
          )}
          <button
            disabled={!product.available || qty >= max}
            className="primary-button buy-fragrance"
            onClick={() => {
              addToCart(product);
              setMessage('');
            }}
          >
            {!product.available ? 'Sold out' : qty >= max ? 'Limit reached' : 'Add to bag'}
          </button>
          <button className="secondary-button" aria-pressed={saved} onClick={toggle}>
            {saved ? 'Remove from favourites' : 'Save to favourites'}
          </button>
          {!product.available && currentUser && mailReady && (
            <button
              className="store-text-link"
              onClick={() =>
                request('/alerts', { productId: id })
                  .then(() => setMessage('You’ll receive a restock email.'))
                  .catch((e) => setMessage(e.message))
              }
            >
              Email me when available
            </button>
          )}
          <button
            className="store-text-link"
            onClick={async () => {
              try {
                if (navigator.share) await navigator.share({ title: name, url: location.href });
                else {
                  await navigator.clipboard.writeText(location.href);
                  setMessage('Link copied.');
                }
              } catch {
                setMessage('Share the address from your browser.');
              }
            }}
          >
            Share fragrance
          </button>
          <p role="status">{message}</p>
        </div>
      </section>
      <section className="surface-panel p-6 mb-8">
        <h2 className="order-subtitle">Verified reviews</h2>
        {!reviews.length && <p>No reviews yet.</p>}
        {reviews.map((review, i) => (
          <p key={i} className="my-3 break-words">
            {review.rating}/5 · {review.body}
          </p>
        ))}
        {currentUser && (
          <details className="mt-4 max-w-lg">
            <summary className="cursor-pointer">Review a delivered purchase</summary>
            <form
              className="order-delivery-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const fields = new FormData(e.currentTarget);
                try {
                  await request('/reviews', {
                    productId: id,
                    body: fields.get('body'),
                    rating: Number(fields.get('rating')),
                  });
                  await load();
                  setMessage('Review saved.');
                } catch (err) {
                  setMessage(err.message);
                }
              }}
            >
              <label>
                Rating
                <select className="field-control" name="rating">
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label>
                Public review
                <textarea className="field-control" required maxLength={500} name="body" />
              </label>
              <button className="primary-button">Save review</button>
              <p role="status">{message}</p>
            </form>
          </details>
        )}
      </section>
      {!!others.length && (
        <>
          <h2 className="order-subtitle">More from this collection</h2>
          <div className="product-grid">
            {others.map((p) => (
              <ProductCard key={p.id} product={p} onAddToCart={addToCart} />
            ))}
          </div>
        </>
      )}
    </main>
  );
}
export default function Details() {
  const { id } = useParams();
  const { products, backendError, catalogReady } = useCart();
  const product = products.find((p) => p.id === id);
  return product ? (
    <Fragrance key={id} product={product} />
  ) : (
    <main className="content-shell storefront-page">
      <p role="status">{backendError || (catalogReady ? 'Fragrance unavailable.' : 'Loading fragrance…')}</p>
      <Link className="store-text-link" to="/menu">
        Shop fragrances
      </Link>
    </main>
  );
}
