import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  HashRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  Outlet,
} from "react-router-dom";
import { motion, MotionConfig } from "framer-motion";
import { client, base } from "./services/api";
import { Header, Loading } from "./components/UI";
import { Auth } from "./auth/Auth";
import { Dashboard, Editor, Events } from "./pages/Admin";
import { Guest } from "./pages/Guest";
import { Home } from "./pages/Home";
import "@fontsource-variable/nunito-sans/index.css";
import "@fontsource/fraunces/latin-700.css";
import "./style.css";
function Guard() {
  const [id, set] = useState<string | null>();
  useEffect(() => {
    if (!client) {
      set(null);
      return;
    }
    const { data } = client.auth.onAuthStateChange((_, s) =>
      set(s?.user.id ?? null),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  return id === undefined ? (
    <Loading />
  ) : id ? (
    <div key={id}>
      <Outlet />
    </div>
  ) : (
    <Navigate to="/login" replace />
  );
}
function App() {
  const loc = useLocation(),
    admin = /^\/(events|new)/.test(loc.pathname);
  return (
    <MotionConfig reducedMotion="user">
      <Header admin={admin} />
      <motion.main
        key={loc.pathname.split("/").slice(0, 3).join("/")}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <Routes>
          <Route path="/" element={<Home />} />
          {(["login", "register", "reset", "forgot"] as const).map((mode) => (
            <Route
              path={"/" + mode}
              key={mode}
              element={<Auth mode={mode} />}
            />
          ))}
          <Route element={<Guard />}>
            <Route path="/events" element={<Events />} />
            <Route path="/new" element={<Editor />} />
            <Route path="/events/:id/:tab?" element={<Dashboard />} />
          </Route>
          <Route path="/join/:page?" element={<Guest />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </motion.main>
      <div className="snow" aria-hidden>
        {Array.from({ length: 35 }, (_, i) => (
          <span
            key={i}
            style={{
              left: ((i * 43) % 100) + "%",
              animationDelay: -i * 0.73 + "s",
              animationDuration: 9 + (i % 8) + "s",
            }}
          >
            ❄
          </span>
        ))}
      </div>
    </MotionConfig>
  );
}
async function start() {
  const query = new URLSearchParams(location.search);
  if (query.has("code") && client) {
    const { error } = await client.auth.getSession();
    history.replaceState(
      null,
      "",
      base + (error ? "#/login" : query.has("reset") ? "#/reset" : "#/events"),
    );
  }
  createRoot(document.getElementById("root")!).render(
    <HashRouter>
      <App />
    </HashRouter>,
  );
}
start();
