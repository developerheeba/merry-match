import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
insert into auth.users values('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;
set test.uid='00000000-0000-0000-0000-000000000001';`);
await db.exec(
  readFileSync("supabase/migrations/20261216000000_santa.sql", "utf8"),
);
await db.exec(
  readFileSync("supabase/migrations/20261217000000_redraw.sql", "utf8"),
);
await db.exec(
  readFileSync("supabase/migrations/20261217010000_copy_invites.sql", "utf8"),
);
await db.exec(
  readFileSync(
    "supabase/migrations/20261217020000_organizer_recipient.sql",
    "utf8",
  ),
);
await db.exec(
  readFileSync(
    "supabase/migrations/20261217030000_organizer_wishlist.sql",
    "utf8",
  ),
);
await db.exec(
  readFileSync("supabase/migrations/20261217040000_budget_range.sql", "utf8"),
);
const q = async (sql, ...args) => (await db.query(sql, args)).rows[0]?.v;
const admin = (op, id = null, d = {}) =>
  q("select public.organize($1,$2,$3) v", op, id, JSON.stringify(d));
const visit = (op, key, d = {}) =>
  q("select public.visit($1,$2,$3) v", op, key, JSON.stringify(d));
async function setup(n, prevent = false, date = "2000-01-01") {
  const id = await admin("create", null, {
    name: "Party",
    celebration_date: "2099-12-30",
    currency: "INR",
    gift_budget: 100,
    reveal_date: date,
    prevent,
  });
  const people = await admin("add", id, {
    rows: Array.from({ length: n }, (_, i) => ({ name: "Guest " + i })),
  });
  return { id, people };
}
test("budget ranges persist through creation, edits and publication without changing the draw", async () => {
  const {
    id,
    people: [a],
  } = await setup(3);
  const e = (await admin("get", id)).event;
  assert.equal(e.gift_budget_min, 100);
  const range = { gift_budget_min: 350, gift_budget: 700, currency: "INR" };
  const draft = { ...e, ...range, prevent: false };
  const second = await admin("create", null, draft);
  assert.equal((await admin("get", second)).event.gift_budget_min, 350);
  await admin("edit", id, draft);
  assert.equal((await admin("get", id)).event.gift_budget, 700);
  await admin("draw", id);
  await admin("publish", id);
  const session = (await visit("exchange", a.key)).session;
  const receiver = (await visit("reveal", session)).receiver;
  for (const min of [-1, 701])
    await assert.rejects(
      admin("budget", id, { ...range, gift_budget_min: min }),
      /valid_budget_range/,
    );
  await admin("budget", id, { ...range, gift_budget_min: 400 });
  const updated = await visit("read", session);
  assert.equal(updated.event.gift_budget_min, 400);
  assert.equal(updated.event.gift_budget, 700);
  assert.equal(updated.receiver, receiver);
  assert.equal(updated.event.status, "Published");
});
const redraw = (id, version, confirmation = "REDRAW") =>
  q("select public.redraw_all($1,$2,$3) v", id, version, confirmation);
test("full redraw rotates all matches and credentials while retaining preferences", async () => {
  const { id, people } = await setup(6, true);
  await admin("block", id, { pid: people[0].id, other: people[1].id });
  await admin("draw", id);
  await admin("publish", id);
  const sessions = [];
  for (const p of people) {
    const s = (await visit("exchange", p.key)).session;
    await visit("save", s, { hobbies: p.name || p.id });
    sessions.push([p, s, (await visit("reveal", s)).receiver]);
  }
  const version = (await admin("get", id)).event.updated_at;
  await assert.rejects(redraw(id, version, ""), /Confirm/);
  const links = await redraw(id, version);
  assert.equal(links.length, 6);
  await assert.rejects(redraw(id, version), /changed/);
  const after = await admin("get", id);
  assert.equal(after.rules.length, 1);
  assert.equal(after.event.status, "Published");
  assert(
    after.people.every((p) => !p.revealed && !p.registered && p.submitted),
  );
  for (const [p, s, old] of sessions) {
    assert((await visit("read", s)).error);
    assert((await visit("exchange", p.key)).error);
    const next = (await visit("exchange", links.find((l) => l.id === p.id).key))
      .session;
    const result = await visit("reveal", next);
    assert(result.receiver);
    assert.notEqual(result.receiver, old);
    assert.equal(result.wish.hobbies, p.name || p.id);
  }
});
test("impossible redraw keeps the old draw and links intact", async () => {
  const { id, people } = await setup(2);
  await admin("draw", id);
  const before = await admin("get", id);
  await assert.rejects(redraw(id, before.event.updated_at), /No valid draw/);
  assert.deepEqual(await admin("get", id), before);
  assert((await visit("exchange", people[0].key)).session);
});
test("stable organizer copy preserves original links, reveals and sessions", async () => {
  const {
    id,
    people: [a],
  } = await setup(4);
  await admin("draw", id);
  await admin("publish", id);
  const copy = () => q("select public.copy_invite($1) v", a.id);
  const exchange = async (key) => (await visit("exchange", key)).session;
  const old = await exchange(a.key);
  const receiver = (await visit("reveal", old)).receiver;
  const token = await copy();
  assert.equal(await copy(), token);
  const alias = await exchange(token);
  for (const session of [alias, old, await exchange(a.key)])
    assert.equal((await visit("read", session)).receiver, receiver);
  await db.exec("set test.uid='00000000-0000-0000-0000-000000000002'");
  await assert.rejects(copy(), /unavailable/);
  await db.exec(
    "set test.uid='00000000-0000-0000-0000-000000000001';set role anon",
  );
  await assert.rejects(copy(), /permission/);
  await db.exec("reset role");
  await admin("issue", id, { pid: a.id });
  assert(!(await exchange(token)));
  assert(!(await exchange(a.key)));
  assert((await visit("read", alias)).error);
  const fresh = await copy();
  assert.equal((await visit("read", await exchange(fresh))).receiver, receiver);
  await admin("revoke", id, { pid: a.id });
  assert(!(await exchange(fresh)));
  await assert.rejects(copy(), /unavailable/);
});
test("organizer sees only the selected person's wishlist without revealing the draw", async () => {
  const {
    id,
    people: [a, b],
  } = await setup(4);
  const get = (pid) => q("select public.organizer_wishlist($1) v", pid);
  const session = (await visit("exchange", a.key)).session;
  await visit("save", session, {
    preferred_gifts: "Tea",
    wishlist_urls: "https://example.org",
  });
  await admin("draw", id);
  await admin("publish", id);
  await db.exec("set role authenticated");
  const w = await get(a.id);
  assert.equal(w.preferred_gifts, "Tea");
  assert.equal(w.wishlist_urls, "https://example.org");
  assert.equal(Object.keys(w).length, 7);
  assert.equal(await get(b.id), null);
  await db.exec("set test.uid='00000000-0000-0000-0000-000000000002'");
  assert.equal(await get(a.id), null);
  await db.exec(
    "reset role;set test.uid='00000000-0000-0000-0000-000000000001';set role anon",
  );
  await assert.rejects(get(a.id), /permission/);
  await db.exec("reset role");
  assert((await admin("get", id)).people.every((p) => !p.revealed));
  await admin("archive", id);
  assert.equal(await get(a.id), null);
});
test("only the owner can inspect a recipient without recording a guest reveal", async () => {
  const {
    id,
    people: [a],
  } = await setup(4, false, "2099-12-01");
  const inspect = () => q("select public.organizer_recipient($1) v", a.id);
  assert.equal(await inspect(), null);
  await admin("draw", id);
  const expected = await q(
    "select p.name v from santa.assignments a join santa.participants p on p.id=a.receiver_id where a.giver_id=$1",
    a.id,
  );
  assert(expected);
  assert.equal(await inspect(), expected);
  await admin("publish", id);
  await db.exec("set role authenticated");
  assert.equal(await inspect(), expected);
  await db.exec("set test.uid='00000000-0000-0000-0000-000000000002'");
  assert.equal(await inspect(), null);
  await db.exec(
    "reset role;set test.uid='00000000-0000-0000-0000-000000000001';set role anon",
  );
  await assert.rejects(inspect(), /permission/);
  await db.exec("reset role");
  assert((await admin("get", id)).people.every((p) => !p.revealed));
  const session = (await visit("exchange", a.key)).session;
  assert(!(await visit("read", session)).receiver);
  await admin("reset", id, { confirm: "RESET" });
  assert.equal(await inspect(), null);
});
for (const n of [1, 2, 3, 8, 11, 20])
  test("matching " + n, async () => {
    const { id } = await setup(n, n !== 8);
    if (n < 3) return assert.rejects(admin("draw", id), /at least|No valid/);
    await admin("draw", id);
    await admin("draw", id);
    const { rows } = await db.query(
      "select * from santa.assignments where event_id=$1",
      [id],
    );
    assert.equal(rows.length, n);
    for (const key of ["giver_id", "receiver_id"])
      assert.equal(new Set(rows.map((x) => x[key])).size, n);
    for (const a of rows) {
      assert.notEqual(a.giver_id, a.receiver_id);
      if (n !== 8)
        assert(
          !rows.some(
            (b) => b.giver_id === a.receiver_id && b.receiver_id === a.giver_id,
          ),
        );
    }
    await assert.rejects(
      q(
        "insert into santa.assignments(event_id,giver_id,receiver_id) select event_id,giver_id,receiver_id from santa.assignments where event_id=$1",
        id,
      ),
      /duplicate/,
    );
  });
test("restrictions and isolation", async () => {
  const {
    id,
    people: [a, b, c],
  } = await setup(3);
  const second = await setup(2);
  await assert.rejects(
    admin("block", id, { pid: a.id, other: second.people[0].id }),
    /foreign key/,
  );
  await admin("block", id, { pid: a.id, other: b.id });
  await admin("draw", id);
  assert.equal(
    await q(
      "select receiver_id v from santa.assignments where giver_id=$1",
      a.id,
    ),
    c.id,
  );
  await admin("reset", id);
  await admin("block", id, { pid: a.id, other: c.id, mutual: true });
  await assert.rejects(admin("draw", id), /No valid/);
  await db.exec(
    "set role authenticated; set test.uid='00000000-0000-0000-0000-000000000002'",
  );
  await assert.rejects(admin("get", id), /unavailable/);
  await db.exec(
    "reset role;set test.uid='00000000-0000-0000-0000-000000000001';set role anon",
  );
  await assert.rejects(admin("list"), /permission/);
  for (const t of ["participants", "assignments", "wishlists"])
    await assert.rejects(q("select * from santa." + t), /permission/);
  await db.exec("reset role");
});
test("session scope, publication, reveal, reset and revoke", async () => {
  const {
    id,
    people: [a, b],
  } = await setup(2);
  await db.exec("set role anon");
  assert((await visit("exchange", "a".repeat(64))).error);
  const s = (await visit("exchange", a.key)).session,
    t = (await visit("exchange", b.key)).session;
  assert((await visit("read", a.key)).error);
  await visit("save", t, { hobbies: "music", participant_id: a.id });
  assert(!(await visit("read", s)).wish?.hobbies);
  await db.exec("reset role");
  await admin("draw", id);
  assert((await visit("reveal", s)).error);
  await admin("publish", id);
  for (const op of ["draw", "remove", "reset"])
    await assert.rejects(admin(op, id, { pid: a.id }), /locked/);
  assert(!(await visit("read", s)).receiver);
  assert.equal((await visit("reveal", s)).preferences.hobbies, "music");
  const stamp = () =>
    q(
      "select revealed_at::text v from santa.assignments where giver_id=$1",
      a.id,
    );
  const first = await stamp();
  assert(first);
  assert.equal((await visit("read", s)).receiver, "Guest 1");
  await visit("reveal", s);
  assert.equal(await stamp(), first);
  await admin("reset", id, { confirm: "RESET" });
  assert(!(await visit("read", s)).receiver);
  await admin("revoke", id, { pid: a.id });
  assert((await visit("read", s)).error);
  assert((await visit("exchange", a.key)).error);
});
test("future reveal", async () => {
  const { id, people } = await setup(4, false, "2099-12-01");
  await admin("draw", id);
  await admin("publish", id);
  assert(
    (await visit("reveal", (await visit("exchange", people[0].key)).session))
      .error,
  );
});

test("expired sessions and rate limiting invalid exchanges", async () => {
  const { people } = await setup(2);
  const { session } = await visit("exchange", people[0].key);
  await db.exec("update santa.sessions set expires=now()-interval '1 hour'");
  assert((await visit("read", session)).error);
  await db.exec(`set request.headers='{"x-forwarded-for":"192.0.2.10"}'`);
  for (let i = 0; i < 60; i++) {
    assert.match((await visit("exchange", "0".repeat(64))).error, /Invalid/);
  }
  assert.match((await visit("exchange", people[0].key)).error, /Too many/);
});
