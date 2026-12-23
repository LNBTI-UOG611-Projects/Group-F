// A tiny in-memory stand-in for Firebase, used ONLY by the automatic tests.
// It replaces the real login check and the database calls, so the tests need no
// internet, no Firebase project and no keys. Nothing here is used by the real server.
import { auth, db } from "../src/config/firebaseAdmin.js";

// One test account per situation. The "token" a test sends is simply the uid.
export const TEST_USERS = {
  main_admin: { role: "main_admin", status: "active" },
  sub_admin: { role: "sub_admin", status: "active" },
  employee: { role: "employee", status: "active", employeeId: "e1" },
  customer: { role: "customer", status: "active", customerId: "c1" },
  // special cases
  archived_customer: { role: "customer", status: "archived", customerId: "c2" },
  staff_without_code: { role: "sub_admin", status: "active", noTwoFactor: true },
};

const emptyQuery = () => ({ empty: true, size: 0, docs: [], forEach() {} });
const missingDoc = (id) => ({ id, exists: false, data: () => undefined, get: () => undefined });

function docSnapshot(id, data) {
  return { id, exists: true, data: () => data, get: (field) => data?.[field] };
}

class FakeDocRef {
  constructor(collectionName, id) {
    this.collectionName = collectionName;
    this.id = id;
  }
  async get() {
    if (this.collectionName === "users" && TEST_USERS[this.id]) {
      const { noTwoFactor, ...profile } = TEST_USERS[this.id];
      void noTwoFactor;
      return docSnapshot(this.id, profile);
    }
    if (this.collectionName === "twoFactorSessions") {
      const uid = this.id.slice(0, this.id.lastIndexOf("_")); // ids look like {uid}_{authTime}
      const user = TEST_USERS[uid];
      if (user && !user.noTwoFactor) {
        return docSnapshot(this.id, { expiresAt: { toMillis: () => Date.now() + 3600_000 } });
      }
    }
    return missingDoc(this.id);
  }
  async set() {}
  async update() {}
  async create() {}
  async delete() {}
  collection(name) {
    return new FakeCollection(`${this.collectionName}/${this.id}/${name}`);
  }
}

// Any query method we did not write (where, orderBy, limit ...) just returns the same object.
class FakeCollection {
  constructor(name) {
    this.collectionName = name;
    return new Proxy(this, {
      get(target, prop, receiver) {
        if (prop in target || typeof prop === "symbol" || prop === "then") {
          return Reflect.get(target, prop, receiver);
        }
        return () => receiver;
      },
    });
  }
  doc(id = "auto-id") {
    return new FakeDocRef(this.collectionName, id);
  }
  async add() {
    return new FakeDocRef(this.collectionName, "new-id");
  }
  async get() {
    return emptyQuery();
  }
  async count() {
    return { data: () => ({ count: 0 }) };
  }
}

export function installFirebaseFake() {
  auth.verifyIdToken = async (token) => {
    if (!TEST_USERS[token]) {
      throw Object.assign(new Error("Invalid token"), { code: "auth/argument-error" });
    }
    return { uid: token, email: `${token}@test.example`, auth_time: 1000 };
  };

  // Block every other Firebase Auth call, so a test can never reach the internet
  for (const name of [
    "createUser", "getUser", "getUserByEmail", "updateUser", "deleteUser",
    "setCustomUserClaims", "revokeRefreshTokens", "generatePasswordResetLink",
  ]) {
    auth[name] = async () => {
      throw Object.assign(new Error("Firebase Auth is not available in tests"), {
        code: "auth/internal-error",
      });
    };
  }

  db.collection = (name) => new FakeCollection(name);
  db.doc = (path) => {
    const [collectionName, id] = path.split("/");
    return new FakeDocRef(collectionName, id);
  };
  const tx = {
    get: async (ref) => ref.get(),
    set: () => tx,
    update: () => tx,
    create: () => tx,
    delete: () => tx,
  };
  db.runTransaction = async (fn) => fn(tx);
  const batch = { set: () => batch, update: () => batch, create: () => batch, delete: () => batch, commit: async () => [] };
  db.batch = () => batch;
  db.getAll = async () => [];
}
