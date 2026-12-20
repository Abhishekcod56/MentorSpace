
"use client";

import { useParams } from "next/navigation";
import Room from "../../../../components/Room";

export default function MeetingRoomPage() {
  const params = useParams();

  return <Room meetingId={params.id} />;
}
