import { Link } from 'react-router-dom';
import { FiArrowUpRight } from 'react-icons/fi';
import { categoryFolders } from '../data/productData';
import { families } from '../data/discovery';
import spray from '../assets/categories/Category1/Asad_spray.jpg';
import oil from '../assets/categories/Category2/Afro_Fac.jpg';
import lasting from '../assets/categories/Category3/212_Vip_Men_Black_Masculino.jpg';
import everyday from '../assets/categories/Category4/Imagination_Perfume.jpg';
const photography = [spray, oil, lasting, everyday];

export default function CategoryHighlights() {
  return (
    <section className="content-shell collection-index" aria-labelledby="collection-title">
      <div className="shop-heading">
        <h2 id="collection-title" className="store-section-title">
          Shop by collection
        </h2>
        <Link className="store-text-link" to="/menu">
          Shop all <FiArrowUpRight />
        </Link>
      </div>
      <ul className="collection-gallery">
        {categoryFolders.map((c, i) => (
          <li key={c.slug}>
            <Link to={'/menu?collection=' + c.slug}>
              <div>
                <img alt="" loading="lazy" src={photography[i]} />
              </div>
              <span>
                {c.name}
                <FiArrowUpRight />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="scent-library">
        <div>
          <p className="store-kicker">Scent families</p>
          <h2 className="store-section-title">What draws you in?</h2>
        </div>
        <div>
          {families.map((family, i) => (
            <Link key={family} to={'/menu?scent=' + family}>
              <span
                style={{
                  backgroundColor: ['#d9a49d', '#a8af70', '#976d47', '#e1b577', '#b56639', '#79a3a5'][i],
                }}
              />
              {family}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
