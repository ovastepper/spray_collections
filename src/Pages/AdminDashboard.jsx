import { Editor, Exports, People, Sensitive } from '../Components/Management';
import { Security } from '../Components/Security';
import React, { useMemo, useState } from 'react';
import { FiGrid, FiSliders, FiPlusSquare, FiShoppingBag, FiSettings } from 'react-icons/fi';
import { useCart } from '../context/CartContext';
import { categoryFolders } from '../data/productData';

const AdminDashboard = () => {
  const [email, setEmail] = useState('');
  const [editing, setEditing] = useState(null);
  const [show, setShow] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [activeTab, setActiveTab] = useState('Dashboard');
  const {
    products,
    updateProduct,
    refresh,
    mailReady,
    orderHistory,
    updateOrderStatus,
    currentUser,
    login,
    logout,
    isAdmin,
    authReady,
    companyInfo,
    setCompanyInfo,
    updateCompanyInfo,
    backendError,
    seedStatus,
  } = useCart();
  const [searchText, setSearchText] = useState('');
  const [editBuffer, setEditBuffer] = useState({});
  const [companySaveMessage, setCompanySaveMessage] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const orders = orderHistory;

  const filteredProducts = useMemo(() => {
    const lower = searchText.toLowerCase();
    return products.filter(
      (item) => item.name.toLowerCase().includes(lower) || item.category.toLowerCase().includes(lower),
    );
  }, [products, searchText]);

  const dailyOrders = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return orders.filter((order) => new Date(order.createdAt) >= start).length;
  }, [orders]);
  const weeklyOrders = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() - 7);
    return orders.filter((order) => new Date(order.createdAt) >= start).length;
  }, [orders]);
  const totalOrders = useMemo(() => orders.length, [orders]);
  const lowStockProducts = useMemo(
    () =>
      products.filter(
        (product) =>
          product.trackInventory !== false &&
          Number(product.stock ?? 0) <= Number(product.lowStockThreshold ?? 3),
      ),
    [products],
  );
  const deliveredRevenue = useMemo(
    () =>
      orders
        .filter((order) => order.status === 'Delivered')
        .reduce((sum, order) => sum + Number(order.total || 0), 0),
    [orders],
  );

  const handleLogin = async () => {
    setAuthError('');
    const result = await login({ email, password, code });
    if (!result.success) setAuthError(result.message);
  };

  const saveCompanyInfo = async () => {
    try {
      await updateCompanyInfo(companyInfo);
      setCompanySaveMessage('Company information saved successfully!');
      setTimeout(() => setCompanySaveMessage(''), 3000);
    } catch {
      setCompanySaveMessage('Unable to save company information.');
    }
  };

  const handleOrderStatus = async (order, status, dispatch) => {
    setActionMessage('');
    try {
      await updateOrderStatus(order.orderId, status, '', dispatch);
      setActionMessage(`${order.id} moved to ${status}.`);
    } catch (error) {
      setActionMessage(error.message || 'Unable to update the order.');
    }
  };

  const handleProductChange = (id, field, value) => {
    setEditBuffer((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        [field]: value,
      },
    }));
  };

  const saveProductChanges = async (id) => {
    const pending = editBuffer[id];
    if (!pending) return;
    const selectedCategory = pending.category
      ? categoryFolders.find((category) => category.name === pending.category)
      : null;
    const changes = {
      ...pending,
      ...(selectedCategory ? { slug: selectedCategory.slug } : {}),
    };
    if (Object.hasOwn(changes, 'price')) changes.price = Number(changes.price);
    if (Object.hasOwn(changes, 'stock')) changes.stock = Number(changes.stock);
    if (Object.hasOwn(changes, 'lowStockThreshold'))
      changes.lowStockThreshold = Number(changes.lowStockThreshold);
    try {
      await updateProduct(id, changes);
      setActionMessage('Changes saved.');
    } catch (e) {
      setActionMessage(e.message);
      return;
    }
    setEditBuffer((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const toggleAvailability = async (id) => {
    const product = products.find((item) => item.id === id);
    if (!product) return;
    try {
      await updateProduct(id, { available: !product.available });
      setActionMessage('Availability updated.');
    } catch (e) {
      setActionMessage(e.message);
    }
  };

  const handleCompanyChange = (field, value) => {
    setCompanyInfo((prev) => ({ ...prev, [field]: value }));
  };

  if (!authReady) {
    return (
      <main className="content-shell storefront-page">
        <p role="status" className="store-muted">
          Checking your session…
        </p>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="page-shell">
        <div className="content-shell storefront-page">
          <div className="surface-panel mx-auto w-full max-w-md p-6 sm:p-8">
            <h1 className="store-section-title">Store administration</h1>
            {currentUser ? (
              <>
                <p className="store-muted my-6 break-all">
                  {currentUser.email} needs an admin role to manage the store.
                </p>
                <button type="button" onClick={logout} className="secondary-button w-full">
                  Sign out
                </button>
              </>
            ) : (
              <form
                className="order-delivery-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  handleLogin();
                }}
              >
                <label>
                  Email address
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="email"
                    required
                    className="field-control"
                  />
                </label>
                <label>
                  Password
                  <input
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                    className="field-control"
                  />
                </label>
                <button type="button" className="store-text-link" onClick={() => setShow(!show)}>
                  {show ? 'Hide' : 'Show'} password
                </button>
                <details>
                  <summary className="cursor-pointer">Use authenticator code</summary>
                  <input
                    aria-label="Authenticator code"
                    className="field-control"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </details>
                {mailReady && (
                  <a className="store-text-link" href="/account/forgot">
                    Forgot password?
                  </a>
                )}
                {authError && (
                  <p role="alert" className="text-sm text-red-700">
                    {authError}
                  </p>
                )}
                <button type="submit" className="primary-button w-full">
                  Sign in
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="page-shell">
      <div className="content-shell admin-workspace">
        <div className="admin-layout">
          <nav className="admin-navigation surface-panel" aria-label="Store administration">
            <h2>Store admin</h2>
            {[
              { name: 'Dashboard', icon: <FiGrid /> },
              { name: 'Manage Spray', label: 'Products', icon: <FiSliders /> },
              { name: 'Customers', icon: <FiGrid /> },
              { name: 'Add New Item', label: 'Add fragrance', icon: <FiPlusSquare /> },
              { name: 'View Orders', label: 'Orders and settings', icon: <FiShoppingBag /> },
              { name: 'Analytics Dashboard', label: 'Analytics', icon: <FiSettings /> },
            ].map((tab) => (
              <button
                key={tab.name}
                type="button"
                aria-pressed={activeTab === tab.name}
                onClick={() => {
                  setEditing(null);
                  setActionMessage('');
                  setActiveTab(tab.name);
                }}
              >
                {tab.icon}
                <span>{tab.label || tab.name}</span>
              </button>
            ))}
          </nav>

          <main className="min-w-0">
            {(backendError || seedStatus === 'running') && (
              <div
                className={`mb-4 rounded-2xl p-4 text-sm ${backendError ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}
              >
                {backendError || 'Initializing the catalogue…'}
              </div>
            )}
            <div className="surface-panel admin-panel p-4 sm:p-6">
              {activeTab === 'Customers' && <People />}
              {activeTab === 'Dashboard' && (
                <div>
                  <div className="mb-8">
                    <h1 className="store-section-title">Store overview</h1>
                    <Exports />
                    <Security />
                    {lowStockProducts.length > 0 && (
                      <details className="mb-5">
                        <summary className="cursor-pointer">
                          Restock reminders ({lowStockProducts.length})
                        </summary>
                        {lowStockProducts.map((p) => (
                          <p key={p.id}>
                            {p.name} {p.size} · {p.stock} left
                          </p>
                        ))}
                      </details>
                    )}
                  </div>
                  <div className="grid gap-3 sm:gap-6 grid-cols-2 md:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-slate-50 p-3 sm:p-6">
                      <p className="text-xs sm:text-sm uppercase tracking-[0.35em] text-slate-500">
                        Products
                      </p>
                      <p className="mt-2 sm:mt-4 text-2xl sm:text-3xl font-serif font-semibold text-slate-950">
                        {products.length}
                      </p>
                    </div>
                    <div className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-slate-50 p-3 sm:p-6">
                      <p className="text-xs sm:text-sm uppercase tracking-[0.35em] text-slate-500">Orders</p>
                      <p className="mt-2 sm:mt-4 text-2xl sm:text-3xl font-serif font-semibold text-slate-950">
                        {totalOrders}
                      </p>
                    </div>
                    <div className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-slate-50 p-3 sm:p-6">
                      <p className="text-xs sm:text-sm uppercase tracking-[0.35em] text-slate-500">
                        Low stock
                      </p>
                      <p
                        className={`mt-2 sm:mt-4 text-2xl sm:text-3xl font-serif font-semibold ${lowStockProducts.length ? 'text-red-600' : 'text-slate-950'}`}
                      >
                        {lowStockProducts.length}
                      </p>
                    </div>
                    <div className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-slate-50 p-3 sm:p-6">
                      <p className="text-xs sm:text-sm uppercase tracking-[0.35em] text-slate-500">
                        Delivered revenue
                      </p>
                      <p className="mt-2 sm:mt-4 text-sm sm:text-2xl font-serif font-semibold text-slate-950">
                        ₵{deliveredRevenue.toFixed(2)}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'Manage Spray' && (
                <div>
                  <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div>
                      <h1 className="store-section-title">Products</h1>
                      <p className="store-muted mt-2">Update inventory, pricing, and availability.</p>
                      <p role="status">{actionMessage}</p>
                    </div>
                    <input
                      type="search"
                      aria-label="Search products"
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder="Search products..."
                      className="field-control md:w-64!"
                    />
                  </div>
                  <div
                    className="overflow-x-auto"
                    role="region"
                    aria-label="Product inventory table"
                    tabIndex={0}
                  >
                    <table className="inventory-table w-full min-w-[1100px] border-separate border-spacing-y-3">
                      <thead>
                        <tr className="text-left text-xs uppercase tracking-[0.3em] text-slate-500">
                          <th className="px-4 py-3">Product</th>
                          <th className="px-4 py-3">Image</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Price</th>
                          <th className="px-4 py-3">Stock</th>
                          <th className="px-4 py-3">Low-stock alert</th>
                          <th className="px-4 py-3">Availability</th>
                          <th className="px-4 py-3">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredProducts.map((product) => (
                          <tr key={product.id} className="bg-slate-50 rounded-3xl">
                            <td data-field="Product" className="px-4 py-4 align-top">
                              <div className="font-semibold text-slate-950">
                                {product.name} {product.size}
                              </div>
                              <div className="text-xs text-slate-500">{product.description}</div>
                            </td>
                            <td data-field="Photo" className="px-4 py-4 align-top">
                              {product.image ? (
                                <img
                                  src={product.image}
                                  alt={product.name}
                                  className="h-16 w-16 rounded-xl object-cover border border-slate-200"
                                />
                              ) : (
                                <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-dashed border-slate-300 text-[10px] text-slate-400">
                                  No image
                                </div>
                              )}
                            </td>
                            <td data-field="Category" className="px-4 py-4 align-top">
                              <select
                                aria-label={'Category for ' + product.name}
                                value={editBuffer[product.id]?.category ?? product.category}
                                onChange={(e) => handleProductChange(product.id, 'category', e.target.value)}
                                className="field-control"
                              >
                                {categoryFolders.map((cat) => (
                                  <option key={cat.slug} value={cat.name}>
                                    {cat.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td data-field="Price (GHS)" className="px-4 py-4 align-top">
                              <input
                                type="number"
                                aria-label={'Price for ' + product.name}
                                min="0"
                                step="0.01"
                                value={editBuffer[product.id]?.price ?? product.price}
                                onChange={(e) => handleProductChange(product.id, 'price', e.target.value)}
                                className="field-control w-24!"
                              />
                            </td>
                            <td data-field="Stock" className="px-4 py-4 align-top">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={editBuffer[product.id]?.stock ?? product.stock ?? 0}
                                aria-label={'Stock for ' + product.name}
                                onChange={(e) => handleProductChange(product.id, 'stock', e.target.value)}
                                className={`w-24 rounded-sm border px-3 py-2 text-sm focus:outline-none focus:border-[#D4AF37] ${
                                  Number(product.stock) <= Number(product.lowStockThreshold ?? 3)
                                    ? 'border-red-300 bg-red-50'
                                    : 'border-slate-200'
                                }`}
                              />
                            </td>
                            <td data-field="Low-stock alert" className="px-4 py-4 align-top">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={
                                  editBuffer[product.id]?.lowStockThreshold ?? product.lowStockThreshold ?? 3
                                }
                                aria-label={'Low-stock alert for ' + product.name}
                                onChange={(e) =>
                                  handleProductChange(product.id, 'lowStockThreshold', e.target.value)
                                }
                                className="field-control w-24!"
                              />
                            </td>
                            <td data-field="Availability" className="px-4 py-4 align-top">
                              <button
                                type="button"
                                aria-label={
                                  'Availability for ' +
                                  product.name +
                                  ': ' +
                                  (product.available ? 'Available' : 'Unavailable')
                                }
                                onClick={() => toggleAvailability(product.id)}
                                className={`rounded-full px-4 py-2 text-xs font-semibold ${product.available ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}
                              >
                                {product.available ? 'Available' : 'Unavailable'}
                              </button>
                            </td>
                            <td data-field="Actions" className="px-4 py-4 align-top space-y-2">
                              <label className="block text-sm">
                                <input
                                  type="checkbox"
                                  checked={
                                    editBuffer[product.id]?.memberPreview ?? product.memberPreview ?? false
                                  }
                                  onChange={(event) =>
                                    handleProductChange(product.id, 'memberPreview', event.target.checked)
                                  }
                                />{' '}
                                Member preview
                              </label>
                              <button
                                type="button"
                                onClick={() => saveProductChanges(product.id)}
                                className="primary-button w-full"
                              >
                                Save changes
                              </button>
                              <button
                                className="secondary-button w-full"
                                onClick={() => {
                                  setEditing(product);
                                  setActiveTab('Add New Item');
                                  window.scrollTo(0, 0);
                                }}
                              >
                                Edit details
                              </button>
                              <Sensitive
                                label="Archive"
                                path="/admin/products/archive"
                                body={{ productId: product.id }}
                                done={refresh}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'Add New Item' && (
                <Editor
                  key={editing?.id || 'new'}
                  product={editing || {}}
                  done={() => {
                    setEditing(null);
                    setActiveTab('Manage Spray');
                  }}
                />
              )}
              {activeTab === 'View Orders' && (
                <div>
                  <div className="mb-6">
                    <h1 className="store-section-title">Orders and settings</h1>
                  </div>
                  <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
                    <div className="space-y-6">
                      <div className="admin-subpanel">
                        <h2 className="text-xl font-semibold text-slate-950 mb-4">Orders</h2>
                        {actionMessage && (
                          <p className="mb-4 rounded-xl bg-slate-100 p-3 text-sm text-slate-700">
                            {actionMessage}
                          </p>
                        )}
                        {orders.length === 0 ? (
                          <p className="text-sm text-slate-500">There are no current orders in the system.</p>
                        ) : (
                          <div className="space-y-4">
                            {orders.map((order) => (
                              <div key={order.id} className="border-b border-slate-200 pb-4">
                                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                                  <div>
                                    <p className="text-xs text-slate-500 uppercase tracking-[0.2em]">
                                      Order ID
                                    </p>
                                    <p className="font-semibold text-slate-950">{order.id}</p>
                                  </div>
                                  <span
                                    className={`text-xs uppercase tracking-[0.2em] font-semibold px-3 py-1 rounded-full ${order.status === 'Delivered' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}
                                  >
                                    {order.status}
                                  </span>
                                </div>
                                <div className="space-y-2 text-sm mb-4">
                                  <div>
                                    <span className="text-slate-500">Customer: </span>
                                    <span className="font-semibold text-slate-950">{order.customer}</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-500">Total: </span>
                                    <span className="font-semibold text-slate-950">
                                      ₵{order.total.toFixed(2)}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-slate-500">Date: </span>
                                    <span className="font-semibold text-slate-950">{order.date}</span>
                                  </div>
                                  <p>
                                    {order.method === 'pickup' ? 'Store pickup' : 'Delivery'} ·{' '}
                                    {order.customerEmail}
                                  </p>
                                  {order.method && (
                                    <p>
                                      {order.paymentStatus || 'Pay on receipt'} · Fee ₵
                                      {order.shipping.toFixed(2)} · Discount ₵{order.discount.toFixed(2)}
                                    </p>
                                  )}
                                  {order.zone && <p>{order.zone}</p>}
                                  {order.paymentRef && <p className="break-all">{order.paymentRef}</p>}
                                  {order.status === 'Cancelled' &&
                                    ['Paid', 'Refund required'].includes(order.paymentStatus) && (
                                      <Sensitive
                                        label="Issue full refund"
                                        path="/admin/refund"
                                        body={{ id: order.orderId }}
                                        done={refresh}
                                      />
                                    )}
                                  {order.customerPhone && (
                                    <a
                                      className="store-text-link"
                                      href={
                                        'https://wa.me/' +
                                        order.customerPhone.replace(/\D/g, '').replace(/^0/, '233') +
                                        '?text=' +
                                        encodeURIComponent(
                                          'Cianelle Luxe order ' + order.id + ' - ' + order.status,
                                        )
                                      }
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      Share status on WhatsApp
                                    </a>
                                  )}
                                  {order.courier && (
                                    <p>
                                      {order.courier} · Expected {order.eta}
                                    </p>
                                  )}
                                  {order.deliveryAddress && (
                                    <div>
                                      <span className="text-slate-600">
                                        {order.method === 'pickup' ? 'Pickup: ' : 'Delivery: '}
                                      </span>
                                      <span className="whitespace-pre-line break-words font-medium">
                                        {order.deliveryAddress}
                                      </span>
                                    </div>
                                  )}
                                  {order.customerPhone && (
                                    <div>
                                      <span className="text-slate-600">Phone: </span>
                                      <span className="font-medium">{order.customerPhone}</span>
                                    </div>
                                  )}
                                </div>
                                {order.items && order.items.length > 0 && (
                                  <div className="mb-4 border-t border-slate-200 pt-3">
                                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-[0.2em] mb-2">
                                      Items
                                    </p>
                                    <div className="space-y-1 text-xs">
                                      {order.items.map((item, idx) => (
                                        <div key={idx} className="flex justify-between text-slate-600">
                                          <span>
                                            {item.name} × {item.qty}
                                          </span>
                                          <span>₵{(item.price * item.qty).toFixed(2)}</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                                {order.status === 'Ready' && order.method === 'delivery' && (
                                  <form
                                    className="mb-4 space-y-3"
                                    onSubmit={(event) => {
                                      event.preventDefault();
                                      const fields = new FormData(event.currentTarget);
                                      handleOrderStatus(order, 'Out for delivery', {
                                        courier: fields.get('courier'),
                                        eta: fields.get('eta'),
                                        riderPhone: fields.get('riderPhone'),
                                      });
                                    }}
                                  >
                                    <label>
                                      Courier or rider
                                      <input
                                        className="field-control"
                                        name="courier"
                                        maxLength={100}
                                        required
                                      />
                                    </label>
                                    <label>
                                      Rider phone
                                      <input
                                        type="tel"
                                        className="field-control"
                                        name="riderPhone"
                                        maxLength={30}
                                      />
                                    </label>
                                    <label>
                                      Expected arrival
                                      <input className="field-control" name="eta" maxLength={100} required />
                                    </label>
                                    <button className="secondary-button">Mark out for delivery</button>
                                  </form>
                                )}
                                <select
                                  aria-label={'Update status for ' + order.id}
                                  value=""
                                  onChange={(event) => {
                                    if (event.target.value) handleOrderStatus(order, event.target.value);
                                  }}
                                  disabled={order.status === 'Delivered' || order.status === 'Cancelled'}
                                  className="field-control disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <option value="">Update status…</option>
                                  {order.status === 'Pending' && (
                                    <option value="Confirmed">Confirm order</option>
                                  )}
                                  {order.status === 'Confirmed' && (
                                    <option value="Processing">Start processing</option>
                                  )}
                                  {order.status === 'Processing' && <option value="Ready">Mark ready</option>}
                                  {(order.status === 'Out for delivery' ||
                                    (order.status === 'Ready' && order.method !== 'delivery')) && (
                                    <option value="Delivered">
                                      {order.method === 'pickup' ? 'Mark collected' : 'Mark delivered'}
                                    </option>
                                  )}
                                  {!['Delivered', 'Cancelled'].includes(order.status) && (
                                    <option value="Cancelled">Cancel and restore stock</option>
                                  )}
                                </select>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="admin-subpanel">
                      <h2 className="text-lg sm:text-xl font-semibold text-slate-950 mb-3 sm:mb-4">
                        Company Info
                      </h2>
                      {companySaveMessage && (
                        <div className="mb-4 rounded-lg bg-emerald-100 text-emerald-700 p-3 text-xs font-semibold uppercase tracking-[0.2em]">
                          {companySaveMessage}
                        </div>
                      )}
                      <label className="block mb-4">
                        Promotion code
                        <input
                          className="field-control"
                          value={companyInfo.promoCode || ''}
                          maxLength={40}
                          onChange={(e) => handleCompanyChange('promoCode', e.target.value.toUpperCase())}
                        />
                      </label>
                      <label className="block mb-4">
                        Promotion (%)
                        <input
                          type="number"
                          min="0"
                          max="100"
                          className="field-control"
                          value={companyInfo.promoPercent ?? 0}
                          onChange={(e) => handleCompanyChange('promoPercent', Number(e.target.value))}
                        />
                      </label>
                      <details className="mb-4">
                        <summary className="cursor-pointer">Delivery zones and free delivery</summary>
                        <label className="block my-3">
                          Free delivery from (GHS, 0 disables)
                          <input
                            className="field-control"
                            type="number"
                            min="0"
                            step="0.01"
                            value={companyInfo.freeAbove ?? 0}
                            onChange={(e) => handleCompanyChange('freeAbove', Number(e.target.value))}
                          />
                        </label>
                        {(companyInfo.zones || []).map((z, i) => (
                          <div key={i} className="my-3">
                            <label>
                              Area
                              <input
                                className="field-control"
                                value={z.name}
                                onChange={(e) =>
                                  handleCompanyChange(
                                    'zones',
                                    companyInfo.zones.map((a, j) =>
                                      j === i ? { ...a, name: e.target.value } : a,
                                    ),
                                  )
                                }
                              />
                            </label>
                            <label>
                              Fee (GHS)
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                className="field-control"
                                value={z.fee}
                                onChange={(e) =>
                                  handleCompanyChange(
                                    'zones',
                                    companyInfo.zones.map((a, j) =>
                                      j === i ? { ...a, fee: Number(e.target.value) } : a,
                                    ),
                                  )
                                }
                              />
                            </label>
                            <button
                              type="button"
                              className="store-text-link"
                              onClick={() =>
                                handleCompanyChange(
                                  'zones',
                                  companyInfo.zones.filter((a, j) => i !== j),
                                )
                              }
                            >
                              Remove area
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() =>
                            handleCompanyChange('zones', [...(companyInfo.zones || []), { name: '', fee: 0 }])
                          }
                        >
                          Add area
                        </button>
                      </details>
                      <label className="block mb-4">
                        Flat delivery fee (GHS)
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="field-control"
                          value={companyInfo.deliveryFee ?? 0}
                          onChange={(event) => handleCompanyChange('deliveryFee', Number(event.target.value))}
                        />
                      </label>
                      <label className="block mb-4">
                        Member discount (%)
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          className="field-control"
                          value={companyInfo.memberDiscount ?? 0}
                          onChange={(event) =>
                            handleCompanyChange('memberDiscount', Number(event.target.value))
                          }
                        />
                      </label>
                      {['name', 'phone', 'email', 'address', 'days', 'times'].map((field) => (
                        <div key={field} className="mb-3 sm:mb-4">
                          <label
                            htmlFor={'company-' + field}
                            className="mb-2 block text-sm font-semibold text-slate-700"
                          >
                            {field === 'name'
                              ? 'Company name'
                              : field === 'phone'
                                ? 'Phone'
                                : field === 'email'
                                  ? 'Email'
                                  : field === 'address'
                                    ? 'Address'
                                    : field === 'days'
                                      ? 'Opening days'
                                      : 'Opening times'}
                          </label>
                          <input
                            id={'company-' + field}
                            type="text"
                            value={companyInfo[field]}
                            onChange={(e) => handleCompanyChange(field, e.target.value)}
                            className="field-control"
                          />
                        </div>
                      ))}
                      <button onClick={saveCompanyInfo} className="primary-button mt-4 w-full">
                        Save Company Info
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'Analytics Dashboard' && (
                <div>
                  <div className="mb-6">
                    <h1 className="store-section-title">Analytics</h1>
                    <p className="text-sm text-slate-500 mt-2">
                      Monitor order activity and fulfilment history.
                    </p>
                  </div>
                  <div className="grid gap-6 md:grid-cols-3">
                    {[
                      { label: 'Daily Orders', value: dailyOrders },
                      { label: 'Weekly Orders', value: weeklyOrders },
                      { label: 'Low Stock Products', value: lowStockProducts.length },
                    ].map((stat) => (
                      <div key={stat.label} className="rounded-3xl border border-slate-200 bg-slate-50 p-6">
                        <p className="text-xs uppercase tracking-[0.35em] text-slate-500">{stat.label}</p>
                        <p className="mt-4 text-4xl font-serif font-semibold text-slate-950">{stat.value}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                    <h2 className="text-xl font-semibold text-slate-950">Permanent order history</h2>
                    <p className="mt-2 text-sm text-slate-500">
                      Orders are retained for customer support, fulfilment tracking and accurate analytics.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
