
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { supabase } from "../../lib/supabase";

export default function RegisterPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState("student");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();

    setError("");
    setNotice("");
    setLoading(true);

    if (password.length < 8) {
      setLoading(false);
      return setError("Password must contain at least 8 characters.");
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: name.trim(),
          role,
        },
      },
    });

    setLoading(false);

    if (error) return setError(error.message);

    if (data.session) {
      router.push("/dashboard");
    } else {
      setNotice(
        "Registration submitted. Check your email to confirm your account, then log in."
      );
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg"
      >


        <h1 className="mt-4 text-3xl font-bold">
          Create account
        </h1>

        <p className="mt-2 text-slate-500">
          Register as a mentor or student.
        </p>

        {/* Full name */}
        <label className="mt-6 block text-sm font-medium">
          Full name
        </label>

        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-2 w-full rounded-lg border p-3 outline-none focus:border-indigo-500"
          placeholder="Enter your full name"
        />

        {/* Email */}
        <label className="mt-4 block text-sm font-medium">
          Email
        </label>

        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-2 w-full rounded-lg border p-3 outline-none focus:border-indigo-500"
          placeholder="Enter your email"
        />

        {/* Password */}
        <label className="mt-4 block text-sm font-medium">
          Password
        </label>

        <div className="relative mt-2">
          <input
            required
            minLength={8}
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            style={{ WebkitAppearance: "none", appearance: "none" }}
            className="w-full rounded-lg border p-3 pr-12 outline-none focus:border-indigo-500"
            placeholder="At least 8 characters"
          />

          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-indigo-600"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? (
              <Eye size={20} />
            ) : (
              <EyeOff size={20} />
            )}
          </button>
        </div>

        {/* Role */}
        <label className="mt-4 block text-sm font-medium">
          Register as
        </label>

        <select
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="mt-2 w-full rounded-lg border bg-white p-3 outline-none focus:border-indigo-500"
        >
          <option value="student">Student</option>
          <option value="mentor">Mentor</option>
        </select>

        {/* Error */}
        {error && (
          <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {/* Success notice */}
        {notice && (
          <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">
            {notice}
          </p>
        )}

        {/* Register button */}
        <button
          disabled={loading}
          className="mt-6 w-full rounded-lg bg-indigo-600 p-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {loading ? "Creating..." : "Register"}
        </button>

        <p className="mt-5 text-center text-sm text-slate-500">
          Already registered?{" "}
          <Link
            className="font-semibold text-indigo-600"
            href="/login"
          >
            Login
          </Link>
        </p>
      </form>
    </main>
  );
}
