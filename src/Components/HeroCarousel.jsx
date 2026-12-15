import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import heroImage from '../assets/landing/elegant-perfume.jpg';

const HeroCarousel = () => (
  <section className="store-hero" aria-labelledby="home-title">
    <img className="hero-photo" src={heroImage} alt="" width="736" height="1104" fetchPriority="high" />
    <div className="content-shell">
      <div className="hero-text">
        <p className="store-kicker">Cianelle Luxe Fragrances</p>
        <h1 id="home-title">
          Find your
          <br className="hero-break" /> signature scent.
        </h1>
        <p className="store-lede">
          Discover perfume oils, body sprays, and lasting fragrances curated in Ghana.
        </p>
        <div className="hero-links">
          <Link to="/menu" className="primary-button">
            Shop the collection <FiArrowRight aria-hidden="true" />
          </Link>
          <Link className="store-text-link" to="/finder">
            Scent finder
          </Link>
        </div>
      </div>
    </div>
  </section>
);

export default HeroCarousel;
