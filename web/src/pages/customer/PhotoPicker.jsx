// Owner: Dulni (Customer). "Photos of the problem" in the request form (optional, up to 3).
// Shows the photos already saved (when editing) and the new ones chosen now.
// Props:
//   newFiles, onNewFilesChange(files)  - photos chosen now (uploaded when the form is saved)
//   savedPhotos [{ id, url }], onDeleteSaved(photoId) - photos already on the request
import { useEffect, useMemo, useRef, useState } from "react";
import Button from "../../components/common/Button";
import { MAX_PHOTOS } from "./photoApi";
import "./customer.css";

function PhotoPicker({ newFiles, onNewFilesChange, savedPhotos = [], onDeleteSaved }) {
  const fileInputRef = useRef(null);
  const [notice, setNotice] = useState("");

  // Temporary addresses to preview the new files; freed when they change
  const previews = useMemo(() => newFiles.map((file) => URL.createObjectURL(file)), [newFiles]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  const spaceLeft = MAX_PHOTOS - savedPhotos.length - newFiles.length;

  function handleFilesChosen(event) {
    const chosen = Array.from(event.target.files || []);
    event.target.value = ""; // so the same file can be chosen again later
    if (chosen.length > spaceLeft) {
      setNotice(`You can add up to ${MAX_PHOTOS} photos. Only the first ${Math.max(spaceLeft, 0)} were added.`);
    } else {
      setNotice("");
    }
    onNewFilesChange([...newFiles, ...chosen.slice(0, Math.max(spaceLeft, 0))]);
  }

  function removeNewFile(index) {
    onNewFilesChange(newFiles.filter((_, i) => i !== index));
    setNotice("");
  }

  return (
    <div className="cu-photo-field">
      <span className="cu-label">Photos of the problem (optional, up to {MAX_PHOTOS})</span>

      <div className="cu-photo-list">
        {savedPhotos.map((photo) => (
          <figure className="cu-photo" key={photo.id}>
            <img src={photo.url} alt="Saved photo of the problem" />
            <Button variant="ghost" small onClick={() => onDeleteSaved(photo.id)}>Delete</Button>
          </figure>
        ))}
        {previews.map((url, index) => (
          <figure className="cu-photo" key={url}>
            <img src={url} alt={`New photo ${index + 1}`} />
            <Button variant="ghost" small onClick={() => removeNewFile(index)}>Remove</Button>
          </figure>
        ))}
      </div>

      {spaceLeft > 0 && (
        <div>
          {/* The real file input is hidden; the button opens it */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            hidden
            onChange={handleFilesChosen}
          />
          <Button variant="secondary" small onClick={() => fileInputRef.current.click()}>
            + Add photos
          </Button>
        </div>
      )}
      {notice && <p className="text-muted cu-photo-notice">{notice}</p>}
    </div>
  );
}

export default PhotoPicker;
