
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ImagePlus,
  ShieldAlert,
  UploadCloud
} from 'lucide-react';

import { api, apiUpload } from '../api.js';
import { PageHeader, Panel } from '../components/UI.jsx';

export default function ScannerPage() {
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState('Fruits');
  const [photo, setPhoto] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Create a preview URL for the selected photo
  const preview = useMemo(() => {
    return photo ? URL.createObjectURL(photo) : '';
  }, [photo]);

  // Release the old preview URL when the photo changes
  useEffect(() => {
    return () => {
      if (preview) {
        URL.revokeObjectURL(preview);
      }
    };
  }, [preview]);

  // Load food categories
  useEffect(() => {
    api('/api/food/categories')
      .then(data => {
        setCategories(data.categories || []);
      })
      .catch(err => {
        setError(err.message || 'Unable to load food categories.');
      });
  }, []);

  // Analyze uploaded food photo
  async function analyze(event) {
    event.preventDefault();

    setError('');
    setResult(null);

    if (!photo) {
      setError('Choose or capture a photo of the food item first.');
      return;
    }

    if (photo.size > 8 * 1024 * 1024) {
      setError('Choose an image smaller than 8 MB.');
      return;
    }

    const form = new FormData();
    form.append('category', category);
    form.append('image', photo);

    setBusy(true);

    try {
      const response = await apiUpload(
        '/api/ai/analyze-freshness',
        form
      );

      setResult(response.analysis);
    } catch (err) {
      setError(
        err.message || 'The image could not be analyzed.'
      );
    } finally {
      setBusy(false);
    }
  }

  // Handle photo selection
  function handlePhotoChange(event) {
    const selectedPhoto = event.target.files?.[0] || null;

    setPhoto(selectedPhoto);
    setResult(null);
    setError('');
  }

  return (
    <>
      <PageHeader
        eyebrow="LIMITED VISUAL OBSERVATIONS"
        title="Food photo scan"
        subtitle="Choose Fruits for an experimental image match. Use a single well-lit fruit on a plain background."
      />

      <div className="ai-workspace-grid">

        <Panel
          title="Choose an actual food photo"
          subtitle="Supports apple, banana, grape, guava, jujube, orange, pomegranate and strawberry. Other fruits may be misidentified."
        >
          <form className="scanner-form" onSubmit={analyze}>

            <label>
              Food category

              <select
                value={category}
                onChange={event => setCategory(event.target.value)}
              >
                {categories.map(item => (
                  <option key={item.id} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            <label
              className={`scanner-drop${preview ? ' has-image' : ''}`}
              htmlFor="food-photo-input"
            >
              {preview ? (
                <img
                  src={preview}
                  alt="Selected food photograph"
                />
              ) : (
                <span className="scanner-placeholder">
                  <ImagePlus size={27} />

                  <strong>Choose a clear photo</strong>

                  <small>
                    JPEG, PNG or WebP · max 8 MB · at least 80 × 80 px
                  </small>
                </span>
              )}

              <input
                id="food-photo-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={handlePhotoChange}
              />
            </label>

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <div className="scanner-actions">

              <button
                className="button button-secondary"
                type="button"
                onClick={() =>
                  document.getElementById('food-photo-input')?.click()
                }
              >
                <Camera size={16} />
                Take / choose photo
              </button>

              <button
                className="button button-primary"
                type="submit"
                disabled={busy || !photo}
              >
                {busy ? (
                  <>
                    <span className="spinner" />
                    Analyzing…
                  </>
                ) : (
                  <>
                    <UploadCloud size={16} />
                    Review visible cues
                  </>
                )}
              </button>

            </div>

            <p className="muted-copy">
              The photo is stored in your account's image history.
              A later scan creates a separate history record.
            </p>

          </form>
        </Panel>

        <Panel
          title="What this scan can—and cannot—say"
          subtitle="Pixels are observations, not a spoilage verdict."
        >
          <div className="scanner-explainer">

            <div>
              <span>
                <Check size={15} />
              </span>

              <div>
                <strong>
                  Possible for selected fruits or vegetables
                </strong>

                <p>
                  A centered image crop reports broad brown/orange
                  and pale pixel proportions using simple HSV thresholds.
                </p>
              </div>
            </div>

            <div>
              <span>
                <AlertTriangle size={15} />
              </span>

              <div>
                <strong>
                  No species recognition or calibrated model
                </strong>

                <p>
                  Lighting, variety, packaging and background can
                  change the result. Other categories receive no
                  category-specific visual cue.
                </p>
              </div>
            </div>

            <div>
              <span>
                <ShieldAlert size={15} />
              </span>

              <div>
                <strong>Never a food-safety test</strong>

                <p>
                  A photo cannot detect microbes, recall handling
                  history, or determine whether food is safe to eat.
                </p>
              </div>
            </div>

          </div>
        </Panel>

      </div>

      {result && (
        <Panel
          title="Saved image observation"
          subtitle="Low-confidence computer-vision cue only; do not use this result to make a safety decision."
        >
          <div className="scanner-result">

            <span className="status-badge status-unknown">
              Low confidence · {result.category}
            </span>

            <h2>
              {result.visible_cue?.replaceAll('_', ' ') ||
                'No category-specific cue assessed'}
            </h2>

            <p>{result.disclaimer}</p>

            {/* Show the exact photo selected by the user */}
            {preview && (
              <img
                className="scanner-result-image"
                src={preview}
                alt="Analyzed uploaded food"
              />
            )}

          </div>

          {result.visible_cue_details?.length ? (
            <ul className="cue-detail-list">
              {result.visible_cue_details.map((detail, index) => (
                <li key={`${index}-${detail}`}>
                  {detail}
                </li>
              ))}
            </ul>
          ) : null}

        </Panel>
      )}

    </>
  );
}
