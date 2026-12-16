import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { fmtDate } from "@/lib/queries/build";
import { DECISION_TABS, Empty, NoneOpts, Opts, Tabs } from "@/components/build/ui";
import { addMeeting, addMeetingSeries, updateMeeting } from "@/components/build/actions";

const STATUSES = ["Scheduled", "Held", "Draft Minutes", "Issued", "Cancelled"];

export default async function MeetingsPage() {
  const p = await requireProject();
  const db = await getDb();
  const pid = p.id;
  const [series, meetings] = await Promise.all([
    db.select().from(schema.meetingSeries).where(eq(schema.meetingSeries.projectId, pid)).orderBy(asc(schema.meetingSeries.name)),
    db.select().from(schema.meetings).where(eq(schema.meetings.projectId, pid)).orderBy(desc(schema.meetings.meetingAt)),
  ]);
  const seriesName = new Map(series.map((s) => [s.id, s.name]));
  const seriesOpts = series.map((s) => ({ id: s.id, label: s.name }));

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">PROJECT CONTROLS · MEETINGS</p>
          <h1>Meetings &amp; minutes</h1>
          <p className="muted">Recurring series, issued minutes and carry-forward stay together instead of disappearing into chat or email.</p>
        </div>
      </header>
      <Tabs active="/decisions/meetings" items={DECISION_TABS} />

      <section className="panel">
        <div className="panel-title"><div><h2>Meeting register</h2>
          <p className="muted">Minutes are editable in draft and explicitly issued when ready. All times are New York time.</p></div></div>
        {meetings.length === 0 ? <Empty>No meetings yet. Schedule one below.</Empty> : meetings.map((m) => (
          <form key={m.id} action={updateMeeting} className="panel form-grid">
            <input type="hidden" name="id" value={m.id} />
            <div className="span-2">
              <strong>{m.title}</strong> <span className="muted">{seriesName.get(m.seriesId ?? "") ?? "One-off"} · {m.meetingAt ? fmtDate(m.meetingAt) : "No date"} · {m.location ?? "—"} · chair {m.chairName ?? "—"}</span>
              {m.agenda ? <p className="muted">Agenda: {m.agenda}</p> : null}
            </div>
            <label><span>Status</span><select name="status" defaultValue={m.status}><Opts items={STATUSES} /></select></label>
            <label className="span-2"><span>Minutes</span><textarea name="minutes" defaultValue={m.minutes ?? ""} /></label>
            <div><button className="small-button" type="submit">Save</button></div>
          </form>
        ))}
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>New meeting</h2><p className="muted">Schedule a meeting under an existing series or as a one-off.</p></div></div>
        <form action={addMeeting} className="form-grid">
          <label><span>Title</span><input name="title" required /></label>
          <label><span>Series</span><select name="series_id"><NoneOpts items={seriesOpts} noneLabel="One-off meeting" /></select></label>
          <label><span>Date &amp; time (New York)</span><input name="meeting_at" type="datetime-local" /></label>
          <label><span>Location</span><input name="location" /></label>
          <label><span>Chair</span><input name="chair_name" placeholder="Not assigned" /></label>
          <label className="span-2"><span>Agenda</span><textarea name="agenda" /></label>
          <div><button className="primary-button" type="submit">Create meeting</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-title"><div><h2>New meeting series</h2><p className="muted">Use a series for recurring owner/GC, design or site coordination meetings.</p></div></div>
        <form action={addMeetingSeries} className="form-grid">
          <label><span>Series name</span><input name="name" required placeholder="Weekly Owner / GC" /></label>
          <label><span>Cadence note</span><input name="cadence_note" placeholder="Every Tuesday at 9:00 AM" /></label>
          <label><span>Owner</span><input name="owner_name" /></label>
          <div><button className="primary-button" type="submit">Create series</button></div>
        </form>
      </section>
    </>
  );
}
