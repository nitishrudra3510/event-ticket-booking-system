import { useState, type FormEvent } from "react";
import { ArrowRight, UserPlus } from "lucide-react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getApiErrorMessage } from "../services/api";
import { register } from "../services/auth.service";
import { Button } from "../components/ui/Button";
import { TextField } from "../components/ui/FormField";
import { ErrorState } from "../components/Feedback";

export function RegisterPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (new TextEncoder().encode(password).length > 72) {
      setError("Password must be 72 bytes or fewer.");
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await register({ name, email, password });
      navigate("/login", { replace: true, state: { registered: true } });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Account creation failed."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto grid min-h-[65vh] max-w-5xl items-center gap-8 lg:grid-cols-[0.85fr_1fr]">
      <section className="mx-auto w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-bold uppercase tracking-wider text-orange-600">
          Get started
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight">Create account</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          A few details, then you are ready to discover upcoming events.
        </p>

        {error ? <div className="mt-5"><ErrorState message={error} /></div> : null}

        <form className="mt-6 space-y-4" onSubmit={submit}>
          <TextField
            id="name"
            label="Full name"
            autoComplete="name"
            maxLength={120}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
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
            autoComplete="new-password"
            minLength={1}
            maxLength={72}
            hint="Use a password of up to 72 bytes."
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Button className="w-full" type="submit" disabled={isSubmitting}>
            <UserPlus aria-hidden="true" className="h-4 w-4" />
            {isSubmitting ? "Creating account..." : "Create account"}
            {!isSubmitting ? <ArrowRight aria-hidden="true" className="h-4 w-4" /> : null}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Already have an account?{" "}
          <Link className="font-bold text-orange-700 hover:text-orange-800" to="/login">
            Sign in
          </Link>
        </p>
      </section>

      <section className="hidden rounded-[2rem] bg-orange-100 p-10 lg:block">
        <span className="inline-flex rounded-full bg-white px-4 py-2 text-xs font-bold uppercase tracking-wider text-orange-800">
          Make a little space for fun
        </span>
        <h2 className="mt-8 max-w-md text-5xl font-black leading-tight text-slate-950">
          Good plans start with a ticket.
        </h2>
        <p className="mt-5 max-w-md leading-7 text-slate-700">
          Discover live events, find a new favorite venue, and keep every
          booking in one easy place.
        </p>
      </section>
    </div>
  );
}
