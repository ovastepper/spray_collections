import { useState, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FiArrowRight, FiMinus, FiPlus, FiX } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';

const BagDialog = ({ onClose }) => {
  const [removed, setRemoved] = useState(null);
  const dialogRef = useRef(null);
  const titleId = useId();
  const { cartItems, products, addToCart, removeFromCart, updateQty, totalItems, totalPrice, clearCart } =
    useCart();

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="bag-drawer"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="bag-inner">
        <div className="bag-toolbar">
          <div>
            <h2 id={titleId}>Shopping bag</h2>
            <p className="store-muted" aria-live="polite">
              {totalItems} {totalItems === 1 ? 'item' : 'items'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close shopping bag"
            onClick={onClose}
            className="store-icon-button"
          >
            <FiX aria-hidden="true" />
          </button>
        </div>

        <div className="bag-scroll">
          {removed && (
            <div role="status" className="undo-bar">
              {removed.name} removed{' '}
              <button
                className="store-text-link"
                onClick={() => {
                  const p = products.find((p) => p.id === removed.id);
                  if (p?.available) {
                    addToCart(p);
                    updateQty(p.id, removed.qty);
                  }
                  setRemoved(null);
                }}
              >
                Undo
              </button>
            </div>
          )}
          {cartItems.length ? (
            <ul>
              {cartItems.map((item) => {
                const product = products.find(({ id }) => id === item.id) ?? item;
                const stockLimit =
                  product.trackInventory === false ? 20 : Math.min(20, Number(product.stock ?? 0));
                return (
                  <li key={item.id} className="bag-item">
                    <img src={item.image} alt="" width="67" height="82" />
                    <div>
                      <h3>
                        {item.name} {item.size}
                      </h3>
                      <p className="store-muted">{'₵' + Number(item.price).toFixed(2)} each</p>
                      <div className="bag-quantity" role="group" aria-label={'Quantity for ' + item.name}>
                        <button
                          type="button"
                          aria-label={'Decrease quantity of ' + item.name}
                          onClick={() => updateQty(item.id, item.qty - 1)}
                          disabled={item.qty <= 1}
                        >
                          <FiMinus aria-hidden="true" />
                        </button>
                        <output aria-label="Quantity">{item.qty}</output>
                        <button
                          type="button"
                          aria-label={'Increase quantity of ' + item.name}
                          onClick={() => updateQty(item.id, item.qty + 1)}
                          disabled={item.qty >= stockLimit}
                        >
                          <FiPlus aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <div className="bag-item-actions">
                      <p className="store-price">{'₵' + (item.price * item.qty).toFixed(2)}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setRemoved(item);
                          removeFromCart(item.id);
                        }}
                        aria-label={'Remove ' + item.name}
                        className="store-text-link"
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="bag-empty">
              <h3 className="order-subtitle">Your bag is empty</h3>
              <p className="store-muted">Add a fragrance to get started.</p>
              <Link to="/menu" onClick={onClose} className="secondary-button">
                Shop fragrances
              </Link>
            </div>
          )}
        </div>
        {cartItems.length > 0 && (
          <div className="bag-summary">
            <div>
              <span>Subtotal</span>
              <strong className="store-price">{'₵' + totalPrice.toFixed(2)}</strong>
            </div>
            <Link to="/checkout" onClick={onClose} className="primary-button">
              Checkout <FiArrowRight aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Remove all items from your bag?')) {
                  clearCart();
                  setRemoved(null);
                }
              }}
              className="store-text-link"
            >
              Clear bag
            </button>
          </div>
        )}
      </div>
    </dialog>,
    document.body,
  );
};

const CartDrawer = ({ isOpen, onClose }) => (isOpen ? <BagDialog onClose={onClose} /> : null);

export default CartDrawer;
