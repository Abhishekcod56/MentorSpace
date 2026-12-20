
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import {
  LogOut,
  Video,
  MessageCircle,
  Code2,
  Copy,
  Plus,
  Loader2,
  Link as LinkIcon,
  RefreshCw,
  Menu,
  X,
  LayoutDashboard,
  CalendarDays,
  UserCircle,
  Users,
  Clock,
  CheckCircle2,
} from "lucide-react";

// Load meetings and, for mentors, the names of assigned students.
async function fetchUserMeetings(role, userId) {
  const meetingColumn =
    role === "mentor" ? "mentor_id" : "student_id";

  const { data, error } = await supabase
    .from("meetings")
    .select("id, mentor_id, student_id, status, created_at")
    .eq(meetingColumn, userId)
    .order("created_at", { ascending: false });

  if (error) throw error;

  const meetingList = data || [];

  if (role !== "mentor") {
    return meetingList;
  }

  const studentIds = [
    ...new Set(
      meetingList
        .map((meeting) => meeting.student_id)
        .filter(Boolean)
    ),
  ];

  if (studentIds.length === 0) {
    return meetingList.map((meeting) => ({
      ...meeting,
      student_name: null,
    }));
  }

  const { data: students, error: studentError } =
    await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", studentIds);

  if (studentError) throw studentError;

  const studentMap = new Map(
    (students || []).map((student) => [
      student.id,
      student.full_name,
    ])
  );

  return meetingList.map((meeting) => ({
    ...meeting,
    student_name: meeting.student_id
      ? studentMap.get(meeting.student_id) || "Student"
      : null,
  }));
}

export default function DashboardPage() {
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [meetings, setMeetings] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedId, setCopiedId] = useState("");
  const [invitationLink, setInvitationLink] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("dashboard");

  useEffect(() => {
    let alive = true;

    async function loadDashboard() {
      try {
        setError("");

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          router.replace("/login");
          return;
        }

        const { data: profileData, error: profileError } =
          await supabase
            .from("profiles")
            .select("id, full_name, role")
            .eq("id", user.id)
            .maybeSingle();

        if (profileError) throw profileError;
        if (!profileData) {
          throw new Error("Your profile was not found.");
        }

        if (!alive) return;

        setUser(user);
        setProfile(profileData);

        const meetingList = await fetchUserMeetings(
          profileData.role,
          user.id
        );

        if (alive) setMeetings(meetingList);
      } catch (err) {
        console.error("Dashboard error:", err);

        if (alive) {
          setError(err.message || "Unable to load dashboard.");
        }
      } finally {
        if (alive) setLoading(false);
      }
    }

    loadDashboard();

    return () => {
      alive = false;
    };
  }, [router]);

  async function refreshMeetings() {
    if (!user || !profile) return;

    try {
      setRefreshing(true);
      setError("");

      const meetingList = await fetchUserMeetings(
        profile.role,
        user.id
      );

      setMeetings(meetingList);
    } catch (err) {
      console.error("Refresh meetings error:", err);
      setError(err.message || "Could not refresh meetings.");
    } finally {
      setRefreshing(false);
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  async function createMeeting() {
    if (!user || profile?.role !== "mentor") return;

    try {
      setCreating(true);
      setError("");

      const { data, error: insertError } = await supabase
        .from("meetings")
        .insert({
          mentor_id: user.id,
          student_id: null,
          status: "pending",
        })
        .select("id, mentor_id, student_id, status, created_at")
        .single();

      if (insertError) throw insertError;

      setMeetings((previous) => [
        { ...data, student_name: null },
        ...previous,
      ]);
    } catch (err) {
      console.error("Meeting creation error:", err);
      setError(err.message || "Could not create meeting.");
    } finally {
      setCreating(false);
    }
  }

  async function copyInvitation(meetingId) {
    const link = `${window.location.origin}/meeting/${meetingId}`;

    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(meetingId);

      setTimeout(() => {
        setCopiedId((current) =>
          current === meetingId ? "" : current
        );
      }, 2000);
    } catch {
      setError("Could not copy the invitation link.");
    }
  }

  function joinInvitation() {
    setError("");

    const value = invitationLink.trim();

    if (!value) {
      setError("Please paste your mentor's invitation link.");
      return;
    }

    try {
      const url = new URL(value);

      if (!["http:", "https:"].includes(url.protocol)) {
        throw new Error("Invalid invitation link.");
      }

      const match = url.pathname.match(
        /^\/meeting\/([0-9a-f-]{36})\/?$/i
      );

      if (!match) {
        throw new Error(
          "This link does not look like a MentorSpace meeting link."
        );
      }

      router.push(`/meeting/${match[1]}`);
    } catch (err) {
      setError(err.message || "Please enter a valid invitation link.");
    }
  }

  function meetingStatus(status) {
    if (status === "pending") return "Pending";
    if (status === "active") return "In Progress";
    if (status === "completed") return "Completed";
    return status;
  }

  function statusClass(status) {
    if (status === "pending") {
      return "bg-amber-100 text-amber-800";
    }

    if (status === "active") {
      return "bg-green-100 text-green-800";
    }

    if (status === "completed") {
      return "bg-slate-100 text-slate-700";
    }

    return "bg-gray-100 text-gray-700";
  }

  function goToMeetings() {
    setActiveSection("meetings");
    setMenuOpen(false);

    document.getElementById("meetings")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  if (loading) {
    return (
      <main className="p-10 text-center">
        Loading dashboard...
      </main>
    );
  }

  if (error && !profile) {
    return (
      <main className="mx-auto max-w-xl p-10 text-center">
        <h2 className="text-2xl font-bold text-red-600">
          Dashboard Error
        </h2>

        <p className="mt-4 text-slate-600">{error}</p>

        <button
          onClick={() => window.location.reload()}
          className="mt-6 rounded-lg bg-indigo-600 px-5 py-3 text-white"
        >
          Try Again
        </button>

        <button
          onClick={logout}
          className="ml-3 rounded-lg border px-5 py-3"
        >
          Logout
        </button>
      </main>
    );
  }

  if (!user || !profile) return null;

  const sidebarLinkClass = (active) =>
    `flex items-center gap-3 rounded-lg px-4 py-3 font-medium transition ${
      active
        ? "bg-indigo-600 text-white"
        : "text-slate-300 hover:bg-slate-800 hover:text-white"
    }`;

  const pendingCount = meetings.filter(
    (meeting) => meeting.status === "pending"
  ).length;

  const activeCount = meetings.filter(
    (meeting) => meeting.status === "active"
  ).length;

  const completedCount = meetings.filter(
    (meeting) => meeting.status === "completed"
  ).length;

  return (
    <main className="min-h-screen bg-slate-50">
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
              onClick={() => {
                setActiveSection("dashboard");
                setMenuOpen(false);
              }}
              className={sidebarLinkClass(
                activeSection === "dashboard"
              )}
            >
              <LayoutDashboard size={19} />
              Dashboard
            </Link>

            <button
              onClick={goToMeetings}
              className={`w-full text-left ${sidebarLinkClass(
                activeSection === "meetings"
              )}`}
            >
              <CalendarDays size={19} />
              My Meetings
            </button>

            <Link
              href="/profile"
              onClick={() => setMenuOpen(false)}
              className={sidebarLinkClass(false)}
            >
              <UserCircle size={19} />
              Profile
            </Link>
          </nav>
        </div>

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
        <header className="flex h-16 items-center gap-4 border-b bg-white px-5 sm:px-8">
          <button
            onClick={() => setMenuOpen(true)}
            className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 md:hidden"
            aria-label="Open menu"
          >
            <Menu size={23} />
          </button>

          <h2 className="text-lg font-bold text-slate-800">
            Dashboard
          </h2>

          <div className="ml-auto text-sm text-slate-500">
            Welcome, {profile.full_name}
          </div>
        </header>

        <section className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">
            {profile.role} dashboard
          </p>

          <h2 className="mt-2 text-3xl font-bold text-slate-900">
            Hello, {profile.full_name}
          </h2>

          <p className="mt-2 text-slate-500">
            Your private one-to-one learning space is ready.
          </p>

          {error && (
            <p className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}

          {/* Features */}
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              [Video, "Live video", "Talk face-to-face"],
              [MessageCircle, "Real-time chat", "Send messages"],
              [Code2, "Shared editor", "Write code together"],
            ].map(([Icon, title, desc]) => (
              <div
                key={title}
                className="rounded-xl border bg-white p-5"
              >
                <Icon className="text-indigo-600" />
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="text-sm text-slate-500">{desc}</p>
              </div>
            ))}
          </div>

          {/* Mentor meetings */}
          {profile.role === "mentor" && (
            <section
              id="meetings"
              className="mt-8 scroll-mt-8 rounded-2xl border bg-white p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xl font-bold">
                    Your meetings
                  </h3>

                  <p className="mt-2 text-sm text-slate-500">
                    Track invitations, see who joined, and enter active sessions.
                  </p>
                </div>

                <button
                  onClick={refreshMeetings}
                  disabled={refreshing}
                  className="flex items-center gap-2 rounded-lg border px-4 py-2 text-sm disabled:opacity-50"
                >
                  <RefreshCw
                    size={16}
                    className={refreshing ? "animate-spin" : ""}
                  />
                  Refresh
                </button>
              </div>

              {/* Meeting statistics */}
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-amber-50 p-4">
                  <Clock className="text-amber-600" size={22} />
                  <p className="mt-2 text-2xl font-bold text-amber-800">
                    {pendingCount}
                  </p>
                  <p className="text-sm text-amber-700">
                    Pending
                  </p>
                </div>

                <div className="rounded-xl bg-green-50 p-4">
                  <Users className="text-green-600" size={22} />
                  <p className="mt-2 text-2xl font-bold text-green-800">
                    {activeCount}
                  </p>
                  <p className="text-sm text-green-700">
                    In Progress
                  </p>
                </div>

                <div className="rounded-xl bg-slate-100 p-4">
                  <CheckCircle2 className="text-slate-600" size={22} />
                  <p className="mt-2 text-2xl font-bold text-slate-800">
                    {completedCount}
                  </p>
                  <p className="text-sm text-slate-600">
                    Completed
                  </p>
                </div>
              </div>

              <button
                onClick={createMeeting}
                disabled={creating}
                className="mt-6 flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 font-semibold text-white disabled:opacity-60"
              >
                {creating ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <Plus size={18} />
                )}
                {creating ? "Creating..." : "Create Meeting"}
              </button>

              {/* Meeting list */}
              <div className="mt-6 space-y-4">
                {meetings.map((meeting) => (
                  <div
                    key={meeting.id}
                    className="rounded-xl border p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="font-semibold text-slate-900">
                        Meeting
                      </p>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClass(
                          meeting.status
                        )}`}
                      >
                        {meetingStatus(meeting.status)}
                      </span>
                    </div>

                    <p className="mt-3 break-all text-xs text-slate-500">
                      Meeting ID: {meeting.id}
                    </p>

                    <div className="mt-4 rounded-lg bg-slate-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Student participant
                      </p>

                      {meeting.student_id ? (
                        <div className="mt-2 flex items-center gap-2">
                          <Users
                            size={18}
                            className="text-indigo-600"
                          />
                          <span className="font-semibold text-slate-800">
                            {meeting.student_name || "Student"}
                          </span>
                        </div>
                      ) : (
                        <p className="mt-2 text-sm text-slate-500">
                          No student currently assigned.
                        </p>
                      )}
                    </div>

                    <p className="mt-3 text-xs text-slate-400">
                      Created:{" "}
                      {new Date(meeting.created_at).toLocaleString()}
                    </p>

                    <button
                      onClick={() => copyInvitation(meeting.id)}
                      className="mt-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-slate-50"
                    >
                      <Copy size={15} />
                      {copiedId === meeting.id
                        ? "Copied!"
                        : "Copy invitation"}
                    </button>

                    {meeting.status === "active" &&
                      meeting.student_id && (
                        <button
                          onClick={() =>
                            router.push(
                              `/meeting/${meeting.id}/room`
                            )
                          }
                          className="mt-3 block w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-700"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Video size={17} />
                            Enter Meeting Room
                          </span>
                        </button>
                      )}

                    {meeting.status === "pending" && (
                      <p className="mt-3 text-xs text-amber-700">
                        Share this invitation with a student. It will
                        become active when a student joins.
                      </p>
                    )}

                    {meeting.status === "completed" && (
                      <p className="mt-3 text-xs text-slate-500">
                        This meeting has ended.
                      </p>
                    )}
                  </div>
                ))}

                {meetings.length === 0 && (
                  <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-500">
                    No meetings created yet. Create your first meeting
                    and share its invitation link with a student.
                  </p>
                )}
              </div>
            </section>
          )}

          {/* Student sections */}
          {profile.role === "student" && (
            <>
              <section className="mt-8 rounded-2xl border bg-white p-6">
                <div className="flex items-center gap-2">
                  <LinkIcon className="text-indigo-600" />
                  <h3 className="text-xl font-bold">
                    Join a Meeting
                  </h3>
                </div>

                <p className="mt-2 text-sm text-slate-500">
                  Paste the invitation link shared by your mentor.
                </p>

                <input
                  type="url"
                  value={invitationLink}
                  onChange={(e) =>
                    setInvitationLink(e.target.value)
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") joinInvitation();
                  }}
                  placeholder="Paste your meeting invitation link here"
                  className="mt-5 w-full rounded-lg border px-4 py-3 outline-none focus:border-indigo-500"
                />

                <button
                  onClick={joinInvitation}
                  className="mt-4 rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700"
                >
                  Join Meeting
                </button>
              </section>

              <section
                id="meetings"
                className="mt-8 scroll-mt-8 rounded-2xl border bg-white p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-xl font-bold">
                    Your joined meetings
                  </h3>

                  <button
                    onClick={refreshMeetings}
                    disabled={refreshing}
                    className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                  >
                    <RefreshCw
                      size={15}
                      className={refreshing ? "animate-spin" : ""}
                    />
                    Refresh
                  </button>
                </div>

                {meetings.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">
                    You haven't joined any meetings yet.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {meetings.map((meeting) => (
                      <div
                        key={meeting.id}
                        className="rounded-xl border p-4"
                      >
                        <p className="break-all text-sm font-medium">
                          Meeting ID: {meeting.id}
                        </p>

                        <p className="mt-1 text-sm text-slate-500">
                          Status: {meetingStatus(meeting.status)}
                        </p>

                        <Link
                          href={`/meeting/${meeting.id}`}
                          className="mt-3 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
                        >
                          Open Meeting
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
