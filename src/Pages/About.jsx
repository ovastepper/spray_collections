import { Link } from 'react-router-dom';
import { FiArrowRight } from 'react-icons/fi';
import storyImage from '../assets/landing/chanel.jpg';

const principles = [
  { title: 'Curated selection', description: 'Fragrances chosen for their character, from light body sprays to concentrated perfume oils.' },
  { title: 'Personal service', description: 'Tell us what you like or where you plan to wear it. We can help you find a scent that suits you.' },
  { title: 'Everyday fragrances', description: 'Options for daily wear, evenings out, and gifts.' },
];

const About = () => (
  <main className="page-shell">
    <div className="content-shell storefront-page">
      <section className="store-story" aria-labelledby="story-title">
        <div>
          <h1 id="story-title" className="store-page-title">Our story</h1>
          <p className="store-lede">Cianelle Luxe is a fragrance shop in Ghana. We bring together everyday sprays, rich perfume oils, and scents for occasions you want to remember.</p>
          <p className="store-lede">Finding a fragrance can be personal. Our collection gives you a place to start, whether you already know the notes you like or are trying something new.</p>
          <Link to="/menu" className="store-text-link mt-4">Browse fragrances <FiArrowRight aria-hidden="true" /></Link>
        </div>
        <figure className="story-photo">
          <img src={storyImage} alt="A fragrance from the Cianelle Luxe collection" />
        </figure>
      </section>
      <div className="story-principles">
        {principles.map(({ title, description }) => (
          <section key={title}>
            <h2>{title}</h2>
            <p className="store-muted">{description}</p>
          </section>
        ))}
      </div>
    </div>
  </main>
);

export default About;
