import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import { useCart } from '../context/CartContext';
import ProductCard from './ProductCard';

const FeaturedProducts = () => {
  const { addToCart, products } = useCart();
  const featured = products.slice(0, 4);
  if (!featured.length) return null;

  return (
    <section className="content-shell store-section" aria-labelledby="featured-title">
      <div className="store-section-heading">
        <h2 id="featured-title" className="store-section-title">Featured fragrances</h2>
        <Link to="/menu" className="store-text-link">Shop all fragrances <FiArrowRight aria-hidden="true" /></Link>
      </div>
      <div className="product-grid">
        {featured.map((product) => <ProductCard key={product.id} product={product} onAddToCart={addToCart} />)}
      </div>
    </section>
  );
};

export default FeaturedProducts;
