// Decides WHERE the seed scripts write:
//   - default: the local Firebase emulator (same safety check as before)
//   - with --cloud: the shared cloud project pci-colombo-team-f
// Every seed script calls getSeedTarget() BEFORE it connects to Firebase,
// so nobody can write to the shared database by accident.
const fs = require("fs");
const path = require("path");

const CLOUD_PROJECT_ID = "pci-colombo-team-f";

function getSeedTarget({ needsAuth = false } = {}) {
  // Read the project ID from .firebaserc in the repo root.
  const configPath = path.resolve(__dirname, "../../.firebaserc");
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const projectId = config?.projects?.default;

  if (!projectId) {
    console.error("STOP: Firebase project ID not found in .firebaserc");
    process.exit(1);
  }

  const cloud = process.argv.includes("--cloud");

  if (cloud) {
    // 1. Emulator variables must not be set, otherwise firebase-admin
    //    would write to the emulator while we think it's the cloud.
    if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
      console.error("STOP: --cloud was given, but emulator variables are set.");
      console.error("Open a NEW terminal (without the emulator variables) and try again.");
      process.exit(1);
    }

    // 2. Only our own team project may be seeded.
    if (projectId !== CLOUD_PROJECT_ID) {
      console.error(`STOP: --cloud only works for ${CLOUD_PROJECT_ID}, not ${projectId}.`);
      process.exit(1);
    }

    // 3. The service account key must exist. firebase-admin reads it
    //    from GOOGLE_APPLICATION_CREDENTIALS automatically.
    const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    if (!keyPath || !fs.existsSync(keyPath)) {
      console.error("STOP: Set GOOGLE_APPLICATION_CREDENTIALS to the path of serviceAccountKey.json.");
      process.exit(1);
    }

    console.log(`CLOUD MODE: writing to the shared project ${projectId}`);
  } else {
    // Default: emulator only (the original safety check).
    const firestoreOk = process.env.FIRESTORE_EMULATOR_HOST === "127.0.0.1:8080";
    const authOk = process.env.FIREBASE_AUTH_EMULATOR_HOST === "127.0.0.1:9099";

    if (!firestoreOk || (needsAuth && !authOk)) {
      console.error("STOP: The Firebase emulator is not configured.");
      console.error("To seed the shared cloud project instead, add --cloud.");
      process.exit(1);
    }

    console.log("EMULATOR MODE: writing to the local emulator");
  }

  return { projectId, cloud };
}

module.exports = { getSeedTarget };
