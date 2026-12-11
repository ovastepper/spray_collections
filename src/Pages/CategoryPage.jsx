import { Link, useParams } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { categoryFolders } from '../data/productData';
import { useCart } from '../context/CartContext';
import ProductCard from '../Components/ProductCard';

const CategoryPage = () => {
  const { category } = useParams();
  const { products, addToCart } = useCart();
  const collection = categoryFolders.find((item) => item.slug === category);
  const matches = products.filter((item) => item.slug === category);

  return (
    <main className="page-shell">
      <div className="content-shell storefront-page">
        <Link to="/menu" className="store-text-link back-link"><FiArrowLeft aria-hidden="true" /> All fragrances</Link>
        <header className="store-page-heading">
          <h1 className="store-page-title">{collection?.name ?? 'Collection not found'}</h1>
          <p className="store-lede">{collection?.description ?? 'Browse the full fragrance catalogue to find another collection.'}</p>
        </header>
        {collection && (
          <section aria-label={collection.name}>
            <div className="catalog-results">
              <p>{matches.length} {matches.length === 1 ? 'fragrance' : 'fragrances'}</p>
            </div>
            {matches.length > 0 ? (
              <div className="product-grid">
                {matches.map((product) => <ProductCard key={product.id} product={product} onAddToCart={addToCart} />)}
              </div>
            ) : (
              <div className="store-empty">
                <h2>No fragrances in this collection</h2>
                <Link to="/menu" className="secondary-button">Shop all fragrances</Link>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
};

export default CategoryPage;
