import { useState } from 'react';
import { Link } from 'react-router-dom';
import { families, occasions, strengths, adviceUrl, matchesScent } from '../data/discovery';
import { useCart } from '../context/CartContext';
import image from '../assets/landing/lattafa-asad.jpg';
import ProductCard from '../Components/ProductCard';
const steps = [
  ['scent', 'What do you like to smell?', families],
  ['occasion', 'When will you wear it?', occasions],
  ['strength', 'How noticeable should it be?', strengths],
  ['limit', 'What’s your budget in GHS?', []],
];
export default function Finder() {
  const [step, setStep] = useState(0),
    [answers, setAnswers] = useState({});
  const { products, companyInfo, addToCart, catalogReady, backendError } = useCart();
  const [key, title, choices] = steps[step] || [];
  const { scent, occasion, strength, limit } = answers;
  const results = products.filter(
    (p) =>
      p.available &&
      (!limit || p.price <= +limit) &&
      matchesScent(p, scent) &&
      (!occasion || occasion === p.occasion) &&
      (!strength || strength === p.strength),
  );
  const update = (value) => setAnswers({ ...answers, [key]: value });
  const preferences = [scent, occasion, strength, limit && 'Up to GHS ' + limit].filter(Boolean);
  return (
    <main className="content-shell storefront-page">
      {key ? (
        <section className="quiet-shop finder">
          <img alt="" src={image} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setStep(step + 1);
            }}
          >
            <p className="store-kicker">Scent finder · {step + 1} of 4</p>
            <progress value={step + 1} max={4} aria-label="Progress" />
            <h1 className="store-section-title">{title}</h1>
            {choices.length ? (
              <div className="choices">
                {choices.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="secondary-button"
                    aria-pressed={answers[key] === c}
                    onClick={() => update(answers[key] === c ? '' : c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
            ) : (
              <input
                className="field-control"
                aria-label="Maximum budget"
                placeholder="No limit"
                type="number"
                min="0"
                step="0.01"
                value={limit || ''}
                onChange={(e) => update(e.target.value)}
              />
            )}
            <div className="flex items-center justify-between gap-3">
              {step ? (
                <button type="button" className="store-text-link" onClick={() => setStep(step - 1)}>
                  Back
                </button>
              ) : (
                <Link to="/menu" className="store-text-link">
                  Shop all
                </Link>
              )}
              <button className="primary-button">
                {step === 3 ? 'See my matches' : answers[key] ? 'Continue' : 'Skip'}
              </button>
            </div>
          </form>
        </section>
      ) : (
        <>
          <h1 className="store-section-title">
            {!catalogReady && !backendError
              ? 'Finding matches…'
              : results.length
                ? 'Your fragrance matches'
                : 'Let us help you choose'}
          </h1>
          <p className="store-lede">{preferences.join(' · ')}</p>
          {!results.length && (
            <p className="store-lede">
              No exact match is listed. Share your preferences with the store for a personal recommendation.
            </p>
          )}
          <div className="flex flex-wrap gap-5 my-6">
            <a className="primary-button" href={adviceUrl(companyInfo, preferences)}>
              Ask on WhatsApp
            </a>
            <button className="store-text-link" onClick={() => setStep(0)}>
              Edit preferences
            </button>
          </div>
          <div className="product-grid">
            {results.map((p) => (
              <ProductCard key={p.id} product={p} onAddToCart={addToCart} />
            ))}
          </div>
        </>
      )}
    </main>
  );
}
