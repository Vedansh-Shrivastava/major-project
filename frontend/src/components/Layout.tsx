import { Link, useNavigate } from "react-router-dom";
import type { ReactNode } from "react";

import { useAuth } from "../context/AuthContext";

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,#fff8ed,transparent_42%),linear-gradient(180deg,#f5efe5_0%,#e8ecdf_100%)] text-slate-950">
      <header className="border-b border-slate-200/70 bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div>
            <Link to="/dashboard" className="font-display text-2xl tracking-tight text-slate-950">
              SmartAttend AI
            </Link>
            <p className="text-sm text-slate-600">Face-powered classroom attendance for teachers and students.</p>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <div className="rounded-full bg-slate-950 px-4 py-2 text-sand">
              {user?.name} · {user?.role}
            </div>
            <button
              className="rounded-full border border-slate-300 px-4 py-2 font-medium text-slate-700 transition hover:border-slate-950 hover:text-slate-950"
              onClick={() => {
                logout();
                navigate("/");
              }}
              type="button"
            >
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-10">{children}</main>
    </div>
  );
}
