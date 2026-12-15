import { useMemo, useState } from 'react';
import { FiChevronLeft, FiChevronRight, FiSearch } from 'react-icons/fi';
import { categoryFolders } from '../data/productData';
import { useCart } from '../context/CartContext';
import ProductCard from '../Components/ProductCard';

const PAGE_SIZE = 12;
const collections = [{ slug: 'all', name: 'All fragrances' }, ...categoryFolders];

const Menu = () => {
  const { addToCart, products } = useCart();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [filter, setFilter] = useState('all');
  const [limit, setLimit] = useState('');
  const [sort, setSort] = useState('featured');
  const [page, setPage] = useState(1);

  const filteredProducts = useMemo(() => {
    const search = query.trim().toLowerCase();
    const saved = JSON.parse(localStorage.getItem('favourites') || '[]');
    const recent = JSON.parse(localStorage.getItem('recent') || '[]');
    const matches = products.filter((product) => {
      if (limit !== '' && product.price > Number(limit)) return false;
      if (filter === 'saved' && !saved.includes(product.id)) return false;
      if (filter === 'recent' && !recent.includes(product.id)) return false;
      if (filter === 'available' && !product.available) return false;
      const categoryMatch = category === 'all' || product.slug === category;
      const queryMatch =
        !search ||
        [product.name, product.category, product.description, product.notes, product.size].some((value) =>
          String(value || '')
            .toLowerCase()
            .includes(search),
        );
      return categoryMatch && queryMatch;
    });

    if (sort === 'price-low') return matches.sort((a, b) => Number(a.price) - Number(b.price));
    if (sort === 'price-high') return matches.sort((a, b) => Number(b.price) - Number(a.price));
    if (sort === 'name') return matches.sort((a, b) => a.name.localeCompare(b.name));
    return matches;
  }, [category, products, query, sort, filter, limit]);

  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visibleProducts = filteredProducts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const hasFilters = Boolean(query || limit || filter !== 'all' || category !== 'all');

  const clearFilters = () => {
    setFilter('all');
    setLimit('');
    setQuery('');
    setCategory('all');
    setPage(1);
  };

  return (
    <main className="page-shell">
      <div className="content-shell storefront-page">
        <header className="store-page-heading">
          <h1 className="store-page-title">Shop fragrances</h1>
          <p className="store-lede">
            Browse body sprays, perfume oils, and scents for everyday wear or special occasions.
          </p>
        </header>
        <section aria-label="Shop catalogue">
          <div className="catalog-controls">
            <div className="catalog-filters">
              <label className="catalog-search">
                <span className="sr-only">Search fragrances</span>
                <FiSearch aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search fragrances"
                  className="field-control"
                />
              </label>
              <label className="catalog-sort">
                <span>Sort by</span>
                <select
                  value={sort}
                  onChange={(event) => {
                    setSort(event.target.value);
                    setPage(1);
                  }}
                  className="field-control"
                >
                  <option value="featured">Featured</option>
                  <option value="price-low">Price: low to high</option>
                  <option value="price-high">Price: high to low</option>
                  <option value="name">Name: A–Z</option>
                </select>
              </label>
            </div>
            <div className="flex gap-4 flex-wrap mb-4">
              <label>
                Show
                <select
                  aria-label="Show"
                  className="field-control"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">All products</option>
                  <option value="available">In stock</option>
                  <option value="saved">Favourites</option>
                  <option value="recent">Recently viewed</option>
                </select>
              </label>
              <label>
                Maximum price (GHS)
                <input
                  type="number"
                  className="field-control"
                  min="0"
                  value={limit}
                  onChange={(e) => {
                    setLimit(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
            </div>
            <div className="catalog-collections" role="group" aria-label="Filter by collection">
              {collections.map(({ slug, name }) => (
                <button
                  key={slug}
                  type="button"
                  aria-pressed={category === slug}
                  onClick={() => {
                    setCategory(slug);
                    setPage(1);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>

          <div className="catalog-results">
            <p role="status">
              {filteredProducts.length} {filteredProducts.length === 1 ? 'fragrance' : 'fragrances'}
            </p>
            {hasFilters && (
              <button type="button" onClick={clearFilters} className="store-text-link">
                Clear filters
              </button>
            )}
          </div>

          {visibleProducts.length ? (
            <div className="product-grid">
              {visibleProducts.map((product) => (
                <ProductCard key={product.id} product={product} onAddToCart={addToCart} />
              ))}
            </div>
          ) : (
            <div className="store-empty">
              <h2>{hasFilters ? 'No matching fragrances' : 'No fragrances available'}</h2>
              <p>
                {hasFilters
                  ? 'Try a different name or collection.'
                  : 'Check back when the catalogue is updated.'}
              </p>
            </div>
          )}

          {pageCount > 1 && (
            <nav className="catalog-pagination" aria-label="Product pages">
              <button
                type="button"
                disabled={safePage === 1}
                onClick={() => setPage(safePage - 1)}
                className="secondary-button"
              >
                <FiChevronLeft aria-hidden="true" /> Previous
              </button>
              <span aria-live="polite">
                {safePage} / {pageCount}
              </span>
              <button
                type="button"
                disabled={safePage === pageCount}
                onClick={() => setPage(safePage + 1)}
                className="secondary-button"
              >
                Next <FiChevronRight aria-hidden="true" />
              </button>
            </nav>
          )}
        </section>
      </div>
    </main>
  );
};

export default Menu;
