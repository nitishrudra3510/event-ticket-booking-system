import { useState } from "react";
import {
  CalendarDays,
  LogIn,
  LogOut,
  Menu,
  Ticket,
  UserRound,
  X
} from "lucide-react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
    isActive
      ? "bg-orange-50 text-orange-700"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
  }`;

export function SiteHeader() {
  const { user, logout } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const navigate = useNavigate();

  function signOut() {
    logout();
    setIsMenuOpen(false);
    navigate("/");
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex min-h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-slate-950"
          aria-label="Gather home"
        >
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-slate-950 text-orange-400">
            <Ticket aria-hidden="true" className="h-5 w-5" />
          </span>
          <span className="text-xl font-black tracking-tight">gather<span className="text-orange-500">.</span></span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
          <NavLink to="/" end className={linkClass}>
            Discover
          </NavLink>
          {user ? (
            <NavLink to="/my-bookings" className={linkClass}>
              My bookings
            </NavLink>
          ) : null}
          {user?.role === "ADMIN" ? (
            <NavLink to="/admin" className={linkClass}>
              Admin
            </NavLink>
          ) : null}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <>
              <span className="hidden max-w-40 truncate text-sm text-slate-500 lg:block">
                {user.name}
              </span>
              <button
                type="button"
                onClick={signOut}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-950"
              >
                <LogOut aria-hidden="true" className="h-4 w-4" />
                Sign out
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className={linkClass}>
                Sign in
              </NavLink>
              <Link
                to="/register"
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <UserRound aria-hidden="true" className="h-4 w-4" />
                Create account
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          aria-label={isMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={isMenuOpen}
          onClick={() => setIsMenuOpen((open) => !open)}
          className="grid h-11 w-11 place-items-center rounded-xl text-slate-700 hover:bg-slate-100 md:hidden"
        >
          {isMenuOpen ? (
            <X aria-hidden="true" className="h-5 w-5" />
          ) : (
            <Menu aria-hidden="true" className="h-5 w-5" />
          )}
        </button>
      </div>

      {isMenuOpen ? (
        <nav className="grid gap-1 border-t border-slate-100 px-4 py-3 md:hidden" aria-label="Mobile navigation">
          <NavLink onClick={() => setIsMenuOpen(false)} to="/" end className={linkClass}>
            <CalendarDays aria-hidden="true" className="mr-2 inline h-4 w-4" />
            Discover
          </NavLink>
          {user ? (
            <>
              <NavLink onClick={() => setIsMenuOpen(false)} to="/my-bookings" className={linkClass}>
                My bookings
              </NavLink>
              {user.role === "ADMIN" ? (
                <NavLink onClick={() => setIsMenuOpen(false)} to="/admin" className={linkClass}>
                  Admin dashboard
                </NavLink>
              ) : null}
              <button
                type="button"
                onClick={signOut}
                className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                <LogOut aria-hidden="true" className="h-4 w-4" />
                Sign out
              </button>
            </>
          ) : (
            <>
              <NavLink onClick={() => setIsMenuOpen(false)} to="/login" className={linkClass}>
                <LogIn aria-hidden="true" className="mr-2 inline h-4 w-4" />
                Sign in
              </NavLink>
              <NavLink onClick={() => setIsMenuOpen(false)} to="/register" className={linkClass}>
                Create account
              </NavLink>
            </>
          )}
        </nav>
      ) : null}
    </header>
  );
}
