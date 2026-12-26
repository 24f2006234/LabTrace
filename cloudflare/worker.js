import tables from "./tables.json";

const names = Object.keys(tables);
const reply = (data, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function snapshot(db) {
  const [state, ...rows] = await db.batch([
    db.prepare("SELECT revision FROM lt_revision WHERE id = 1"),
    ...names.map(name => db.prepare(`SELECT * FROM "${name}"`)),
  ]);
  return reply({
    revision: state.results[0].revision,
    tables: Object.fromEntries(names.map((name, i) => [name, rows[i].results])),
  });
}

async function commit(db, {revision, remove, save}) {
  if (!Number.isSafeInteger(revision) || revision < 0) return reply({}, 400);
  // A stale writer violates the CHECK constraint, rolling back the entire batch.
  const batch = [db.prepare(
    "UPDATE lt_revision SET revision = CASE WHEN revision = ? THEN revision + 1 ELSE -1 END WHERE id = 1"
  ).bind(revision)];
  for (const name of [...names].reverse()) {
    if (remove[name]?.length) {
      batch.push(db.prepare(
        `DELETE FROM "${name}" WHERE "${tables[name][0]}" IN (SELECT value FROM json_each(?))`
      ).bind(JSON.stringify(remove[name])));
    }
  }
  for (const name of names) {
    if (!save[name]?.length) continue;
    const columns = tables[name].map(c => `"${c}"`);
    const values = tables[name].map(c => `json_extract(value, '$.${c}')`);
    const updates = columns.slice(1).map(c => `${c}=excluded.${c}`);
    batch.push(db.prepare(
      `INSERT INTO "${name}" (${columns}) SELECT ${values} FROM json_each(?) WHERE true
       ON CONFLICT (${columns[0]}) DO ${updates.length ? "UPDATE SET " + updates : "NOTHING"}`
    ).bind(JSON.stringify(save[name])));
  }
  await db.batch(batch);
  return reply({revision: revision + 1});
}

export default {
  async fetch(request, env) {
    const encode = new TextEncoder();
    const expected = encode.encode("Bearer " + env.DB_SECRET);
    const actual = encode.encode(request.headers.get("Authorization") || "");
    if (!env.DB_SECRET || env.DB_SECRET.length < 32 || actual.length !== expected.length ||
        !crypto.subtle.timingSafeEqual(expected, actual)) return reply({}, 401);
    const path = new URL(request.url).pathname;
    try {
      if (request.method === "POST" && path === "/snapshot") return await snapshot(env.DB);
      if (request.method === "POST" && path === "/commit") return await commit(env.DB, await request.json());
      return reply({}, 404);
    } catch (error) {
      return reply({}, /constraint failed/i.test(error.message) ? 409 : 503);
    }
  },
};
