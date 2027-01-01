// Owner: Dulni (Customer). Pop-up that shows the photos of one request.
// Usage: <PhotoViewer requestId="..." onClose={() => ...} />
import { useEffect, useState } from "react";
import Button from "../../components/common/Button";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorMessage from "../../components/common/ErrorMessage";
import { listPhotos, loadPhotoUrl } from "./photoApi";
import "./customer.css";

function PhotoViewer({ requestId, onClose }) {
  const [urls, setUrls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Load the photos when the pop-up opens; free them when it closes
  useEffect(() => {
    let ignore = false;
    let loaded = [];

    listPhotos(requestId)
      .then((photos) => Promise.all(photos.map((photo) => loadPhotoUrl(requestId, photo.id))))
      .then((photoUrls) => {
        loaded = photoUrls;
        if (!ignore) setUrls(photoUrls);
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
      loaded.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [requestId]);

  // Close with the Escape key
  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <div className="cu-modal-backdrop" onClick={onClose}>
      <div
        className="cu-modal cu-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cu-photos-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="cu-photos-title" className="cu-modal-title">Photos of the problem</h2>
        {loading && <LoadingSpinner text="Loading photos..." />}
        <ErrorMessage message={error} />
        <div className="cu-photo-gallery">
          {urls.map((url, index) => (
            <img key={url} src={url} alt={`Photo ${index + 1} of the problem`} />
          ))}
        </div>
        <div className="cu-form-actions">
          <Button onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
}

export default PhotoViewer;
