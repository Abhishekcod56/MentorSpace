
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";

export default function MeetingInvitationPage() {
  const params = useParams();
  const router = useRouter();
  const meetingId = params.id;

  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [meeting, setMeeting] = useState(null);

  useEffect(() => {
    let alive = true;

    async function checkMeeting() {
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

        const { data: profile, error: profileError } =
          await supabase
            .from("profiles")
            .select("id, full_name, role")
            .eq("id", user.id)
            .single();

        if (profileError) throw profileError;

        if (profile.role === "student") {
          const { error: joinError } = await supabase.rpc(
            "join_meeting",
            { p_meeting_id: meetingId }
          );

          if (joinError) throw joinError;
        } else if (profile.role !== "mentor") {
          throw new Error("Your account role is not allowed.");
        }

        const { data: meetingData, error: meetingError } =
          await supabase
            .from("meetings")
            .select("id, mentor_id, student_id, status")
            .eq("id", meetingId)
            .single();

        if (meetingError) throw meetingError;

        if (
          meetingData.mentor_id !== user.id &&
          meetingData.student_id !== user.id
        ) {
          throw new Error("You are not a participant in this meeting.");
        }

        if (meetingData.status !== "active") {
          throw new Error("This meeting is not active yet.");
        }

        if (alive) {
          setMeeting(meetingData);
          setMessage("Your meeting is ready!");
        }
      } catch (err) {
        console.error("Meeting invitation error:", err);

        if (alive) {
          setMessage(err.message || "Unable to open this meeting.");
        }
      } finally {
        if (alive) setLoading(false);
      }
    }

    if (meetingId) checkMeeting();

    return () => {
      alive = false;
    };
  }, [meetingId, router]);

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-950 p-10 text-center text-white">
        Checking your meeting invitation...
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-white">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center">
        <h1 className="mb-4 text-2xl font-bold">
          MentorSpace Meeting
        </h1>

        <p className="mb-5 text-sm text-slate-300">
          {message}
        </p>

        {meeting && (
          <>
            <p className="mb-5 text-xs text-slate-400">
              Meeting ID: {meeting.id}
            </p>

            <button
              onClick={() =>
                router.push(`/meeting/${meeting.id}/room`)
              }
              className="w-full rounded-lg bg-indigo-600 px-5 py-3 font-semibold hover:bg-indigo-500"
            >
              Enter Meeting Room
            </button>
          </>
        )}

        <button
          onClick={() => router.push("/dashboard")}
          className="mt-4 w-full rounded-lg bg-slate-800 px-5 py-3 text-sm"
        >
          Back to Dashboard
        </button>
      </div>
    </main>
  );
}
