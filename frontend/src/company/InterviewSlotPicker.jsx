import { useEffect, useState } from "react";

import { useAuth } from "../auth/AuthContext.jsx";

const dayLabel = (date) => new Date(`${date}T00:00:00`).toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" });

/** Free times that avoid the applicant's other interviews and the company's own; a click only fills the form. */
export function InterviewSlotPicker({ applicationId, date, time, onPick }) {
  const { authorizedRequest } = useAuth();
  const [data, setData] = useState(null);
  useEffect(() => {
    let ignore = false;
    authorizedRequest(`/companies/me/applications/${applicationId}/interview-slots`)
      .then((response) => { if (!ignore) setData(response.data); })
      .catch(() => { if (!ignore) setData(null); });
    return () => { ignore = true; };
  }, [authorizedRequest, applicationId]);

  if (!data?.available || !data.slots.length) return null;
  return <div className="candidate-slots" role="group" aria-label="Giờ cả hai bên đang trống">
    <strong>Giờ cả hai bên đang trống</strong>
    <div>{data.slots.map((slot) => {
      const chosen = slot.date === date && slot.time === time;
      return <button type="button" key={slot.scheduledAt} aria-pressed={chosen}
        onClick={() => onPick(slot.date, slot.time)}>{dayLabel(slot.date)}, {slot.time}</button>;
    })}</div>
  </div>;
}
