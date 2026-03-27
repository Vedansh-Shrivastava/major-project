import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import { getApiError } from "../lib/api";
import type { Role } from "../lib/types";

export default function LandingPage() {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("student");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register({ name, email, password, role });
      }
      navigate("/dashboard");
    } catch (submitError) {
      setError(getApiError(submitError, "Unable to continue."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,#fff7e9,transparent_34%),radial-gradient(circle_at_top_right,#b8dfd4,transparent_30%),linear-gradient(180deg,#f4ede2_0%,#e2e8d8_100%)] px-6 py-10 text-slate-950 lg:px-12">
      <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="flex flex-col justify-between rounded-[2.5rem] border border-white/60 bg-slate-950 p-8 text-white shadow-card lg:p-12">
          <div>
            <p className="text-xs uppercase tracking-[0.35em] text-mint">SmartAttend AI</p>
            <h1 className="mt-5 max-w-2xl font-display text-5xl leading-tight lg:text-7xl">
              Attendance that feels as fast as a glance, not a roll call.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-300">
              Teachers launch live sessions. Students join with a class code, enroll their face once, and check in through a short anti-spoof scan.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-[1.6rem] border border-white/10 bg-white/5 p-5">
              <p className="text-xs uppercase tracking-[0.25em] text-mint">For teachers</p>
              <p className="mt-3 text-sm text-slate-300">Create course sections, share join codes, start attendance sessions, and review logs.</p>
            </div>
            <div className="rounded-[1.6rem] border border-white/10 bg-white/5 p-5">
              <p className="text-xs uppercase tracking-[0.25em] text-mint">For students</p>
              <p className="mt-3 text-sm text-slate-300">Join multiple classes, self-enroll, and mark attendance in seconds from the browser.</p>
            </div>
            <div className="rounded-[1.6rem] border border-white/10 bg-white/5 p-5">
              <p className="text-xs uppercase tracking-[0.25em] text-mint">Privacy aware</p>
              <p className="mt-3 text-sm text-slate-300">The MVP stores embeddings and validation metadata only, not raw images.</p>
            </div>
          </div>
        </section>

        <section className="rounded-[2.5rem] border border-white/70 bg-white/85 p-8 shadow-card backdrop-blur lg:p-10">
          <div className="flex gap-3 text-sm font-semibold">
            <button
              type="button"
              className={`rounded-full px-4 py-2 ${mode === "login" ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-600"}`}
              onClick={() => setMode("login")}
            >
              Sign in
            </button>
            <button
              type="button"
              className={`rounded-full px-4 py-2 ${mode === "register" ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-600"}`}
              onClick={() => setMode("register")}
            >
              Create account
            </button>
          </div>

          <div className="mt-8">
            <h2 className="font-display text-3xl text-slate-950">{mode === "login" ? "Welcome back" : "Start your classroom"}</h2>
            <p className="mt-2 text-sm text-slate-600">
              {mode === "login"
                ? "Use the email and password tied to your SmartAttend account."
                : "Choose whether you are creating a teacher or student account."}
            </p>
          </div>

          <form className="mt-8 space-y-4" onSubmit={(event) => void handleSubmit(event)}>
            {mode === "register" ? (
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">Full name</span>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none transition focus:border-accent"
                />
              </label>
            ) : null}

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">Email</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none transition focus:border-accent"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-700">Password</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={8}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none transition focus:border-accent"
              />
            </label>

            {mode === "register" ? (
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">Role</span>
                <select
                  value={role}
                  onChange={(event) => setRole(event.target.value as Role)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none transition focus:border-accent"
                >
                  <option value="student">Student</option>
                  <option value="teacher">Teacher</option>
                </select>
              </label>
            ) : null}

            {error ? <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full bg-accent px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-950 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {busy ? "Working..." : mode === "login" ? "Sign in" : "Create account"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

