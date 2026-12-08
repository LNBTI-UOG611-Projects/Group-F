import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";

// These values come from web/.env (never committed to Git)
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
};

// Stop early with a clear message if web/.env is missing
if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
  throw new Error(
    "Firebase config is missing. Copy web/.env.example to web/.env and fill in the VITE_FIREBASE_* values."
  );
}

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// Default: the shared cloud project (pci-colombo-team-f).
// Only set VITE_USE_FIREBASE_EMULATOR=true to test with the local emulator.
const useEmulator = import.meta.env.VITE_USE_FIREBASE_EMULATOR === "true";

if (useEmulator) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099");
}

// Shows in the browser console (F12) which Firebase we are using
if (import.meta.env.DEV) {
  console.info(
    `Firebase Auth: ${useEmulator ? "local emulator" : `cloud project ${firebaseConfig.projectId}`}`
  );
}

export { auth };