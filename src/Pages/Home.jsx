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
          <p className="store-lede">Tell us what you already wear or what you’re shopping for. We’ll help you narrow down the collection.</p>
          <Link to="/contact" className="store-text-link">Get fragrance advice <FiArrowRight aria-hidden="true" /></Link>
        </div>
      </div>
    </section>
  </main>
);

export default Home;
