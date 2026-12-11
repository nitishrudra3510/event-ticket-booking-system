import { ShieldAlert } from "lucide-react";
import { LinkButton } from "../components/ui/LinkButton";

export function ForbiddenPage() {
  return (
    <section className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-orange-50 text-orange-700">
        <ShieldAlert aria-hidden="true" className="h-7 w-7" />
      </span>
      <h1 className="mt-5 text-2xl font-black">This area is for organizers</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        Your account does not have permission to manage events.
      </p>
      <LinkButton to="/" className="mt-6">
        Back to events
      </LinkButton>
    </section>
  );
}
