
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  UserCircle,
  LogOut,
  Menu,
  X,
  LayoutDashboard,
  CalendarDays,
} from "lucide-react";
import { supabase } from "../../lib/supabase";

export default function ProfilePage() {
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);

  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(true);
  const [savingName, setSavingName] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let alive = true;

    async function loadProfile() {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          router.replace("/login");
          return;
        }

        const { data, error: profileError } = await supabase
          .from("profiles")
          .select("id, full_name, role")
          .eq("id", user.id)
          .single();

        if (profileError) throw profileError;

        if (!alive) return;

        setUser(user);
        setProfile(data);
        setName(data.full_name || "");
      } catch (err) {
        if (alive) {
          setError(err.message || "Could not load your profile.");
        }
      } finally {
        if (alive) setLoading(false);
      }
    }

    loadProfile();

    return () => {
      alive = false;
    };
  }, [router]);

  async function updateName(e) {
    e.preventDefault();

    setError("");
    setSuccess("");

    const trimmedName = name.trim();

    if (!trimmedName) {
      setError("Please enter your full name.");
      return;
    }

    try {
      setSavingName(true);

      const { error: updateError } = await supabase
        .from("profiles")
        .update({ full_name: trimmedName })
        .eq("id", user.id);

      if (updateError) throw updateError;

      setProfile((previous) => ({
        ...previous,
        full_name: trimmedName,
      }));

      setName(trimmedName);
      setSuccess("Your name has been updated successfully.");
    } catch (err) {
      setError(err.message || "Could not update your name.");
    } finally {
      setSavingName(false);
    }
  }

  async function updatePassword(e) {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (password.length < 8) {
      setError("Your password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    try {
      setSavingPassword(true);

      const { error: updateError } = await supabase.auth.updateUser({
        password: password,
      });

      if (updateError) throw updateError;

      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setShowConfirmPassword(false);

      setSuccess("Your password has been changed successfully.");
    } catch (err) {
      setError(err.message || "Could not change your password.");
    } finally {
      setSavingPassword(false);
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-slate-600">Loading your profile...</p>
      </main>
    );
  }

  if (!profile || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5">
        <div className="rounded-xl bg-white p-8 text-center shadow">
          <p className="text-red-600">
            {error || "Unable to load your profile."}
          </p>

          <button
            onClick={logout}
            className="mt-5 rounded-lg bg-indigo-600 px-5 py-3 text-white"
          >
            Back to Login
          </button>
        </div>
      </main>
    );
  }

  const sidebarLinkClass = (active) =>
    `flex items-center gap-3 rounded-lg px-4 py-3 font-medium transition ${
      active
        ? "bg-indigo-600 text-white"
        : "text-slate-300 hover:bg-slate-800 hover:text-white"
    }`;

  return (
    <main className="min-h-screen bg-slate-50">
      {/* Mobile overlay */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-800 bg-slate-950 text-white transition-transform duration-300 ${
          menuOpen ? "translate-x-0" : "-translate-x-full"
        } md:translate-x-0`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
          <h1 className="text-xl font-bold">
            <span className="text-indigo-400">Mentor</span>Space
          </h1>

          <button
            onClick={() => setMenuOpen(false)}
            className="rounded-lg p-2 hover:bg-slate-800 md:hidden"
            aria-label="Close menu"
          >
            <X size={21} />
          </button>
        </div>

        <div className="px-5 py-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Main menu
          </p>

          <nav className="mt-4 space-y-2">
            <Link
              href="/dashboard"
              onClick={() => setMenuOpen(false)}
              className={sidebarLinkClass(false)}
            >
              <LayoutDashboard size={19} />
              Dashboard
            </Link>

            <Link
              href="/dashboard#meetings"
              onClick={() => setMenuOpen(false)}
              className={sidebarLinkClass(false)}
            >
              <CalendarDays size={19} />
              My Meetings
            </Link>

            <Link
              href="/profile"
              onClick={() => setMenuOpen(false)}
              className={sidebarLinkClass(true)}
            >
              <UserCircle size={19} />
              Profile
            </Link>
          </nav>
        </div>

        {/* Logout at bottom */}
        <div className="mt-auto border-t border-slate-800 p-5">
          <button
            onClick={logout}
            className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-red-300 transition hover:bg-red-500/10 hover:text-red-200"
          >
            <LogOut size={19} />
            Logout
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="min-h-screen md:ml-64">
        {/* Top header */}
        <header className="flex h-16 items-center gap-4 border-b bg-white px-5 sm:px-8">
          <button
            onClick={() => setMenuOpen(true)}
            className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 md:hidden"
            aria-label="Open menu"
          >
            <Menu size={23} />
          </button>

          <h2 className="text-lg font-bold text-slate-800">
            My Profile
          </h2>

          <div className="ml-auto text-sm text-slate-500">
            Welcome, {profile.full_name}
          </div>
        </header>

        <section className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
          {/* Profile heading */}
          <div className="flex items-center gap-3">
            <UserCircle size={42} className="text-indigo-600" />

            <div>
              <h1 className="text-3xl font-bold text-slate-900">
                My Profile
              </h1>

              <p className="mt-1 text-sm text-slate-500">
                Manage your account information and password.
              </p>
            </div>
          </div>

          {/* Messages */}
          {error && (
            <div className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {success && (
            <div className="mt-6 rounded-lg bg-green-50 p-4 text-sm text-green-700">
              {success}
            </div>
          )}

          {/* Account information */}
          <section className="mt-8 rounded-2xl border bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">
              Account Information
            </h2>

            <div className="mt-5">
              <label className="block text-sm font-medium text-slate-700">
                Email address
              </label>

              <input
                type="email"
                value={user.email || ""}
                disabled
                className="mt-2 w-full rounded-lg border bg-slate-100 p-3 text-slate-500"
              />
            </div>

            <div className="mt-4">
              <label className="block text-sm font-medium text-slate-700">
                Account type
              </label>

              <input
                type="text"
                value={profile.role}
                disabled
                className="mt-2 w-full rounded-lg border bg-slate-100 p-3 capitalize text-slate-500"
              />
            </div>
          </section>

          {/* Update name */}
          <section className="mt-6 rounded-2xl border bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">
              Update Name
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Change the name displayed on your MentorSpace account.
            </p>

            <form onSubmit={updateName}>
              <label className="mt-5 block text-sm font-medium text-slate-700">
                Full name
              </label>

              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your full name"
                className="mt-2 w-full rounded-lg border p-3 outline-none focus:border-indigo-500"
              />

              <button
                type="submit"
                disabled={savingName}
                className="mt-5 rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {savingName ? "Saving..." : "Update Name"}
              </button>
            </form>
          </section>

          {/* Change password */}
          <section className="mt-6 rounded-2xl border bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">
              Change Password
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Choose a new password with at least 8 characters.
            </p>

            <form onSubmit={updatePassword}>
              {/* New password */}
              <label className="mt-5 block text-sm font-medium text-slate-700">
                New password
              </label>

              <div className="relative mt-2">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full rounded-lg border p-3 pr-12 outline-none focus:border-indigo-500"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-indigo-600"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff size={20} />
                  ) : (
                    <Eye size={20} />
                  )}
                </button>
              </div>

              {/* Confirm password */}
              <label className="mt-4 block text-sm font-medium text-slate-700">
                Confirm new password
              </label>

              <div className="relative mt-2">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Enter new password again"
                  className="w-full rounded-lg border p-3 pr-12 outline-none focus:border-indigo-500"
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword(!showConfirmPassword)
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-indigo-600"
                  aria-label={
                    showConfirmPassword ? "Hide password" : "Show password"
                  }
                >
                  {showConfirmPassword ? (
                    <EyeOff size={20} />
                  ) : (
                    <Eye size={20} />
                  )}
                </button>
              </div>

              <button
                type="submit"
                disabled={savingPassword}
                className="mt-5 rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {savingPassword ? "Changing..." : "Change Password"}
              </button>
            </form>
          </section>
        </section>
      </div>
    </main>
  );
}
