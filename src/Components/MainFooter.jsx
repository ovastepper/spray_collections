import { Link } from 'react-router-dom';
import { FiArrowUpRight } from 'react-icons/fi';

const MainFooter = () => (
  <footer className="store-footer">
    <div className="content-shell">
      <div className="footer-content">
        <div>
          <Link className="store-wordmark" to="/">
            Cianelle <span>Luxe</span>
          </Link>
          <p className="store-muted">Fragrances curated in Ghana.</p>
        </div>
        <nav aria-label="Footer shopping links">
          <h2>Browse</h2>
          <Link to="/menu">Shop all</Link>
          <Link to="/finder">Scent finder</Link>
          <Link to="/menu?view=saved">Saved fragrances</Link>
          <Link to="/about">Our story</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/track">Track order</Link>
          <Link to="/store-guide">Delivery and privacy</Link>
          <Link to="/dashboard">My account</Link>
        </nav>
        <div>
          <h2>Get in touch</h2>
          <a href="https://wa.me/233247283407" target="_blank" rel="noreferrer">
            WhatsApp <FiArrowUpRight aria-hidden="true" />
          </a>
          <a href="https://instagram.com/Sheis_cianelle" target="_blank" rel="noreferrer">
            Instagram <FiArrowUpRight aria-hidden="true" />
          </a>
          <p className="store-muted">
            Monday–Saturday, 8am–6pm GMT
            <br />
            Sunday, 12pm–6pm GMT
          </p>
        </div>
      </div>
      <p className="footer-legal">© {new Date().getFullYear()} Cianelle Luxe Fragrances</p>
    </div>
  </footer>
);

export default MainFooter;
