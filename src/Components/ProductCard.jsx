import { FiPlus } from 'react-icons/fi';
import { useCart } from '../context/CartContext';

const ProductCard = ({ product, onAddToCart }) => {
  const { cartItems } = useCart();
  const stockLimit = product.trackInventory === false ? 20 : Math.min(20, Number(product.stock ?? 0));
  const canPurchase = product.available && stockLimit > 0;
  const quantityInBag = cartItems.find((item) => item.id === product.id)?.qty ?? 0;
  const limitReached = canPurchase && quantityInBag >= stockLimit;
  const lowStock = canPurchase && product.trackInventory !== false
    && Number(product.stock) <= Number(product.lowStockThreshold ?? 3);

  const add = () => {
    if (!canPurchase || limitReached) return;
    onAddToCart(product);
  };

  return (
    <article className="store-product">
      <div className="store-product-image">
        {product.image
          ? <img src={product.image} alt={product.name} width="400" height="480" loading="lazy" />
          : <span className="store-muted">No photo</span>}
      </div>
      <div className="store-product-details">
        <p className="product-category">{product.category}</p>
        <h3>{product.name}</h3>
        <p className="store-price">{'₵' + Number(product.price).toFixed(2)}</p>
        {lowStock && <p className="stock-note">Only {product.stock} left</p>}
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
