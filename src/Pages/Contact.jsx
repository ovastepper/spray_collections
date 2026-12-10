import { FiArrowUpRight, FiInstagram, FiMapPin, FiMessageCircle } from 'react-icons/fi';

const channels = [
  { icon: FiMessageCircle, label: 'WhatsApp', value: '024 728 3407', note: 'Fragrance advice and order questions', href: 'https://wa.me/233247283407' },
  { icon: FiInstagram, label: 'Instagram', value: '@Sheis_cianelle', note: 'New fragrances and shop updates', href: 'https://instagram.com/Sheis_cianelle' },
  { icon: FiMapPin, label: 'Visit the shop', value: 'Kwadaso, Kumasi', note: 'Monday–Saturday, 8am–6pm GMT' },
];

const Contact = () => (
  <main className="page-shell">
    <div className="content-shell storefront-page store-contact">
      <header className="store-page-heading">
        <h1 className="store-page-title">Contact</h1>
        <p className="store-lede">Ask about a fragrance, an order, or a visit to the shop.</p>
        <p className="store-lede">For a recommendation, send the name of a scent you already enjoy and your preferred budget.</p>
      </header>
      <ul className="contact-list" aria-label="Contact options">
        {channels.map(({ icon: Icon, label, value, note, href }) => {
          const content = (
            <>
              <Icon aria-hidden="true" />
              <span>
                <span className="store-muted">{label}</span>
                <strong>{value}</strong>
                <small>{note}</small>
              </span>
              {href && <FiArrowUpRight aria-hidden="true" />}
            </>
          );
          return <li key={label}>{href
            ? <a href={href} target="_blank" rel="noreferrer" className="contact-row">{content}</a>
            : <div className="contact-row">{content}</div>}</li>;
        })}
      </ul>
    </div>
  </main>
);

export default Contact;
