// A very small in-memory database for tests: just enough of Firestore (collection, doc, get,
// where "==", set, update and runTransaction) to test services. Not used by the server.
import { FieldValue, Timestamp } from "firebase-admin/firestore";

export const ts = (iso) => {
  const date = new Date(iso);
  return { toMillis: () => date.getTime(), toDate: () => date };
};

export function createMemoryDb(data) {
  // FieldValue.serverTimestamp() becomes a time that goes up by one second at each save,
  // so "newest first" can be tested. A Firestore Timestamp is kept as it is.
  let tick = 0;
  const serverTime = FieldValue.serverTimestamp();
  const fix = (value) =>
    Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        item && typeof item === "object" && !(item instanceof Timestamp) && typeof item.isEqual === "function" && item.isEqual(serverTime)
          ? ts(new Date(1_800_000_000_000 + ++tick * 1000).toISOString())
          : item,
      ])
    );
  let nextId = 0;
  const snap = (id, value) => ({ id, exists: value !== undefined, data: () => value });

  function query(name, filters = []) {
    return {
      where: (field, op, value) => {
        if (op !== "==") throw new Error("memoryDb supports only ==");
        return query(name, [...filters, [field, value]]);
      },
      async get() {
        const rows = Object.entries(data[name] || {}).filter(([, row]) =>
          filters.every(([field, value]) => row[field] === value)
        );
        return { empty: rows.length === 0, size: rows.length, docs: rows.map(([id, row]) => snap(id, row)) };
      },
    };
  }

  return {
    _data: data, // tests may look inside
    collection: (name) => ({
      ...query(name),
      doc: (id = `auto${++nextId}`) => ({
        collection: name,
        id,
        get: async () => snap(id, (data[name] || {})[id]),
        set: async (value) => {
          (data[name] ||= {})[id] = fix(value);
        },
        update: async (changes) => {
          (data[name] ||= {})[id] = { ...(data[name] || {})[id], ...fix(changes) };
        },
      }),
    }),
    // Runs the steps in order. Like Firestore: reads first, writes are applied when the steps end.
    // If a step throws, nothing is written.
    runTransaction: async (run) => {
      const writes = [];
      const tx = {
        get: (ref) => ref.get(),
        set: (ref, value) => writes.push(() => ref.set(value)),
        update: (ref, changes) => writes.push(() => ref.update(changes)),
      };
      const result = await run(tx);
      for (const write of writes) await write();
      return result;
    },
  };
}
