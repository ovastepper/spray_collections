import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { allProducts, products as initialProducts } from '../data/productData';
import { getCurrentUser, loginUser, logoutUser, registerUser } from '../Services/authService';
import {
  archiveInventoryProduct,
  changeOrderStatus,
  createOrder,
  getCatalog,
  getCompanyInfo,
  getOrders,
  saveCompanyInfo,
  saveInventoryProduct,
  seedCatalog,
} from '../Services/backendApi';

const CartContext = createContext(null);
const defaultCompanyInfo = {
  name: 'Cianelle_Luxe Fragrances',
  phone: '0247283407',
  email: 'info@cianelle.com',
  address: 'Kwadaso-Kumasi',
  days: 'Monday – Saturday',
  times: '8:00am GMT – 6:00pm',
};
const localProductsById = new Map(allProducts.map((product) => [product.id, product]));
const loadStoredCart = () => {
  try {
    const stored = JSON.parse(localStorage.getItem('cartItems') || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
};

export const CartProvider = ({ children }) => {
  const [cartItems, setCartItems] = useState(loadStoredCart);
  const [orderHistory, setOrderHistory] = useState([]);
  const [catalogReady, setCatalogReady] = useState(false);
  const [products, setProducts] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [companyInfo, setCompanyInfo] = useState(defaultCompanyInfo);
  const [authReady, setAuthReady] = useState(false);
  const [paystackLive, setLive] = useState(false);
  const [mailReady, setMail] = useState(false);
  const [paystackTest, setPaystackTest] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [accountError, setAccountError] = useState('');
  const [seedError, setSeedError] = useState('');
  const [seedStatus, setSeedStatus] = useState('idle');
  const [refreshKey, setRefreshKey] = useState(0);
  const authRevision = useRef(0);
  const savedCompany = useRef('');
  const isAdmin = currentUser?.role === 'admin';
  const backendError = seedError || accountError || catalogError;
  const refresh = () => setRefreshKey((value) => value + 1);

  useEffect(() => {
    localStorage.setItem('cartItems', JSON.stringify(cartItems));
  }, [cartItems]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const restoreSession = async () => {
      const revision = authRevision.current;
      try {
        const { user } = await getCurrentUser({ signal: controller.signal });
        if (!active || revision !== authRevision.current) return;
        setCurrentUser((previous) =>
          previous?.id === user.id &&
          previous?.role === user.role &&
          previous?.verified === user.verified &&
          previous?.factorEnabled === user.factorEnabled
            ? previous
            : user,
        );
        setAccountError('');
      } catch (error) {
        if (!active || revision !== authRevision.current) return;
        if (error.status === 401) {
          setCurrentUser(null);
          setOrderHistory([]);
        } else {
          setAccountError(error.message);
        }
      } finally {
        if (active) setAuthReady(true);
      }
    };
    restoreSession();
    const timer = setInterval(restoreSession, 30000);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const loadCatalog = async () => {
      try {
        const [catalog, company] = await Promise.all([
          getCatalog({ signal: controller.signal }),
          getCompanyInfo({ signal: controller.signal }),
        ]);
        if (!active) return;
        // An empty database is authoritative: archived products must not reappear as defaults.
        setCatalogReady(true);
        const fresh = catalog.products
          .filter((product) => !product.archived)
          .map((product) => ({
            ...localProductsById.get(product.id),
            ...product,
            image: product.images?.length
              ? '/api/photos/' + product.images[0]
              : localProductsById.get(product.id)?.image || '',
          }));
        setProducts(fresh);
        setCartItems((old) =>
          old.map((item) => {
            const current = fresh.find((p) => p.id === item.id);
            return current ? { ...current, qty: item.qty } : item;
          }),
        );
        setLive(!!company.paystackLive);
        setMail(!!company.mailReady);
        setPaystackTest(company.paystackTest === true);
        const companyJson = JSON.stringify(company.companyInfo);
        if (savedCompany.current !== companyJson) {
          savedCompany.current = companyJson;
          setCompanyInfo({ ...defaultCompanyInfo, ...company.companyInfo });
        }
        setCatalogError('');
      } catch (error) {
        if (active) setCatalogError(error.message);
      }
    };
    loadCatalog();
    const timer = setInterval(loadCatalog, 15000);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
    };
  }, [refreshKey, currentUser]);

  useEffect(() => {
    if (!currentUser) return undefined;
    const controller = new AbortController();
    let active = true;
    const loadOrders = async () => {
      try {
        const { orders } = await getOrders({ signal: controller.signal });
        if (!active) return;
        setOrderHistory(
          orders.map((order) => ({
            ...order,
            orderId: order.id,
            id: order.orderNumber || order.id,
            date: order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-GB') : '',
          })),
        );
        setAccountError('');
      } catch (error) {
        if (!active) return;
        if (error.status === 401) {
          setCurrentUser(null);
          setOrderHistory([]);
        }
        setAccountError(error.message);
      }
    };
    loadOrders();
    const timer = setInterval(loadOrders, 15000);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
    };
  }, [currentUser, refreshKey]);

  useEffect(() => {
    if (!isAdmin || seedStatus !== 'idle') return;
    const seed = async () => {
      setSeedStatus('running');
      try {
        await seedCatalog(initialProducts, defaultCompanyInfo);
        setSeedStatus('complete');
        setSeedError('');
        setRefreshKey((value) => value + 1);
      } catch (error) {
        setSeedStatus('failed');
        setSeedError(error.message || 'Unable to initialize the catalogue.');
      }
    };
    seed();
  }, [isAdmin, seedStatus]);

  const [favourites, setFavourites] = useState(() => JSON.parse(localStorage.getItem('favourites') || '[]'));
  const [added, setAdded] = useState(null);
  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(null), 3800);
    return () => clearTimeout(timer);
  }, [added]);
  function toggleFavourite(id) {
    const next = favourites.includes(id) ? favourites.filter((v) => v !== id) : [id, ...favourites];
    setFavourites(next);
    localStorage.setItem('favourites', JSON.stringify(next));
  }
  const addToCart = (product) => {
    setAdded({ ...product });
    setCartItems((items) => {
      const existing = items.find((item) => item.id === product.id);
      const stockLimit = product.trackInventory === false ? 20 : Math.min(20, Number(product.stock ?? 0));
      if (stockLimit < 1) return items;
      if (existing)
        return items.map((item) =>
          item.id === product.id ? { ...item, ...product, qty: Math.min(item.qty + 1, stockLimit) } : item,
        );
      return [...items, { ...product, qty: 1 }];
    });
  };
  const removeFromCart = (productId) =>
    setCartItems((items) => items.filter((item) => item.id !== productId));
  const updateQty = (productId, qty) => {
    setCartItems((items) =>
      items.map((item) => {
        if (item.id !== productId) return item;
        const product = products.find((entry) => entry.id === productId);
        const stockLimit =
          product?.trackInventory === false ? 20 : Math.min(20, Number(product?.stock ?? item.stock ?? 0));
        return { ...item, ...product, qty: Math.min(Math.max(1, qty), Math.max(1, stockLimit)) };
      }),
    );
  };
  const clearCart = useCallback(() => setCartItems([]), []);

  const signup = async (profile) => {
    try {
      const { user } = await registerUser(profile);
      authRevision.current += 1;
      setOrderHistory([]);
      setCurrentUser(user);
      setAccountError('');
      return { success: true, message: 'Account created successfully. You are now signed in.' };
    } catch (error) {
      return { success: false, message: error.message };
    }
  };
  const login = async ({ email, password, code }) => {
    try {
      const { user } = await loginUser(email, password, code);
      authRevision.current += 1;
      setOrderHistory([]);
      setCurrentUser(user);
      setAccountError('');
      setSeedStatus('idle');
      return { success: true, message: 'Successfully signed in.' };
    } catch (error) {
      return { success: false, message: error.message };
    }
  };
  const logout = async () => {
    try {
      await logoutUser();
      authRevision.current += 1;
      setCurrentUser(null);
      setOrderHistory([]);
      setAccountError('');
    } catch (error) {
      setAccountError(error.message);
      throw error;
    }
  };
  const submitOrder = async ({ items, delivery, trackingCode, expectedTotal }) => {
    if (!items.length) return { success: false, message: 'Add items before placing an order.' };
    try {
      const result = await createOrder(items, delivery, trackingCode, expectedTotal);
      clearCart();
      refresh();
      return { success: true, orderId: result.orderNumber, total: result.total };
    } catch (error) {
      refresh();
      return { success: false, message: error.message };
    }
  };
  const updateProduct = async (id, changes) => {
    await saveInventoryProduct(id, changes);
    refresh();
  };
  const deleteProductById = async (id) => {
    await archiveInventoryProduct(id);
    refresh();
  };
  const updateOrderStatus = async (id, status, note = '', dispatch) => {
    await changeOrderStatus(id, status, note, dispatch);
    refresh();
  };
  const updateCompanyInfo = async (info) => {
    await saveCompanyInfo(info);
    refresh();
  };
  const totalItems = useMemo(() => cartItems.reduce((count, item) => count + item.qty, 0), [cartItems]);
  const totalPrice = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.qty * item.price, 0),
    [cartItems],
  );

  return (
    <CartContext.Provider
      value={{
        cartItems,
        addToCart,
        added,
        setAdded,
        favourites,
        toggleFavourite,
        removeFromCart,
        updateQty,
        clearCart,
        totalItems,
        totalPrice,
        orderHistory,
        submitOrder,
        updateOrderStatus,
        products,
        updateProduct,
        deleteProductById,
        currentUser,
        signup,
        login,
        logout,
        isAdmin,
        authReady,
        companyInfo,
        setCompanyInfo,
        updateCompanyInfo,
        backendError,
        seedStatus,
        paystackTest,
        paystackLive,
        mailReady,
        refresh,
        catalogReady,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within CartProvider');
  return context;
};
