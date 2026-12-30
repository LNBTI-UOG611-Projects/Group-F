// A very small in-memory database for tests: just enough of Firestore's reading methods
// (collection, doc, get, where "==") to test services that only read. Not used by the server.
export const ts = (iso) => {
  const date = new Date(iso);
  return { toMillis: () => date.getTime(), toDate: () => date };
};

export function createMemoryDb(data) {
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
    collection: (name) => ({
      ...query(name),
      doc: (id) => ({ get: async () => snap(id, (data[name] || {})[id]) }),
    }),
  };
}
