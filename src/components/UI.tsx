import { useState, useEffect } from "react";
import { Gift, LogOut } from "lucide-react";
import { Link, useMatch, useNavigate } from "react-router-dom";
import { client, message } from "../services/api";
export function Header({ admin = false }: { admin?: boolean }) {
  const nav = useNavigate();
  const participant = useMatch("/join/*");
  const brand = (
    <>
      <i>
        <Gift />
      </i>
      GIPL Merry Match
    </>
  );
  if (participant) {
    return (
      <header className="justify-center">
        <span className="brand">{brand}</span>
      </header>
    );
  }
  return (
    <header>
      <Link className="brand" to="/">
        {brand}
      </Link>
      <nav>
        {admin ? (
          <>
            <Link to="/events">My events</Link>
            <button
              className="plain"
              onClick={async () => {
                await client?.auth.signOut();
                nav("/");
              }}
            >
              <LogOut size={17} /> Sign out
            </button>
          </>
        ) : (
          <>
            <a
              className="hidden sm:block"
              href="#/"
              onClick={(e) => {
                e.preventDefault();
                if (location.hash !== "#/" && location.hash !== "") nav("/");
                setTimeout(
                  () =>
                    document
                      .getElementById("how")
                      ?.scrollIntoView({ behavior: "smooth" }),
                  100,
                );
              }}
            >
              How it works
            </a>
            <Link className="outlineBtn" to="/login">
              Organizer login
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}
export function Loading() {
  return (
    <div role="status" className="panel animate-pulse">
      Loading…
    </div>
  );
}
export function useAction() {
  const [busy, set] = useState(false),
    [error, fail] = useState(""),
    [toast, show] = useState("");
  useEffect(() => {
    const t = setTimeout(() => show(""), 3200);
    return () => clearTimeout(t);
  }, [toast]);
  async function run(fn: () => Promise<unknown>, success = "") {
    if (busy) return;
    set(true);
    fail("");
    show("");
    try {
      await fn();
      show(success);
    } catch (x) {
      fail(message(x));
    } finally {
      set(false);
    }
  }
  return {
    busy,
    error,
    run,
    notice: (
      <>
        {error && (
          <button
            type="button"
            role="alert"
            className="toast"
            onClick={() => fail("")}
          >
            {error} ×
          </button>
        )}
        {toast && (
          <div className="toast good" role="status">
            {toast}
          </div>
        )}
      </>
    ),
  };
}
export function Input({
  name,
  label,
  optional = false,
  ...props
}: {
  name: string;
  label: string;
  optional?: boolean;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label>
      {label}
      <input name={name} required={!optional} {...props} />
    </label>
  );
}
