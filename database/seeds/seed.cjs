const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getSeedTarget } = require("./target.cjs");

// Emulator by default; the shared cloud project only with --cloud.
const { projectId } = getSeedTarget();

const app = initializeApp({ projectId });
const db = getFirestore(app);

// B5: every document has createdAt and updatedAt (server timestamps).
const timestamps = () => ({
  createdAt: FieldValue.serverTimestamp(),
  updatedAt: FieldValue.serverTimestamp()
});

async function seedDatabase() {
  // Users are created by seed-auth.cjs. Pest categories and inventory
  // are created by seed-phase2.cjs. All data below is fictional.
  const records = [
    ["customers", "demo-customer", {
      userUid: "demo-customer-user",
      customerType: "organization",
      displayName: "Example Customer",
      organizationName: "Example Office (Fictional)",
      contactPerson: "Demo Site Contact",
      contactNumber: "0000000000",
      status: "active"
    }],
    ["employees", "demo-employee", {
      userUid: "demo-employee-user",
      employeeCode: "EMP-DEMO-001",
      fullName: "Example Employee",
      specializations: ["cockroaches"],
      status: "active"
    }],
    ["serviceLocations", "demo-location", {
      customerId: "demo-customer",
      name: "Example Office",
      addressLine1: "Fictional Test Address",
      city: "Colombo",
      contactPerson: "Demo Site Contact",
      contactNumber: "0000000000",
      notes: "Fictional location for testing",
      status: "active"
    }],
    // The four service categories (IDs fixed by INTERIM_PLAN §3)
    ["serviceCategories", "pest_control", {
      name: "Pest Control",
      description: "General pest control treatment",
      status: "active"
    }],
    ["serviceCategories", "fumigation", {
      name: "Fumigation",
      description: "Fumigation of buildings, goods or containers",
      status: "active"
    }],
    ["serviceCategories", "disinfection", {
      name: "Disinfection",
      description: "Disinfection and sanitising of premises",
      status: "active"
    }],
    ["serviceCategories", "facility_maintenance", {
      name: "Facility Maintenance",
      description: "Related facility maintenance services",
      status: "active"
    }],
    ["serviceRequests", "demo-request", {
      customerId: "demo-customer",
      locationId: "demo-location",
      serviceCategoryId: "pest_control",
      pestCategoryIds: ["cockroaches"],
      description: "Fictional test request",
      priority: "medium",
      status: "pending"
    }]
  ];

  const batch = db.batch();

  for (const [collection, id, data] of records) {
    // set() without merge replaces the whole document, so old wrong
    // field names (e.g. locationName, isActive) are removed on every run.
    batch.set(db.collection(collection).doc(id), { ...data, ...timestamps() });
  }

  await batch.commit();
  console.log(`Success! ${records.length} fictional Firestore documents created.`);
}

seedDatabase()
  .then(() => process.exit(0))
  .catch(error => {
    console.error(error);
    process.exit(1);
  });