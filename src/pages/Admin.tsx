import { budgetLabel } from "../budget";
import { Gift, Heart, ChevronDown, ExternalLink } from "lucide-react";
import { labels } from "../wishlist";
import { organizerWishlist } from "../services/api";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Papa from "papaparse";
import { Copy, Plus, CalendarDays, Search, X } from "lucide-react";
import { copyInvite, redrawAll, organizerRecipient } from "../services/api";
import { Input, Loading, useAction } from "../components/UI";
import { date, fields, organize, invite } from "../services/api";
import type { EventInfo, Detail, Person } from "../types";
export function Events() {
  const [items, set] = useState<EventInfo[]>(),
    { run, notice, error } = useAction();
  useEffect(() => {
    run(async () => set(await organize<EventInfo[]>("list")));
  }, []);
  return (
    <div className="stack">
      <div className="row">
        <h1>My events</h1>
        <Link className="btn" to="/new">
          <Plus /> Create event
        </Link>
      </div>
      {!items && !error && <Loading />}
      {items?.length === 0 && (
        <p className="panel">
          No exchanges yet. Create your first Secret Santa to invite friends.
        </p>
      )}
      <div className="grid md:grid-cols-2 gap-5">
        {items?.map((e) => (
          <Link className="panel stack" key={e.id} to={"/events/" + e.id}>
            <small>{e.archived ? "Archived" : e.status}</small>
            <h2>{e.name}</h2>
            <span className="flex gap-2">
              <CalendarDays />
              {date(e.celebration_date)} · {budgetLabel(e)}
            </span>
          </Link>
        ))}
      </div>
      {notice}
    </div>
  );
}
function BudgetFields({ event }: { event?: EventInfo }) {
  const [min, setMin] = useState(
    String(event?.gift_budget_min ?? event?.gift_budget ?? 500),
  );
  return (
    <fieldset className="sm:col-span-2 grid gap-3 sm:grid-cols-3">
      <legend className="font-bold mb-2">Gift budget per person</legend>
      <Input
        name="gift_budget_min"
        label="Minimum"
        type="number"
        min="0"
        step=".01"
        value={min}
        onChange={(ev) => setMin(ev.target.value)}
      />
      <Input
        name="gift_budget"
        label="Maximum"
        type="number"
        min={min || "0"}
        step=".01"
        defaultValue={event?.gift_budget ?? 1000}
      />
      <Input
        name="currency"
        label="Currency code"
        pattern="[A-Z]{3}"
        defaultValue={event?.currency ?? "INR"}
      />
    </fieldset>
  );
}
export function Editor({
  event,
  onSave,
}: {
  event?: EventInfo;
  onSave?: () => Promise<void>;
}) {
  const nav = useNavigate(),
    { run, busy, notice } = useAction();
  return (
    <form
      className="panel stack"
      onSubmit={(ev) => {
        ev.preventDefault();
        const d = fields(ev.currentTarget);
        run(async () => {
          const id = await organize<string>(
            event ? "edit" : "create",
            event?.id,
            { ...d, prevent: !!d.prevent },
          );
          if (onSave) await onSave();
          else nav("/events/" + id);
        }, "Settings saved");
      }}
    >
      <h2>{event ? "Event settings" : "Create event"}</h2>
      <Input
        name="name"
        label="Event name"
        maxLength={100}
        defaultValue={event?.name}
      />
      <label>
        Description
        <textarea
          name="description"
          maxLength={2000}
          defaultValue={event?.description}
        />
      </label>
      <div className="grid sm:grid-cols-2 gap-4">
        <BudgetFields event={event} />
        <Input
          name="celebration_date"
          type="date"
          label="Celebration date"
          defaultValue={event?.celebration_date}
        />
        <Input
          name="reveal_date"
          type="date"
          label="Assignment reveal date"
          defaultValue={event?.reveal_date}
        />
        <Input
          name="wishlist_deadline"
          type="date"
          label="Wishlist deadline (optional)"
          optional
          defaultValue={event?.wishlist_deadline}
        />
      </div>
      <p>
        Dates follow UTC. Reveal and wishlist dates must be on or before the
        celebration.
      </p>
      <label>
        <input
          type="checkbox"
          name="prevent"
          defaultChecked={event?.prevent_reciprocal_assignments}
        />{" "}
        Prevent reciprocal assignments
      </label>
      <button disabled={busy}>
        {event ? "Save settings" : "Create event"}
      </button>
      {notice}
    </form>
  );
}
type Act = (op: string, data?: object, warning?: string) => void;
function People({
  people,
  act,
  draft,
  query,
  setQuery,
}: {
  people: Person[];
  act: Act;
  draft: boolean;
  query: string;
  setQuery: (value: string) => void;
}) {
  const [edit, set] = useState<Person>(),
    [shown, show] = useState<{
      id: string;
      name?: string;
      wish?: Record<string, string | null>;
    }>(),
    [csv, paste] = useState(""),
    { notice, run, busy } = useAction();
  const term = query.trim().toLowerCase();
  const matches = people.filter(
    (p) =>
      p.name.toLowerCase().includes(term) ||
      p.email?.toLowerCase().includes(term),
  );
  function search(value: string) {
    show(undefined);
    setQuery(value);
  }
  return (
    <>
      {draft && (
        <div className="panel stack">
          <form
            key={edit?.id || "new"}
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              const row = fields(e.currentTarget);
              if (edit) {
                act("person", { ...row, pid: edit.id });
                set(undefined);
              } else {
                act("add", { rows: [row] });
                e.currentTarget.reset();
              }
            }}
          >
            <Input
              name="name"
              label="Participant name"
              defaultValue={edit?.name}
            />
            <Input
              optional
              name="email"
              label="Email (optional)"
              type="email"
              defaultValue={edit?.email}
            />
            <button>{edit ? "Update" : "Add participant"}</button>
            {edit && (
              <button type="button" onClick={() => set(undefined)}>
                Cancel
              </button>
            )}
          </form>
          <details>
            <summary>Bulk add or import CSV</summary>
            <label>
              One name per line or CSV (name,email)
              <textarea value={csv} onChange={(e) => paste(e.target.value)} />
            </label>
            <input
              aria-label="Upload CSV"
              type="file"
              accept=".csv"
              onChange={async (e) =>
                paste((await e.target.files?.[0]?.text()) || "")
              }
            />
            <button
              onClick={() =>
                run(async () => {
                  const parsed = Papa.parse<string[]>(csv, {
                    delimiter: ",",
                    skipEmptyLines: "greedy",
                  });
                  if (
                    parsed.errors.length ||
                    parsed.data.some((r) => r.length > 2)
                  )
                    throw Error(
                      "Use two columns at most. Quote names containing commas.",
                    );
                  const rows = parsed.data.map(([name, email]) => ({
                    name,
                    email,
                  }));
                  if (rows[0]?.name.toLowerCase() === "name") rows.shift();
                  act("add", { rows });
                })
              }
            >
              Import participants
            </button>
          </details>
        </div>
      )}
      <section className="directory" aria-label="Participants">
        <div className="searchbar">
          <div className="searchbox">
            <Search size={18} aria-hidden />
            <input
              type="search"
              aria-label="Search participants by name or email"
              placeholder="Search by name or email"
              value={query}
              onChange={(ev) => search(ev.target.value)}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => search("")}
              >
                <X size={16} />
              </button>
            )}
          </div>
          <span role="status">
            {matches.length} of {people.length}
          </span>
        </div>
        {!matches.length && (
          <p className="p-4">
            {people.length
              ? "No matches. Try another name or email."
              : "No participants yet."}
          </p>
        )}
        {matches.map((p) => {
          const current = shown?.id === p.id ? shown : undefined;
          const details = Object.entries(labels).filter(([key]) =>
            current?.wish?.[key]?.trim(),
          );
          return (
            <article key={p.id} className="person-row">
              <div className="person-info">
                <h3>{p.name}</h3>
                {p.email && <span>{p.email}</span>}
                <p>
                  {p.registered ? "Registered" : "Unopened"} ·{" "}
                  {p.submitted ? "Wishlist saved" : "No wishlist"} ·{" "}
                  {p.revealed ? "Revealed" : "Unrevealed"}
                </p>
              </div>
              <div className="peek-controls">
                {!draft && (
                  <button
                    type="button"
                    className="peek-match"
                    disabled={busy}
                    aria-expanded={!!current?.name}
                    onClick={() => {
                      if (current?.name) {
                        show(undefined);
                        return;
                      }
                      show(undefined);
                      run(async () =>
                        show({
                          id: p.id,
                          name: await organizerRecipient(p.id),
                        }),
                      );
                    }}
                  >
                    <Gift size={17} />
                    {current?.name ? "Hide recipient" : "Recipient"}
                    <ChevronDown size={15} />
                  </button>
                )}
                {p.submitted && (
                  <button
                    type="button"
                    className="peek-wish"
                    disabled={busy}
                    aria-expanded={!!current?.wish}
                    onClick={() => {
                      if (current?.wish) {
                        show(undefined);
                        return;
                      }
                      show(undefined);
                      run(async () =>
                        show({
                          id: p.id,
                          wish: (await organizerWishlist(p.id)) ?? {},
                        }),
                      );
                    }}
                  >
                    <Heart size={17} />
                    {current?.wish ? "Hide wishlist" : "Wishlist"}
                    <ChevronDown size={15} />
                  </button>
                )}
              </div>
              <div className="actions person-actions">
                {p.active && (
                  <button
                    onClick={() =>
                      run(async () => {
                        const url = invite(await copyInvite(p.id));
                        try {
                          await navigator.clipboard.writeText(url);
                        } catch {
                          window.prompt(
                            "Copy this private invitation link",
                            url,
                          );
                          return;
                        }
                      }, "Private link ready")
                    }
                  >
                    <Copy size={15} />
                    Copy link
                  </button>
                )}
                <button
                  onClick={() =>
                    act(
                      "issue",
                      { pid: p.id },
                      p.active
                        ? "Replace this private link and end active sessions?"
                        : "",
                    )
                  }
                >
                  {p.active ? "Replace link" : "Issue link"}
                </button>
                {p.active && (
                  <button
                    onClick={() =>
                      act(
                        "revoke",
                        { pid: p.id },
                        "Disable this link and all its sessions?",
                      )
                    }
                  >
                    Revoke
                  </button>
                )}
                {draft && (
                  <>
                    <button
                      onClick={() => {
                        set(p);
                        window.scrollTo(0, 0);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      onClick={() =>
                        act(
                          "remove",
                          { pid: p.id },
                          "Remove this person and their wishlist?",
                        )
                      }
                    >
                      Remove
                    </button>
                  </>
                )}
              </div>

              {current?.name && (
                <div className="peek-content match-content" role="status">
                  <Gift size={26} />
                  <div>
                    <small>{p.name} gives to</small>
                    <h3>{current.name}</h3>
                  </div>
                </div>
              )}
              {current?.wish && (
                <section
                  className="peek-content wish-content"
                  aria-label={p.name + "’s wishlist"}
                >
                  <h3>
                    <Heart size={21} />
                    {p.name}’s wishlist
                  </h3>
                  {details.length === 0 ? (
                    <p>No preferences added yet.</p>
                  ) : (
                    <dl>
                      {details.map(([key, label]) => {
                        const value = current.wish?.[key] || "";
                        return (
                          <div key={key}>
                            <dt>{label}</dt>
                            <dd>
                              {key === "wishlist_urls"
                                ? value
                                    .trim()
                                    .split(/\s+/)
                                    .map((url, i) =>
                                      /^https?:\/\//i.test(url) ? (
                                        <a
                                          href={url}
                                          key={i}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                        >
                                          {url}
                                          <ExternalLink size={14} />
                                        </a>
                                      ) : (
                                        <span key={i}>{url}</span>
                                      ),
                                    )
                                : value}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  )}
                </section>
              )}
            </article>
          );
        })}
      </section>
      {notice}
    </>
  );
}
export function Dashboard() {
  const { id, tab = "Overview" } = useParams(),
    nav = useNavigate(),
    [data, set] = useState<Detail>(),
    [query, setQuery] = useState("");
  const { run, notice, busy, error } = useAction();
  async function load() {
    set(await organize<Detail>("get", id));
  }
  useEffect(() => {
    run(load);
  }, [id]);
  if (!data)
    return (
      <>
        {!error && <Loading />}
        {notice}
      </>
    );
  const { people, event: e, rules } = data,
    n = people.length,
    r = people.filter((p) => p.revealed).length,
    draft = e.status === "Draft",
    generated = e.status === "Assignments Generated";
  const act: Act = (op, d = {}, warning) => {
    if (warning && !confirm(warning)) return;
    run(async () => {
      await organize(op, id, d);
      if (op === "delete") {
        nav("/events");
        return;
      }
      if (op === "add") setQuery("");
      await load();
    }, "Event updated");
  };
  const person = (pid: string) => people.find((p) => p.id === pid)?.name;
  return (
    <div className="stack">
      <small>
        {e.archived ? "Archived · " : ""}
        {e.status}
      </small>
      <h1>{e.name}</h1>
      <p>
        {date(e.celebration_date)} · {budgetLabel(e)} per gift
      </p>
      <nav className="tabs">
        {["Overview", "Participants", "Restrictions", "Draw", "Settings"].map(
          (t) => (
            <Link
              key={t}
              className={tab === t ? "active" : ""}
              to={"/events/" + id + "/" + t}
            >
              {t}
            </Link>
          ),
        )}
      </nav>
      {notice}
      <fieldset disabled={busy} className="stack">
        {e.archived ? (
          <button onClick={() => act("archive")}>Restore event</button>
        ) : (
          <>
            {tab === "Overview" && (
              <>
                <div className="stats">
                  {Object.entries({
                    Participants: n,
                    Wishlists: people.filter((p) => p.submitted).length,
                    Generated: draft ? 0 : n,
                    Revealed: r,
                    "Pending reveals": draft ? 0 : n - r,
                  }).map(([k, v]) => (
                    <div className="panel" key={k}>
                      <h2>{v}</h2>
                      {k}
                    </div>
                  ))}
                </div>
                <p>{e.description}</p>
                <Link className="btn" to={"/events/" + id + "/Participants"}>
                  Manage participants
                </Link>
              </>
            )}
            {!draft && tab !== "Overview" && (
              <p>
                You can edit the budget in Settings. Changing participants or
                pairing rules requires resetting the draw.
              </p>
            )}
            {tab === "Participants" && (
              <>
                {(generated || e.status === "Published") && (
                  <details className="redraw-options">
                    <summary>Redraw &amp; replace all links</summary>
                    <p>
                      Everyone gets a different recipient and a new private
                      link. Wishlists and the reveal date stay the same. If no
                      full redraw is possible, nothing changes.
                    </p>
                    <button
                      className="danger"
                      onClick={() => {
                        const confirmation = prompt(
                          `Replace all ${n} links and assignments? Old links and sessions will stop working. Previously revealed names will no longer count. ${generated ? "The draw will remain unpublished." : "The new draw will stay published."} Send everyone their new link. Type REDRAW to confirm.`,
                        );
                        if (confirmation !== "REDRAW") return;
                        run(async () => {
                          await redrawAll(e.id, e.updated_at, confirmation);
                          await load();
                        }, "Draw replaced. Send everyone their new links.");
                      }}
                    >
                      Redraw &amp; replace all links
                    </button>
                  </details>
                )}
                <People
                  key={e.updated_at}
                  {...{ people, act, draft, query, setQuery }}
                />
              </>
            )}
            {tab === "Restrictions" && (
              <div className="panel stack">
                <h2>Pairing restrictions</h2>
                <p>
                  Reciprocal gifts{" "}
                  {e.prevent_reciprocal_assignments ? "blocked" : "allowed"} ·
                  Change in Settings
                </p>
                {draft && n >= 2 && (
                  <form
                    className="row"
                    onSubmit={(ev) => {
                      ev.preventDefault();
                      const d = fields(ev.currentTarget);
                      act("block", { ...d, mutual: !!d.mutual });
                    }}
                  >
                    {["pid", "other"].map((key, i) => (
                      <label key={key}>
                        {i ? "Cannot give to" : "Giver"}
                        <select required name={key}>
                          <option value="">Choose…</option>
                          {people.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} {p.email}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                    <label>
                      <input type="checkbox" name="mutual" /> Both ways
                    </label>
                    <button>Block pairing</button>
                  </form>
                )}
                {!rules.length && (
                  <p>
                    No exclusions. Add at least two participants to configure
                    pairings.
                  </p>
                )}
                {rules.map((x) => (
                  <div className="row" key={x.id}>
                    {person(x.giver_id)} cannot give to{" "}
                    {person(x.excluded_receiver_id)}
                    {draft && (
                      <button onClick={() => act("allow", { id: x.id })}>
                        Allow
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {tab === "Draw" && (
              <div className="panel stack">
                <h2>{e.status}</h2>
                <p>
                  {n} participants · {rules.length} exclusions · Reveals open{" "}
                  {date(e.reveal_date)} after publication.
                </p>
                {(draft || generated) && (
                  <button
                    onClick={() =>
                      act("draw", {}, generated ? "Replace this draw?" : "")
                    }
                  >
                    {generated ? "Regenerate" : "Generate assignments"}
                  </button>
                )}
                {generated && (
                  <button
                    onClick={() =>
                      act("publish", {}, "Publish and lock this draw?")
                    }
                  >
                    Publish draw
                  </button>
                )}
                {e.status === "Published" && (
                  <button
                    onClick={() =>
                      act(
                        "complete",
                        {},
                        "Complete this event and close wishlist editing?",
                      )
                    }
                  >
                    Mark completed
                  </button>
                )}
                {!draft && (
                  <button
                    className="danger"
                    onClick={() => {
                      if (
                        generated ||
                        prompt(
                          "This invalidates all assignments, including previously revealed matches. Tell participants to disregard them. Type RESET to continue.",
                        ) === "RESET"
                      )
                        act(
                          "reset",
                          { confirm: "RESET" },
                          generated ? "Discard draw?" : "",
                        );
                    }}
                  >
                    Reset draw
                  </button>
                )}
              </div>
            )}
            {tab === "Settings" && (
              <>
                {draft ? (
                  <Editor event={e} onSave={load} />
                ) : (
                  <form
                    className="panel stack"
                    key={e.updated_at}
                    onSubmit={(ev) => {
                      ev.preventDefault();
                      act("budget", fields(ev.currentTarget));
                    }}
                  >
                    <BudgetFields event={e} />
                    <p>
                      Saving updates the range for everyone and keeps the
                      current draw.
                    </p>
                    <button>Save budget</button>
                  </form>
                )}
                <button
                  onClick={() =>
                    act(
                      "archive",
                      {},
                      "Archive this event and suspend guest access?",
                    )
                  }
                >
                  Archive event
                </button>
              </>
            )}
          </>
        )}
        {tab === "Settings" && (
          <button
            className="danger"
            onClick={() =>
              act(
                "delete",
                {},
                "Permanently delete this event, all wishlists and assignments?",
              )
            }
          >
            Delete event
          </button>
        )}
      </fieldset>
    </div>
  );
}
