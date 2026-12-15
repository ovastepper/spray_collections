import { Link, useLocation } from 'react-router-dom';
import { FiPlus, FiHeart } from 'react-icons/fi';
import { useCart } from '../context/CartContext';

const ProductCard = ({ product, onAddToCart }) => {
  const { cartItems, currentUser, favourites, toggleFavourite } = useCart();
  const fromShop = useLocation().pathname === '/menu';
  const stockLimit = product.trackInventory === false ? 20 : Math.min(20, Number(product.stock ?? 0));
  const canPurchase = product.available && stockLimit > 0;
  const quantityInBag = cartItems.find((item) => item.id === product.id)?.qty ?? 0;
  const limitReached = canPurchase && quantityInBag >= stockLimit;
  const lowStock =
    canPurchase &&
    product.trackInventory !== false &&
    Number(product.stock) <= Number(product.lowStockThreshold ?? 3);

  const add = () => {
    if (!canPurchase || limitReached) return;
    onAddToCart(product);
  };

  return (
    <article className="store-product">
      <button
        className="save-heart"
        aria-label={'Save ' + product.name + ' to favourites'}
        aria-pressed={favourites.includes(product.id)}
        onClick={() => toggleFavourite(product.id)}
      >
        <FiHeart />
      </button>
      <Link
        className="store-product-image"
        state={{ fromShop }}
        to={'/product/' + encodeURIComponent(product.id)}
      >
        {product.image ? (
          <img src={product.image} alt={product.name} width="400" height="480" loading="lazy" />
        ) : (
          <span className="store-muted">No photo</span>
        )}
      </Link>
      <div className="store-product-details">
        <p className="product-category">{product.memberPreview ? 'Member preview' : product.category}</p>
        <h3>
          <Link state={{ fromShop }} to={'/product/' + encodeURIComponent(product.id)}>
            {product.name} {product.size}
          </Link>
        </h3>
        {(product.family || product.notes) && (
          <p className="scent-line">{[product.family, product.notes].filter(Boolean).join(' · ')}</p>
        )}
        {product.reviewCount > 0 && (
          <p className="stock-note">
            ★ {product.rating.toFixed(1)} ({product.reviewCount})
          </p>
        )}
        <p className="store-price">{'₵' + Number(product.price).toFixed(2)}</p>
        {currentUser && canPurchase && product.trackInventory !== false && (
          <p className="stock-note">{product.stock} in stock</p>
        )}
        {!currentUser && lowStock && <p className="stock-note">Low stock</p>}
      </div>
      <button
        type="button"
        className="secondary-button product-add"
        onClick={add}
        disabled={!canPurchase || limitReached}
        aria-label={canPurchase && !limitReached ? 'Add ' + product.name + ' to bag' : undefined}
      >
        {canPurchase && !limitReached && <FiPlus aria-hidden="true" />}
        {!canPurchase ? 'Unavailable' : limitReached ? 'Limit reached' : 'Add to bag'}
      </button>
    </article>
  );
};

export default ProductCard;
