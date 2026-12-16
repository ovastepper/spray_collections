import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import HeroCarousel from '../Components/HeroCarousel';
import CategoryHighlights from '../Components/CategoryHighlights';
import FeaturedProducts from '../Components/FeaturedProducts';
import storyImage from '../assets/landing/chanel.jpg';

const Home = () => (
  <main className="page-shell">
    <HeroCarousel />
    <CategoryHighlights />
    <FeaturedProducts />
    <section className="store-band">
      <div className="content-shell story-strip">
        <img src={storyImage} alt="A fragrance from the Cianelle Luxe collection" loading="lazy" />
        <div>
          <h2 className="store-section-title">Need help choosing a scent?</h2>
          <p className="store-lede">
            Answer four short questions about notes, occasion, intensity and budget.
          </p>
          <Link to="/contact" className="store-text-link">
            Get fragrance advice <FiArrowRight aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
    <div className="content-shell reassurance">
      <Link to="/store-guide">Free pickup</Link>
      <Link to="/store-guide">Pay on receipt</Link>
      <Link to="/track">Track as a guest</Link>
    </div>
  </main>
);

export default Home;
