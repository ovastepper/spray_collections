import { useEffect, useRef } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { FiSearch, FiSliders, FiX, FiHeart } from 'react-icons/fi';
import { categoryFolders } from '../data/productData';
import { useCart } from '../context/CartContext';
import ProductCard from '../Components/ProductCard';
import { families, occasions, strengths, matchesScent, adviceUrl } from '../data/discovery';
import advicePhoto from '../assets/categories/Category1/9PM_Rebel.jpg';

export default function Menu() {
  const { products, addToCart, catalogReady, backendError, refresh, favourites, companyInfo } = useCart();
  const [params, setParams] = useSearchParams();
  const { key } = useLocation();
  const sheet = useRef(null);
  const {
    q = '',
    collection = '',
    sort = '',
    view = '',
    limit = '',
    scent = '',
    occasion = '',
    strength = '',
    stock = '',
  } = Object.fromEntries(params);
  function change(update) {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(update)) value ? next.set(name, value) : next.delete(name);
    setParams(next, { replace: true });
  }
  const recent = JSON.parse(localStorage.getItem('recent') || '[]');
  const matches = products.filter(
    (p) =>
      (!collection || p.slug === collection) &&
      (!limit || p.price <= Number(limit)) &&
      (view !== 'saved' || favourites.includes(p.id)) &&
      (view !== 'recent' || recent.includes(p.id)) &&
      (!stock || p.available) &&
      matchesScent(p, scent) &&
      (!occasion || p.occasion === occasion) &&
      (!strength || p.strength === strength) &&
      [p.name, p.description, p.notes, p.size, p.category, p.family].some((v) =>
        String(v || '')
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
      ),
  );
  if (sort === 'low') matches.sort((a, b) => a.price - b.price);
  else if (sort === 'high') matches.sort((a, b) => b.price - a.price);
  else if (sort === 'name') matches.sort((a, b) => a.name.localeCompare(b.name));
  else if (view === 'recent') matches.sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id));
  const filters = [
    scent,
    occasion,
    strength,
    stock && 'In stock',
    limit && 'Up to GHS ' + limit,
    sort && 'Sorted',
  ].filter(Boolean);
  const constrained = !!(q || collection || scent || occasion || strength || limit || stock);
  const title = view === 'saved' ? 'Favourites' : view === 'recent' ? 'Recently viewed' : 'Shop fragrances';
  useEffect(() => {
    if (!catalogReady) return;
    const y = sessionStorage.getItem('scroll-' + key);
    if (y !== null) {
      const frame = requestAnimationFrame(() => window.scrollTo(0, Number(y)));
      return () => cancelAnimationFrame(frame);
    }
  }, [catalogReady, key]);
  const clear = () => setParams(view ? { view } : {}, { replace: true });
  const select = (label, field, value, choices) => (
    <label>
      {label}
      <select className="field-control" name={field} defaultValue={value}>
        <option value="">Any</option>
        {choices.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
    </label>
  );
  return (
    <main className="content-shell storefront-page shop-page">
      <div className="shop-heading">
        <h1 className="store-page-title">{title}</h1>
        <Link to="/finder" className="store-text-link">
          Scent finder
        </Link>
      </div>
      {!catalogReady && !backendError ? (
        <div className="product-grid loading-grid" aria-label="Loading fragrances" role="status">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} />
          ))}
        </div>
      ) : !products.length && backendError ? (
        <section className="store-empty">
          <h2>We couldn’t load the collection</h2>
          <p>Check your connection and try again.</p>
          <button className="secondary-button" onClick={refresh}>
            Try again
          </button>
        </section>
      ) : !products.length ? (
        <section className="quiet-shop">
          <img src={advicePhoto} alt="" />
          <div>
            <p className="store-kicker">Cianelle Luxe · Ghana</p>
            <h2 className="store-section-title">
              {view === 'saved' ? 'Your saved scents' : 'The collection is coming soon'}
            </h2>
            <p className="store-lede">
              Online listings are being prepared. Tell us your favourite notes and budget, and we’ll help you
              find a fragrance on WhatsApp.
            </p>
            <a
              className="primary-button"
              href={adviceUrl(companyInfo, [
                scent,
                occasion,
                strength,
                limit && 'GHS ' + limit,
                categoryFolders.find((c) => c.slug === collection)?.name,
              ])}
            >
              Ask about availability
            </a>
            {companyInfo.address && (
              <p className="store-muted">Pickup by arrangement · {companyInfo.address}</p>
            )}
          </div>
        </section>
      ) : (
        <>
          <div className="catalog-tools">
            <label className="catalog-search">
              <FiSearch />
              <input
                type="search"
                aria-label="Search fragrances"
                className="field-control"
                placeholder="Search by name or note"
                value={q}
                onChange={(e) => change({ q: e.target.value })}
              />
            </label>
            <button
              className="secondary-button"
              onClick={() => {
                sheet.current.querySelector('form').reset();
                sheet.current.showModal();
              }}
            >
              <FiSliders />
              Filters{filters.length ? ' (' + filters.length + ')' : ''}
            </button>
          </div>
          <dialog
            ref={sheet}
            className="filter-sheet"
            aria-label="Filter and sort"
            onClick={(e) => {
              if (e.target === sheet.current) sheet.current.close();
            }}
          >
            <form
              key={params.toString()}
              className="order-delivery-form"
              onSubmit={(e) => {
                e.preventDefault();
                const fields = new FormData(e.currentTarget);
                change({ ...Object.fromEntries(fields), stock: fields.has('stock') ? '1' : '' });
                sheet.current.close();
              }}
            >
              <div className="shop-heading">
                <h2 className="store-section-title">Filter and sort</h2>
                <button
                  type="button"
                  aria-label="Close filters"
                  className="store-icon-button"
                  onClick={() => sheet.current.close()}
                >
                  <FiX />
                </button>
              </div>
              <label>
                Sort by
                <select className="field-control" name="sort" defaultValue={sort}>
                  <option value="">Featured</option>
                  <option value="low">Price: low to high</option>
                  <option value="high">Price: high to low</option>
                  <option value="name">Name: A–Z</option>
                </select>
              </label>
              {select('Scent family', 'scent', scent, families)}
              {select('Occasion', 'occasion', occasion, occasions)}
              {select('Intensity', 'strength', strength, strengths)}
              <label>
                Maximum price (GHS)
                <input
                  className="field-control"
                  type="number"
                  min="0"
                  step="0.01"
                  name="limit"
                  defaultValue={limit}
                />
              </label>
              <label>
                <input type="checkbox" name="stock" defaultChecked={!!stock} /> In stock only
              </label>
              <div className="flex justify-between">
                <button
                  type="button"
                  className="store-text-link"
                  onClick={() => {
                    clear();
                    sheet.current.close();
                  }}
                >
                  Clear filters
                </button>
                <button className="primary-button">Apply filters</button>
              </div>
            </form>
          </dialog>
          <div className="catalog-collections" aria-label="Collections" role="group">
            {[{ name: 'All', slug: '' }, ...categoryFolders].map((c) => (
              <button
                key={c.slug}
                aria-pressed={collection === c.slug}
                onClick={() => change({ collection: c.slug })}
              >
                {c.name}
              </button>
            ))}
          </div>
          <div className="catalog-results">
            <span role="status">
              {matches.length} fragrance{matches.length === 1 ? '' : 's'}
              {filters.length ? ' · ' + filters.join(' · ') : ''}
            </span>
            {constrained || sort ? (
              <button className="store-text-link" onClick={clear}>
                Clear filters
              </button>
            ) : (
              <Link className="store-text-link" to={view ? '/menu' : '/menu?view=recent'}>
                {view ? 'Shop all' : 'Recently viewed'}
              </Link>
            )}
          </div>
          {matches.length ? (
            <div
              className="product-grid"
              onClickCapture={(e) => {
                if (e.target.closest('a')) sessionStorage.setItem('scroll-' + key, String(window.scrollY));
              }}
            >
              {matches.map((p) => (
                <ProductCard key={p.id} product={p} onAddToCart={addToCart} />
              ))}
            </div>
          ) : (
            <section className="store-empty">
              {view === 'saved' && <FiHeart className="mx-auto mb-3" />}
              <h2>
                {constrained
                  ? 'No matching fragrances'
                  : view === 'saved'
                    ? 'No favourites yet'
                    : 'No recent views yet'}
              </h2>
              <p>
                {constrained
                  ? 'Try fewer filters or ask us for a recommendation.'
                  : view === 'saved'
                    ? 'Tap the heart on a fragrance to save it on this device.'
                    : 'Fragrances you open will appear here.'}
              </p>
              {constrained ? (
                <a href={adviceUrl(companyInfo, [q, ...filters])} className="secondary-button">
                  Ask on WhatsApp
                </a>
              ) : (
                <Link to="/menu" className="secondary-button">
                  Shop all fragrances
                </Link>
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}
