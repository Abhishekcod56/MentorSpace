
"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { io } from "socket.io-client";
import { supabase } from "../lib/supabase";
import { useRouter } from "next/navigation";
import {
  Send,
  LogOut,
  Video,
  VideoOff,
  Mic,
  MicOff,
} from "lucide-react";

const Editor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
});

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL;

const DEFAULT_CODE =
  "// Start coding together\nconsole.log('Hello, MentorSpace!');";

export default function Room({ meetingId }) {
  const router = useRouter();

  const socketRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  // Monaco editor references for remote cursor decorations.
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const remoteDecorationsRef = useRef([]);
  const remoteCursorRef = useRef(null);
  const lastRemoteCodeRef = useRef(null);

  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [code, setCode] = useState(DEFAULT_CODE);
  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [status, setStatus] = useState("Connecting...");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function clearRemoteCursor() {
    if (editorRef.current) {
      remoteDecorationsRef.current =
        editorRef.current.deltaDecorations(
          remoteDecorationsRef.current,
          []
        );
    }

    remoteCursorRef.current = null;
  }

  function showRemoteCursor(cursor) {
    remoteCursorRef.current = cursor;

    const editor = editorRef.current;
    const monaco = monacoRef.current;

    if (!editor || !monaco || !cursor) return;

    const model = editor.getModel();
    if (!model) return;

    const lineNumber = Math.max(
      1,
      Math.min(cursor.lineNumber, model.getLineCount())
    );

    const column = Math.max(
      1,
      Math.min(
        cursor.column,
        model.getLineMaxColumn(lineNumber)
      )
    );

    const role =
      cursor.role === "mentor" ? "mentor" : "student";

    const label =
      cursor.full_name ||
      (role === "mentor" ? "Mentor" : "Student");

    const range = new monaco.Range(
      lineNumber,
      column,
      lineNumber,
      column
    );

    remoteDecorationsRef.current =
      editor.deltaDecorations(
        remoteDecorationsRef.current,
        [
          {
            range,
            options: {
              beforeContentClassName:
                `remote-cursor-${role}-caret`,
              after: {
                content: ` ${label} (${role})`,
                inlineClassName:
                  `remote-cursor-${role}-label`,
              },
              hoverMessage: {
                value: `${label} (${role})`,
              },
            },
          },
        ]
      );
  }

  function handleEditorMount(editor, monaco) {
    editorRef.current = editor;
    monacoRef.current = monaco;

    // Show the remote cursor if it arrived before Monaco mounted.
    if (remoteCursorRef.current) {
      showRemoteCursor(remoteCursorRef.current);
    }

    // Send our cursor position to the other participant.
    editor.onDidChangeCursorPosition((event) => {
      const socket = socketRef.current;

      if (!socket?.connected) return;

      socket.emit("cursor-update", {
        lineNumber: event.position.lineNumber,
        column: event.position.column,
      });
    });
  }

  useEffect(() => {
    let socket;
    let mounted = true;
    let mediaReady = false;
    let peerReady = false;
    let offerSent = false;

    const pendingCandidates = [];

    async function start() {
      try {
        if (!meetingId) {
          throw new Error("Meeting ID is missing from the URL.");
        }

        if (!BACKEND) {
          throw new Error("Backend URL is not configured.");
        }

        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        if (!session) {
          router.replace("/login");
          return;
        }

        const { data: profileData, error: profileError } =
          await supabase
            .from("profiles")
            .select("id, full_name, role")
            .eq("id", session.user.id)
            .single();

        if (profileError) throw profileError;

        if (!mounted) return;

        setUser(session.user);
        setProfile(profileData);

        const pc = new RTCPeerConnection({
          iceServers: [
            { urls: "stun:stun.l.google.com:19302" },
          ],
        });

        pcRef.current = pc;

        pc.ontrack = (event) => {
          if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject =
              event.streams[0];
          }
        };

        pc.onicecandidate = (event) => {
          if (
            event.candidate &&
            socketRef.current?.connected
          ) {
            socketRef.current.emit(
              "webrtc-ice",
              event.candidate
            );
          }
        };

        async function maybeCreateOffer() {
          if (
            !mounted ||
            !peerReady ||
            !mediaReady ||
            profileData.role !== "mentor" ||
            offerSent ||
            pc.signalingState !== "stable"
          ) {
            return;
          }

          try {
            offerSent = true;

            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);

            socketRef.current?.emit(
              "webrtc-offer",
              offer
            );
          } catch (err) {
            offerSent = false;
            console.error("Could not create video offer:", err);
          }
        }

        socket = io(BACKEND, {
          auth: { token: session.access_token },
        });

        socketRef.current = socket;

        socket.on("connect", () => {
          if (!mounted) return;

          setStatus("Connected to server. Joining your meeting...");

          socket.emit("join-room", { roomId: meetingId });
        });

        socket.on("connect_error", (err) => {
          if (!mounted) return;

          setStatus("Connection failed");
          setError(
            err.message || "Could not connect to the room server."
          );
        });

        socket.on("disconnect", () => {
          if (!mounted) return;

          setConnected(false);
          setStatus("Disconnected from room server");
        });

        socket.on("room-error", (msg) => {
          if (!mounted) return;

          setError(msg);
          setBusy(false);
          setConnected(false);
        });

        socket.on("room-ready", ({ history, code: savedCode }) => {
          if (!mounted) return;

          setMessages(history || []);

          if (typeof savedCode === "string") {
            lastRemoteCodeRef.current = savedCode;
            setCode(savedCode);
          }

          setConnected(true);
          setBusy(false);
          setError("");
          setStatus("Joined your private meeting");
        });

        socket.on("receive-message", (item) => {
          if (!mounted) return;

          setMessages((prev) => {
            if (prev.some((existing) => existing.id === item.id)) {
              return prev;
            }

            return [...prev, item];
          });
        });

        socket.on("code-update", (nextCode) => {
          if (!mounted || typeof nextCode !== "string") return;

          lastRemoteCodeRef.current = nextCode;
          setCode(nextCode);
        });

        socket.on("remote-cursor", (cursor) => {
          if (mounted) {
            showRemoteCursor(cursor);
          }
        });

        socket.on("remote-cursor-clear", () => {
          if (mounted) {
            clearRemoteCursor();
          }
        });

        socket.on("peer-ready", async () => {
          if (!mounted) return;

          peerReady = true;
          setStatus("Another participant is in the meeting");

          await maybeCreateOffer();
        });

        socket.on("peer-left", () => {
          if (!mounted) return;

          peerReady = false;
          setStatus("The other participant disconnected");
          clearRemoteCursor();
        });

        socket.on("student-left", () => {
          if (!mounted) return;

          setMessages([]);
          lastRemoteCodeRef.current = DEFAULT_CODE;
          setCode(DEFAULT_CODE);
          clearRemoteCursor();

          setStatus(
            "Student left. Waiting for another student to join."
          );
        });

        socket.on("meeting-left", () => {
          if (!mounted) return;

          setBusy(false);
          router.push("/dashboard");
        });

        socket.on("meeting-ended", () => {
          if (!mounted) return;

          setStatus("The mentor has ended this meeting.");
          setBusy(false);
          router.push("/dashboard");
        });

        socket.on("webrtc-offer", async (offer) => {
          try {
            if (!pcRef.current) return;

            await pc.setRemoteDescription(
              new RTCSessionDescription(offer)
            );

            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);

            socket.emit("webrtc-answer", answer);

            while (pendingCandidates.length > 0) {
              await pc.addIceCandidate(
                pendingCandidates.shift()
              );
            }
          } catch (err) {
            console.error("Video offer error:", err);
          }
        });

        socket.on("webrtc-answer", async (answer) => {
          try {
            if (!pc.currentRemoteDescription) {
              await pc.setRemoteDescription(
                new RTCSessionDescription(answer)
              );

              while (pendingCandidates.length > 0) {
                await pc.addIceCandidate(
                  pendingCandidates.shift()
                );
              }
            }
          } catch (err) {
            console.error("Video answer error:", err);
          }
        });

        socket.on("webrtc-ice", async (candidate) => {
          try {
            const ice = new RTCIceCandidate(candidate);

            if (pc.remoteDescription) {
              await pc.addIceCandidate(ice);
            } else {
              pendingCandidates.push(ice);
            }
          } catch (err) {
            console.error("ICE candidate error:", err);
          }
        });

        // Camera and microphone are optional for joining.
        try {
          const stream =
            await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: true,
            });

          if (!mounted) {
            stream.getTracks().forEach((track) => track.stop());
            return;
          }

          localStreamRef.current = stream;

          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }

          stream.getTracks().forEach((track) => {
            pc.addTrack(track, stream);
          });

          mediaReady = true;
          await maybeCreateOffer();
        } catch (mediaError) {
          console.error(
            "Camera/microphone unavailable:",
            mediaError
          );

          mediaReady = true;

          if (mounted) {
            setError(
              "You joined the meeting, but camera/microphone access is unavailable. Allow access to use video calling."
            );
          }

          await maybeCreateOffer();
        }
      } catch (err) {
        console.error("Room startup error:", err);

        if (mounted) {
          setError(
            err.message || "Could not open the meeting room."
          );
          setStatus("Room connection failed");
        }
      }
    }

    start();

    return () => {
      mounted = false;

      if (socket) socket.disconnect();

      socketRef.current = null;

      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }

      if (localStreamRef.current) {
        localStreamRef.current
          .getTracks()
          .forEach((track) => track.stop());

        localStreamRef.current = null;
      }

      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = null;
      }

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
    };
  }, [router, meetingId]);

  function sendMessage(e) {
    e.preventDefault();

    if (
      !message.trim() ||
      !socketRef.current ||
      !connected
    ) {
      return;
    }

    socketRef.current.emit("send-message", {
      text: message.trim(),
    });

    setMessage("");
  }

  function updateCode(value) {
    const nextCode = value || "";

    // Avoid echoing a code update received from the other participant.
    if (lastRemoteCodeRef.current === nextCode) {
      lastRemoteCodeRef.current = null;
      setCode(nextCode);
      return;
    }

    setCode(nextCode);

    if (connected) {
      socketRef.current?.emit("code-update", nextCode);
    }
  }

  function toggleMic() {
    const track =
      localStreamRef.current?.getAudioTracks()[0];

    if (track) {
      track.enabled = !track.enabled;
      setMuted(!track.enabled);
    }
  }

  function toggleCamera() {
    const track =
      localStreamRef.current?.getVideoTracks()[0];

    if (track) {
      track.enabled = !track.enabled;
      setCameraOff(!track.enabled);
    }
  }

  function leaveMeeting() {
    if (!connected || busy) return;

    setBusy(true);
    setError("");
    setStatus("Leaving meeting...");

    socketRef.current?.emit("leave-meeting");
  }

  function endMeeting() {
    if (!connected || busy) return;

    const confirmed = window.confirm(
      "End this meeting for both the mentor and student? The student will be sent back to the dashboard."
    );

    if (!confirmed) return;

    setBusy(true);
    setError("");
    setStatus("Ending meeting...");

    socketRef.current?.emit("end-meeting", {
  roomId: meetingId,
});
  }

  if (!meetingId) {
    return (
      <main className="p-10 text-center text-white">
        Meeting ID is missing.
      </main>
    );
  }

  if (!user || !profile) {
    return (
      <main className="p-10 text-center text-white">
        Loading private meeting...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white">
      <style jsx global>{`
        .monaco-editor .remote-cursor-mentor-caret::before {
          border-left: 2px solid #f59e0b;
          height: 1.25em;
          margin-left: -1px;
        }

        .monaco-editor .remote-cursor-student-caret::before {
          border-left: 2px solid #22c55e;
          height: 1.25em;
          margin-left: -1px;
        }

        .monaco-editor .remote-cursor-mentor-label {
          background: #92400e;
          color: #ffffff;
          border-radius: 3px;
          padding: 2px 4px;
          font-size: 11px;
        }

        .monaco-editor .remote-cursor-student-label {
          background: #166534;
          color: #ffffff;
          border-radius: 3px;
          padding: 2px 4px;
          font-size: 11px;
        }
      `}</style>

      <header className="mx-auto mb-4 flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">
            MentorSpace Room
          </h1>

          <p className="text-xs text-slate-400">
            {profile.full_name} · {profile.role} · {status}
          </p>
        </div>

        {profile.role === "student" ? (
          <button
            onClick={leaveMeeting}
            disabled={!connected || busy}
            className="flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm hover:bg-slate-700 disabled:opacity-50"
          >
            <LogOut size={16} />
            {busy ? "Leaving..." : "Leave meeting"}
          </button>
        ) : (
          <button
            onClick={endMeeting}
            disabled={!connected || busy}
            className="flex items-center gap-2 rounded-lg bg-red-700 px-3 py-2 text-sm hover:bg-red-600 disabled:opacity-50"
          >
            <LogOut size={16} />
            {busy ? "Ending..." : "End meeting"}
          </button>
        )}
      </header>

      {error && (
        <div className="mx-auto mb-4 max-w-7xl rounded-lg bg-red-900/60 p-3 text-sm text-red-100">
          {error}
        </div>
      )}

      <div className="mx-auto grid max-w-7xl gap-4 xl:grid-cols-[1.15fr_1.7fr_1fr]">
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-3">
          <h2 className="mb-3 font-semibold">Video call</h2>

          <div className="grid gap-3">
            <div className="relative overflow-hidden rounded-lg bg-black">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className="aspect-video w-full object-cover"
              />

              <span className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-1 text-xs">
                Other participant
              </span>
            </div>

            <div className="relative overflow-hidden rounded-lg bg-black">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="aspect-video w-full object-cover"
              />

              <span className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-1 text-xs">
                You
              </span>
            </div>
          </div>

          <div className="mt-3 flex gap-2">
            <button
              onClick={toggleMic}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-800 p-3"
            >
              {muted ? <MicOff size={17} /> : <Mic size={17} />}

              <span className="text-sm">
                {muted ? "Unmute" : "Mute"}
              </span>
            </button>

            <button
              onClick={toggleCamera}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-800 p-3"
            >
              {cameraOff ? (
                <VideoOff size={17} />
              ) : (
                <Video size={17} />
              )}

              <span className="text-sm">
                {cameraOff ? "Camera on" : "Camera off"}
              </span>
            </button>
          </div>

          <p className="mt-2 text-xs text-slate-500">
            Video requires camera/microphone permission and HTTPS
            outside localhost.
          </p>
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
          <div className="border-b border-slate-800 px-4 py-3">
            <h2 className="font-semibold">
              Collaborative code editor
            </h2>

            <p className="text-xs text-slate-400">
              Changes and cursor positions are shared live.
            </p>

            <div className="mt-2 flex flex-wrap gap-4 text-xs">
              <span className="flex items-center gap-2 text-amber-400">
                <span className="h-3 w-1 bg-amber-400" />
                Mentor cursor
              </span>

              <span className="flex items-center gap-2 text-green-400">
                <span className="h-3 w-1 bg-green-400" />
                Student cursor
              </span>
            </div>
          </div>

          <Editor
            height="650px"
            defaultLanguage="javascript"
            theme="vs-dark"
            value={code}
            onChange={updateCode}
            onMount={handleEditorMount}
            options={{
              minimap: { enabled: false },
              fontSize: 14,
              automaticLayout: true,
            }}
          />
        </section>

        <section className="flex min-h-[500px] flex-col rounded-xl border border-slate-800 bg-slate-900">
          <div className="border-b border-slate-800 px-4 py-3">
            <h2 className="font-semibold">Session chat</h2>

            <p className="text-xs text-slate-400">
              {connected ? "Meeting joined" : "Joining meeting..."}
            </p>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.map((m, i) => (
              <div
                key={m.id || i}
                className={`max-w-[90%] rounded-xl p-3 ${
                  m.user_id === user.id
                    ? "ml-auto bg-indigo-600"
                    : "bg-slate-800"
                }`}
              >
                <p className="mb-1 text-xs font-semibold text-indigo-200">
                  {m.full_name ||
                    (m.user_id === user.id
                      ? "You"
                      : "Participant")}
                </p>

                <p className="break-words text-sm">
                  {m.text}
                </p>

                <p className="mt-1 text-right text-[10px] text-slate-300">
                  {m.created_at
                    ? new Date(m.created_at).toLocaleTimeString()
                    : "Now"}
                </p>
              </div>
            ))}

            {messages.length === 0 && (
              <p className="text-center text-sm text-slate-500">
                No messages yet. Say hello!
              </p>
            )}
          </div>

          <form
            onSubmit={sendMessage}
            className="flex gap-2 border-t border-slate-800 p-3"
          >
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write a message..."
              disabled={!connected}
              className="min-w-0 flex-1 rounded-lg bg-slate-800 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
            />

            <button
              disabled={!connected || !message.trim()}
              className="rounded-lg bg-indigo-600 p-3 disabled:opacity-50"
              aria-label="Send message"
            >
              <Send size={17} />
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
