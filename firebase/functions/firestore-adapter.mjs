const documentKey = (table, row) => {
  if (table === "store_settings") return String(row.id);
  if (table === "admin_users") return row.username;
  if (table === "admin_sessions") return row.token_hash;
  if (table === "store_orders") return row.id;
  return row.id;
};

const uniqueCollections = new Set(["store_settings", "admin_users", "admin_sessions", "store_orders"]);

export function createFirestoreAdapter(database) {
  return {
    from(table) {
      const collection = database.collection(table);
      const filters = [];
      const orders = [];
      let maxRows = 1000;
      let mode = "read";
      let values;
      let columns = "*";

      const query = {
        select(value) { columns = value || "*"; return query; },
        eq(key, value) { filters.push([key, value]); return query; },
        order(key, options = {}) { orders.push([key, options.ascending !== false]); return query; },
        limit(value) { maxRows = value; return query; },
        insert(value) { mode = "insert"; values = value; return query; },
        update(value) { mode = "update"; values = value; return query; },
        delete() { mode = "delete"; return query; },
        then(resolve, reject) { return execute().then(resolve, reject); },
      };

      const project = (row) => columns === "*" ? row : Object.fromEntries(columns.split(",").map((key) => [key.trim(), row[key.trim()]]));
      const docRefById = (id) => {
        if (table === "store_settings") return collection.doc(String(id));
        if (table === "store_orders" || table === "store_products" || table === "store_expenses") return collection.doc(String(id));
        if (table === "admin_sessions") return collection.doc(String(id));
        return null;
      };

      async function matchingDocuments() {
        // UUID keyed collections can use point reads for conditional stock and status updates.
        const idFilter = filters.find(([key]) => key === "id");
        if (idFilter && table !== "admin_users") {
          const ref = docRefById(idFilter[1]);
          if (ref) {
            const snapshot = await ref.get();
            if (!snapshot.exists) return [];
            const row = { ...snapshot.data(), __docId: snapshot.id };
            return filters.every(([key, value]) => row[key] === value) ? [{ ref, row }] : [];
          }
        }
        const username = filters.find(([key]) => key === "username");
        if (username && table === "admin_users") {
          const ref = collection.doc(String(username[1]));
          const snapshot = await ref.get();
          if (!snapshot.exists) return [];
          const row = { ...snapshot.data(), __docId: snapshot.id };
          return filters.every(([key, value]) => row[key] === value) ? [{ ref, row }] : [];
        }
        let statement = collection;
        for (const [key, value] of filters) statement = statement.where(key, "==", value);
        for (const [key, ascending] of orders) statement = statement.orderBy(key, ascending ? "asc" : "desc");
        if (maxRows) statement = statement.limit(maxRows);
        const snapshot = await statement.get();
        return snapshot.docs.map((doc) => ({ ref: doc.ref, row: { ...doc.data(), __docId: doc.id } }));
      }

      async function execute() {
        try {
          if (mode === "insert") {
            const ref = collection.doc(documentKey(table, values));
            if (table === "store_orders") {
              const numberRef = database.collection("__misk_order_numbers").doc(String(values.order_number));
              const outcome = await database.runTransaction(async (transaction) => {
                const [existingOrder, existingNumber] = await Promise.all([transaction.get(ref), transaction.get(numberRef)]);
                if (existingOrder.exists || existingNumber.exists) return false;
                transaction.create(ref, values);
                transaction.create(numberRef, { orderId: values.id });
                return true;
              });
              return outcome ? { data: [values], error: null } : { data: null, error: { code: "23505" } };
            }
            if (table === "admin_users") {
              const outcome = await database.runTransaction(async (transaction) => {
                const users = await transaction.get(collection.limit(1));
                const existing = await transaction.get(ref);
                if (!users.empty || existing.exists) return false;
                transaction.create(ref, values);
                return true;
              });
              return outcome ? { data: [values], error: null } : { data: null, error: { code: "23505" } };
            }
            if (uniqueCollections.has(table)) {
              const outcome = await database.runTransaction(async (transaction) => {
                const existing = await transaction.get(ref);
                if (existing.exists) return false;
                transaction.create(ref, values);
                return true;
              });
              return outcome ? { data: [values], error: null } : { data: null, error: { code: "23505" } };
            }
            await ref.create(values);
            return { data: [values], error: null };
          }

          const matches = await matchingDocuments();
          if (mode === "update") {
            const batch = database.batch();
            for (const item of matches) batch.update(item.ref, values);
            if (matches.length) await batch.commit();
            return { data: matches.map(({ row }) => project({ ...row, ...values })), error: null };
          }
          if (mode === "delete") {
            const batch = database.batch();
            for (const item of matches) batch.delete(item.ref);
            if (matches.length) await batch.commit();
            return { data: matches.map(({ row }) => project(row)), error: null };
          }
          let result = matches.map(({ row }) => row);
          for (const [key, ascending] of [...orders].reverse()) {
            result.sort((left, right) => (left[key] < right[key] ? -1 : left[key] > right[key] ? 1 : 0) * (ascending ? 1 : -1));
          }
          return { data: result.slice(0, maxRows).map(project), error: null };
        } catch (error) {
          if (error?.code === 6 || error?.code === "already-exists") return { data: null, error: { code: "23505" } };
          throw error;
        }
      }
      return query;
    },
  };
}
