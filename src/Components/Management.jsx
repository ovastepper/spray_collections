import { families, occasions, strengths } from '../data/discovery';
import { useEffect, useState } from 'react';
import { request } from '../Services/client';
import { categoryFolders } from '../data/productData';
import { useCart } from '../context/CartContext';

async function photo(file) {
  if (file.size > 2400000 || !['image/jpeg', 'image/webp', 'image/png'].includes(file.type))
    throw Error('Use JPEG, WebP or PNG photos up to 2.4 MB each.');
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(Error('Could not read the photo.'));
    reader.readAsDataURL(file);
  });
  return (await request('/admin/images', { photo: data })).id;
}
export function Editor({ product = {}, done }) {
  const { refresh } = useCart();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState([]);
  useEffect(() => () => preview.forEach((url) => URL.revokeObjectURL(url)), [preview]);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    const fields = new FormData(e.currentTarget);
    try {
      const photos = fields.getAll('photos').filter((f) => f.size);
      if (photos.length > 5) throw Error('Choose up to five photos.');
      const category = categoryFolders.find((c) => c.slug === fields.get('slug'));
      const changes = {
        name: fields.get('name'),
        size: fields.get('size'),
        description: fields.get('description'),
        notes: fields.get('notes'),
        ...Object.fromEntries(
          ['family', 'occasion', 'strength', 'longevity', 'topNotes', 'heartNotes', 'baseNotes'].map((k) => [
            k,
            fields.get(k) || '',
          ]),
        ),
        category: category.name,
        slug: category.slug,
        memberPreview: fields.has('memberPreview'),
      };
      if (!product.id)
        Object.assign(changes, {
          price: Number(fields.get('price')),
          stock: Number(fields.get('stock')),
          lowStockThreshold: 3,
        });
      if (photos.length) {
        changes.images = [];
        for (const file of photos) {
          setMsg('Optimising photo ' + (changes.images.length + 1) + ' of ' + photos.length);
          changes.images.push(await photo(file));
        }
      }
      await request('/admin/products/' + (product.id ? 'update' : 'create'), {
        changes,
        productId: product.id,
      });
      refresh();
      done();
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="order-delivery-form max-w-xl">
      <h1 className="store-section-title">{product.id ? 'Edit fragrance' : 'Add a fragrance'}</h1>
      <p className="store-muted">
        Create a separate listing for each bottle size to manage price and stock independently.
      </p>
      <label>
        Fragrance name
        <input className="field-control" name="name" defaultValue={product.name} required maxLength="200" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          Collection
          <select name="slug" className="field-control" defaultValue={product.slug}>
            {categoryFolders.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Bottle size
          <input name="size" className="field-control" placeholder="50 ml" defaultValue={product.size} />
        </label>
        {!product.id && (
          <>
            <label>
              Price (GHS)
              <input name="price" type="number" className="field-control" min="0.01" step="0.01" required />
            </label>
            <label>
              Units in stock
              <input name="stock" type="number" className="field-control" min="0" step="1" required />
            </label>
          </>
        )}
      </div>
      <label>
        Scent notes
        <input
          name="notes"
          className="field-control"
          defaultValue={product.notes}
          placeholder="Bergamot, jasmine, cedar"
        />
      </label>
      <details className="profile-fields">
        <summary>Fragrance profile and finder</summary>
        <p className="store-muted">Use confirmed details only. Leave unknown attributes blank.</p>
        {[
          ['family', 'Scent family', families],
          ['occasion', 'Occasion', occasions],
          ['strength', 'Intensity', strengths],
        ].map(([field, label, options]) => (
          <label key={field}>
            {label}
            <select className="field-control" name={field} defaultValue={product[field] || ''}>
              <option value="">Unspecified</option>
              {options.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
        ))}
        {[
          ['longevity', 'Longevity'],
          ['topNotes', 'Top notes'],
          ['heartNotes', 'Heart notes'],
          ['baseNotes', 'Base notes'],
        ].map(([field, label]) => (
          <label key={field}>
            {label}
            <input className="field-control" name={field} defaultValue={product[field]} maxLength="250" />
          </label>
        ))}
      </details>
      <label>
        Description
        <textarea
          className="field-control"
          name="description"
          defaultValue={product.description}
          maxLength="2000"
          required
        />
      </label>
      <label>
        {product.id ? 'Replace photos (optional)' : 'Product photos'}
        <input
          type="file"
          name="photos"
          className="field-control"
          accept="image/jpeg,image/png,image/webp"
          multiple
          required={!product.id}
          onChange={(e) => setPreview([...e.target.files].slice(0, 5).map((f) => URL.createObjectURL(f)))}
        />
      </label>
      <small>Up to five images, 2.4 MB each. The first is the cover.</small>
      <div className="flex gap-2 flex-wrap">
        {(preview.length ? preview : product.image ? [product.image] : []).map((src) => (
          <img className="w-20 h-24 object-contain" key={src} src={src} alt="Photo preview" />
        ))}
      </div>
      <label>
        <input name="memberPreview" type="checkbox" defaultChecked={product.memberPreview} /> Members only
      </label>
      {msg && <p role="status">{msg}</p>}
      <div className="flex flex-wrap gap-3">
        <button className="primary-button" disabled={busy}>
          {busy ? 'Saving…' : product.id ? 'Save fragrance' : 'Publish fragrance'}
        </button>
        <button type="button" disabled={busy} className="secondary-button" onClick={done}>
          Cancel
        </button>
      </div>
    </form>
  );
}
export function Sensitive({ label, path, body, done }) {
  const [open, setOpen] = useState(false),
    [message, setMessage] = useState('');
  if (!open)
    return (
      <button className="secondary-button" onClick={() => setOpen(true)}>
        {label}
      </button>
    );
  return (
    <form
      className="order-delivery-form"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await request(path, { ...body, password: e.currentTarget.password.value });
          setOpen(false);
          done();
        } catch (err) {
          setMessage(err.message);
        }
      }}
    >
      <label>
        Confirm password
        <input
          name="password"
          className="field-control"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      <button className="primary-button">{label}</button>
      <button type="button" onClick={() => setOpen(false)}>
        Cancel
      </button>
      <p role="alert">{message}</p>
    </form>
  );
}
function download(rows, name, keys) {
  const escape = (value) =>
    '"' +
    String(value ?? '')
      .replace(/^\s*[=+@-]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  const csv = [keys, ...rows.map((row) => keys.map((k) => row[k]))]
    .map((row) => row.map(escape).join(','))
    .join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  link.download = name + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export function Exports() {
  const { products, orderHistory } = useCart();
  return (
    <div className="flex gap-3 flex-wrap my-5">
      <button
        className="secondary-button"
        onClick={() => download(products, 'inventory', ['id', 'name', 'size', 'price', 'stock', 'available'])}
      >
        Export inventory
      </button>
      <button
        className="secondary-button"
        onClick={() =>
          download(orderHistory, 'orders', [
            'id',
            'createdAt',
            'method',
            'status',
            'total',
            'paymentStatus',
            'paymentRef',
          ])
        }
      >
        Export orders
      </button>
    </div>
  );
}
export function People() {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [query, setQuery] = useState('');
  const load = () =>
    request('/admin/people')
      .then(setData)
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);
  if (!data) return <p>{error || 'Loading customers…'}</p>;
  return (
    <div className="grid gap-5 break-words">
      <h1 className="store-section-title">Customers and access</h1>
      <input
        type="search"
        className="field-control"
        aria-label="Search customers"
        placeholder="Search by email"
        onChange={(e) => setQuery(e.target.value.toLowerCase())}
      />
      {data.people
        .filter((p) => p.email.includes(query))
        .map((p) => (
          <div key={p._id} className="border-b pb-3 break-all">
            <p>
              {p.firstName} {p.lastName} · {p.role}
            </p>
            <p>{p.email}</p>
            {data.owner && (
              <Sensitive
                label={p.role === 'admin' ? 'Remove admin access' : 'Grant store admin'}
                path="/admin/team"
                body={{ email: p.email, role: p.role === 'admin' ? 'customer' : 'admin' }}
                done={load}
              />
            )}
          </div>
        ))}
      <h2 className="order-subtitle">Recent activity</h2>
      {data.events.map((e) => (
        <p key={e._id} className="text-sm break-all">
          {new Date(e.at).toLocaleString()} · {e.actor}
          <br />
          {e.action.replace('/api/admin/', '')} {e.target}
        </p>
      ))}
    </div>
  );
}
