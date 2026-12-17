import { useState, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import confetti from "canvas-confetti";
import { motion, useReducedMotion } from "framer-motion";
import { visit, fields, date } from "../services/api";
import type { Visit } from "../types";
import { Loading, useAction } from "../components/UI";
const labels = {
  preferred_gifts: "Preferred gifts",
  hobbies: "Hobbies and interests",
  favourite_colours: "Favourite colours",
  favourite_snacks: "Chocolates and snacks",
  disliked_items: "Things to avoid",
  wishlist_urls: "Wishlist URLs (one per line)",
  additional_notes: "Additional notes",
};
export function Guest() {
  const { page } = useParams(),
    [data, set] = useState<Visit>(),
    [open, lift] = useState(false),
    reduce = useReducedMotion();
  const { run, notice, error, busy } = useAction();
  useEffect(() => {
    run(async () => set(await visit()));
  }, [page]);
  useEffect(() => {
    if (!data || page === "wishlist") return;
    const refresh = () => {
      if (!document.hidden && !busy)
        visit()
          .then(set)
          .catch(() => set(undefined));
    };
    const timer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [page, data, busy]);
  if (!data)
    return busy ? (
      <Loading />
    ) : (
      <section className="panel narrow">
        <h2>Private invitation</h2>
        <form
          className="stack my-5"
          onSubmit={(ev) => {
            ev.preventDefault();
            const key = fields(ev.currentTarget).link.match(
              /#\/join\/([a-f0-9]{64})$/,
            )?.[1];
            if (!key) {
              alert("Paste the complete invitation link.");
              return;
            }
            location.replace("#/join/" + key);
          }}
        >
          <label>
            Paste your private link
            <input name="link" type="password" required autoComplete="off" />
          </label>
          <button>Open invitation</button>
        </form>
        <p>
          {error ||
            "Open your original private link to continue. Ask your organizer for a new link if yours has expired."}
        </p>
      </section>
    );
  const e = data.event,
    days = Math.ceil(
      (Date.parse(e.celebration_date) - Date.parse(data.today)) / 86400000,
    );
  const closed =
    e.status === "Completed" ||
    (e.wishlist_deadline && e.wishlist_deadline < data.today);
  return (
    <section className="stack text-center max-w-2xl mx-auto">
      <small>
        {days > 0
          ? days + " days to go"
          : days === 0
            ? "Celebration day!"
            : "Celebration ended"}
      </small>
      <h1>{e.name}</h1>
      <p>{e.description}</p>
      <strong>
        {date(e.celebration_date)} · Budget {e.currency} {e.gift_budget}
      </strong>
      <nav className="tabs justify-center">
        <Link to="/join">Hi, {data.name}</Link>
        <Link to="/join/wishlist">My wishlist</Link>
        <Link to="/join/reveal">My draw</Link>
      </nav>
      {notice}
      {page === "wishlist" ? (
        <form
          className="panel stack text-left"
          onSubmit={(ev) => {
            ev.preventDefault();
            const d = fields(ev.currentTarget);
            run(async () => set(await visit("save", d)), "Wishlist saved");
          }}
        >
          <h2>My wishlist</h2>
          <p>
            {closed
              ? "Submissions closed"
              : e.wishlist_deadline
                ? "Submit by " + date(e.wishlist_deadline) + " UTC"
                : "All fields are optional."}
          </p>
          {Object.entries(labels).map(([k, v]) => (
            <label key={k}>
              {v}
              <textarea
                name={k}
                maxLength={1500}
                disabled={!!closed}
                defaultValue={data.wish?.[k] || ""}
              />
            </label>
          ))}
          {!closed && <button disabled={busy}>Save wishlist</button>}
        </form>
      ) : page === "reveal" ? (
        <article className="panel stack items-center">
          {data.receiver ? (
            <>
              <small>You’re giving to</small>
              <h2>{data.receiver}</h2>
              <p>Keep it a secret until the celebration!</p>
              {data.preferences ? (
                Object.entries(labels).map(
                  ([k, v]) =>
                    data.preferences?.[k] && (
                      <div key={k}>
                        <strong>{v}</strong>
                        <p className="whitespace-pre-line">
                          {data.preferences[k]}
                        </p>
                      </div>
                    ),
                )
              ) : (
                <p>No wishlist yet. Check back soon.</p>
              )}
            </>
          ) : (
            <>
              <div className="gift">
                <motion.div
                  className="lid"
                  animate={
                    open
                      ? { y: -95, rotate: -25, opacity: 0 }
                      : { y: reduce ? 0 : [0, -4, 0] }
                  }
                  transition={{
                    duration: open ? 0.6 : 2,
                    repeat: open || reduce ? 0 : Infinity,
                  }}
                >
                  🎀
                </motion.div>
              </div>
              {!data.ready && (
                <p>
                  Available after publication from {date(e.reveal_date)} UTC.
                </p>
              )}
              <button
                disabled={busy || !data.ready}
                onClick={() =>
                  run(async () => {
                    const next = await visit("reveal");
                    lift(true);
                    if (!reduce) {
                      await new Promise((res) => setTimeout(res, 650));
                      confetti({
                        particleCount: 95,
                        colors: ["#e33d43", "#ebb64c", "#0a614e"],
                      });
                    }
                    set(next);
                    lift(false);
                  })
                }
              >
                Reveal My Secret Santa Assignment
              </button>
            </>
          )}
        </article>
      ) : (
        <div className="panel stack">
          <h2>Welcome, {data.name}!</h2>
          <p>Give your Santa a few hints about what makes you smile.</p>
          <Link className="btn" to="/join/wishlist">
            {data.wish?.updated_at ? "View" : "Write"} my wishlist
          </Link>
          <Link to="/join/reveal">Open my gift box →</Link>
        </div>
      )}
    </section>
  );
}
