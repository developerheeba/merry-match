import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarHeart,
  Users,
  Gift,
  KeyRound,
  Stars,
} from "lucide-react";
import { Scene } from "../components/Scene";
export function Home() {
  return (
    <>
      <section className="hero">
        <div>
          <small className="flex items-center gap-2">
            <Stars size={19} /> Free Secret Santa generator
          </small>
          <h1>
            Secret Santa,
            <br />
            <em>made merry.</em>
          </h1>
          <p>
            Gather your favourite people, draw names in secret, and share
            wishlists for a little holiday magic.
          </p>
          <div className="actions">
            <Link className="btn red" to="/register">
              Create an event <ArrowRight size={20} />
            </Link>
            <Link className="outlineBtn" to="/join">
              <KeyRound size={18} /> I have an invite
            </Link>
          </div>
        </div>
        <Scene />
      </section>
      <section id="how">
        <h2>How it works</h2>
        <div className="steps">
          {[
            [
              CalendarHeart,
              "Create your event",
              "Set a date, gift budget and pairing rules.",
            ],
            [
              Users,
              "Invite your group",
              "Share private links so everyone can add a wishlist.",
            ],
            [
              Gift,
              "Reveal the magic",
              "Draw names and let each Santa open their surprise.",
            ],
          ].map(([Icon, title, copy], i) => (
            <article key={i}>
              <i>
                <Icon />
              </i>
              <div>
                <h3>{String(title)}</h3>
                <p>{String(copy)}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
