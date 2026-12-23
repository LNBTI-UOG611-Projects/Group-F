// Owner: Sunera (Sub Admin). A tiny in-memory Firestore for tests, so they run
// without the cloud database. It only supports what the Sub Admin services use:
//   db.collection(name).doc(id).get()      db.collection(name).doc()  (new id)
//   db.collection(name).where(field, "==", value).get()
//   db.collection(name).get()
//   db.runTransaction(fn) with transaction.get / set / update
import { FieldValue, Timestamp } from "firebase-admin/firestore";

// data = { collectionName: { docId: { ...fields } } }
export function createFakeDb(data = {}) {
  let nextId = 1;

  // serverTimestamp() is a placeholder in real Firestore; here it becomes "now"
  const SERVER_TIME = FieldValue.serverTimestamp();
  function resolve(fields) {
    const result = {};
    for (const [key, value] of Object.entries(fields)) {
      result[key] = value?.isEqual?.(SERVER_TIME) ? Timestamp.now() : value;
    }
    return result;
  }

  function snapshot(collection, id) {
    const fields = data[collection]?.[id];
    return { id, exists: fields !== undefined, data: () => (fields ? { ...fields } : undefined) };
  }

  function docRef(collection, givenId) {
    const id = givenId ?? `fake${nextId++}`;
    return { collection, id, get: async () => snapshot(collection, id) };
  }

  function query(collection, field, value) {
    return {
      get: async () => ({
        docs: Object.entries(data[collection] || {})
          .filter(([, fields]) => field === undefined || fields[field] === value)
          .map(([id]) => snapshot(collection, id)),
      }),
    };
  }

  return {
    data, // the tests read this to see what was saved
    collection: (name) => ({
      doc: (id) => docRef(name, id),
      where: (field, op, value) => query(name, field, value),
      get: () => query(name).get(),
    }),
    async runTransaction(fn) {
      return fn({
        get: (refOrQuery) => refOrQuery.get(),
        set: (ref, fields) => {
          (data[ref.collection] ??= {})[ref.id] = resolve(fields);
        },
        update: (ref, fields) => {
          Object.assign(data[ref.collection][ref.id], resolve(fields));
        },
      });
    },
  };
}
