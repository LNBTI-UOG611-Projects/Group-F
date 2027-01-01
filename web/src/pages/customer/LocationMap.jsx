// Owner: Dulni (Customer). A map (Leaflet + OpenStreetMap) for picking a location.
// Click the map (or "Use my current location") to place the pin.
// Props: latitude, longitude (numbers or null) and onChange(latitude, longitude).
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import Button from "../../components/common/Button";
import "./customer.css";

const COLOMBO = [6.9271, 79.8612]; // where the map starts when no pin is set

// Pin: a circle (no image files needed). Its colours come from the
// .cu-map-pin class in customer.css, so they use the design tokens.
const PIN_STYLE = { radius: 9, weight: 3, fillOpacity: 0.9, className: "cu-map-pin" };

// Rounds to 6 decimals (about 10 cm), enough for an address
const round = (number) => Math.round(number * 1e6) / 1e6;

function LocationMap({ latitude, longitude, onChange }) {
  const mapElementRef = useRef(null); // the <div> the map is drawn in
  const mapRef = useRef(null); // the Leaflet map object
  const pinRef = useRef(null); // the pin on the map
  const onChangeRef = useRef(onChange); // latest onChange, for the click handler
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState("");

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Create the map once when the component appears, remove it when it goes
  useEffect(() => {
    const map = L.map(mapElementRef.current).setView(COLOMBO, 12);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    map.on("click", (event) => {
      onChangeRef.current(round(event.latlng.lat), round(event.latlng.lng));
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      pinRef.current = null;
    };
  }, []);

  // Move (or add, or remove) the pin when the latitude/longitude change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (latitude == null || longitude == null) {
      pinRef.current?.remove();
      pinRef.current = null;
      return;
    }

    const position = [latitude, longitude];
    if (pinRef.current) {
      pinRef.current.setLatLng(position);
      // e.g. after "Use my current location": follow the pin if it left the view
      if (!map.getBounds().contains(position)) map.panTo(position);
    } else {
      pinRef.current = L.circleMarker(position, PIN_STYLE).addTo(map);
      map.setView(position, Math.max(map.getZoom(), 16)); // zoom in on the first pin
    }
  }, [latitude, longitude]);

  // Ask the browser for the device's position (the user must allow it)
  function locateMe() {
    if (!navigator.geolocation) {
      setLocateError("This browser can't find your location. Click the map instead.");
      return;
    }
    setLocating(true);
    setLocateError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        onChangeRef.current(round(position.coords.latitude), round(position.coords.longitude));
      },
      () => {
        setLocating(false);
        setLocateError("Couldn't get your location. Click the map instead.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  return (
    <div className="cu-map-field">
      <span className="cu-label">Location on map</span>
      <p className="text-muted cu-map-help">
        Click the map to place the pin on the exact building. Optional, but it helps our team find you.
      </p>
      <div ref={mapElementRef} className="cu-map" role="application" aria-label="Map: click to place the pin" />
      <div className="cu-map-actions">
        <Button variant="secondary" small onClick={locateMe} disabled={locating}>
          {locating ? "Finding you..." : "Use my current location"}
        </Button>
        {latitude != null && (
          <>
            <span className="text-muted">
              Pin: {latitude}, {longitude}
            </span>
            <Button variant="ghost" small onClick={() => onChangeRef.current(null, null)}>
              Remove pin
            </Button>
          </>
        )}
      </div>
      {locateError && <p className="cu-map-error">{locateError}</p>}
    </div>
  );
}

export default LocationMap;
