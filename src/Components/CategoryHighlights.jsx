import { Link } from 'react-router-dom';
import { FiArrowUpRight } from 'react-icons/fi';
import { categoryFolders } from '../data/productData';

const CategoryHighlights = () => (
  <section className="content-shell collection-index" aria-labelledby="collection-title">
    <h2 id="collection-title" className="store-section-title">Shop by collection</h2>
    <ul className="collection-index-grid">
      {categoryFolders.map((category) => (
        <li key={category.slug}>
          <Link to={'/categories/' + category.slug}>
            <span>
              <strong>{category.name}</strong>
              <span className="collection-description">{category.description}</span>
            </span>
            <FiArrowUpRight aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  </section>
);

export default CategoryHighlights;
