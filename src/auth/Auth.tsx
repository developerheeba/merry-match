import { Link, useNavigate } from "react-router-dom";
import { database, base, fields } from "../services/api";
import { Input, useAction } from "../components/UI";
const titles = {
  login: "Organizer login",
  register: "Create your account",
  forgot: "Forgot password?",
  reset: "Reset password",
};
export function Auth({ mode }: { mode: keyof typeof titles }) {
  const { busy, notice, run } = useAction(),
    nav = useNavigate();
  return (
    <form
      className="panel narrow stack"
      onSubmit={(ev) => {
        ev.preventDefault();
        const { email, password } = fields(ev.currentTarget);
        const raw =
          new FormData(ev.currentTarget).get("password")?.toString() ||
          password;
        run(async () => {
          const auth = database().auth;
          if (mode === "forgot") {
            const { error } = await auth.resetPasswordForEmail(email, {
              redirectTo: base + "?reset=1",
            });
            if (error) throw error;
            return;
          }
          if (mode === "reset") {
            const { error } = await auth.updateUser({ password: raw });
            if (error) throw error;
            nav("/events");
            return;
          }
          const { error, data } =
            mode === "register"
              ? await auth.signUp({
                  email,
                  password: raw,
                  options: { emailRedirectTo: base },
                })
              : await auth.signInWithPassword({ email, password: raw });
          if (error) throw error;
          if (data.session) nav("/events");
        }, "Check your email to continue in this browser.");
      }}
    >
      <h2>{titles[mode]}</h2>
      {mode !== "reset" && <Input label="Email" name="email" type="email" />}
      {mode !== "forgot" && (
        <Input
          name="password"
          label={mode === "reset" ? "New password" : "Password"}
          type="password"
          minLength={mode === "login" ? 1 : 8}
        />
      )}
      <button disabled={busy}>
        {mode === "forgot" ? "Send reset link" : titles[mode]}
      </button>
      {mode === "login" ? (
        <div className="row">
          <Link to="/forgot">Forgot password?</Link>
          <Link to="/register">Register</Link>
        </div>
      ) : (
        <Link to="/login">Back to login</Link>
      )}
      {notice}
    </form>
  );
}
