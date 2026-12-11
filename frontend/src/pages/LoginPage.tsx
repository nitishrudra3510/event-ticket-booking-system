import { useState, type FormEvent } from "react";
import { ArrowRight, Ticket } from "lucide-react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/api";
import { Button } from "../components/ui/Button";
import { TextField } from "../components/ui/FormField";
import { ErrorState } from "../components/Feedback";

interface LoginLocationState {
  from?: { pathname?: string };
  registered?: boolean;
}

export function LoginPage() {
  const { user, login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const state = location.state as LoginLocationState | null;

  if (user) return <Navigate to="/" replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await login(email, password);
      navigate(state?.from?.pathname ?? "/", { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Sign in failed."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto grid min-h-[65vh] max-w-5xl items-center gap-8 lg:grid-cols-[1fr_0.85fr]">
      <section className="hidden rounded-[2rem] bg-slate-950 p-10 text-white lg:block">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-orange-400 text-slate-950">
          <Ticket aria-hidden="true" className="h-6 w-6" />
        </div>
        <p className="mt-12 text-sm font-bold uppercase tracking-[0.2em] text-orange-300">
          Your next night out
        </p>
        <h1 className="mt-4 max-w-md text-5xl font-black leading-tight">
          Find your people. Find your thing.
        </h1>
        <p className="mt-5 max-w-sm leading-7 text-slate-300">
          Sign in to book a seat, keep your plans together, and make the most of
          what is happening nearby.
        </p>
      </section>

      <section className="mx-auto w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-bold uppercase tracking-wider text-orange-600">
          Welcome back
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight">Sign in</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Use the email and password linked to your account.
        </p>

        {state?.registered ? (
          <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
            Your account is ready. Sign in to continue.
          </p>
        ) : null}
        {error ? <div className="mt-5"><ErrorState message={error} /></div> : null}

        <form className="mt-6 space-y-4" onSubmit={submit}>
          <TextField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <TextField
            id="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            minLength={1}
            maxLength={72}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Button className="w-full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Signing in..." : "Sign in"}
            {!isSubmitting ? <ArrowRight aria-hidden="true" className="h-4 w-4" /> : null}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          New here?{" "}
          <Link className="font-bold text-orange-700 hover:text-orange-800" to="/register">
            Create an account
          </Link>
        </p>
      </section>
    </div>
  );
}
