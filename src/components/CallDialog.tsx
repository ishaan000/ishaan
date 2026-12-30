"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Booking, Month } from "@/lib/calendly";
import { CALL, EMAIL } from "@/lib/content";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Calendar dates are "2027-01-05" strings. Dates in UTC keep them free of time zone shifts.
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const nameDay = (day: string, options: Intl.DateTimeFormatOptions) =>
  utc(day).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
const dayOf = (time: string | number, timeZone: string) =>
  new Date(time).toLocaleDateString("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
const hourOf = (time: string, timeZone: string) =>
  new Date(time).toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
const addMonths = (month: string, count: number) => {
  const date = utc(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + count);
  return date.toISOString().slice(0, 7);
};
const daysOf = (month: string) => {
  const count = (utc(`${addMonths(month, 1)}-01`).getTime() - utc(`${month}-01`).getTime()) / 86_400_000;
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
};

/**
 * The calendar to book a call. Links with `data-book` open it. The times and the bookings go
 * through /api/call to Calendly. If that fails, the window shows Calendly's own calendar.
 */
export function CallDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [opened, setOpened] = useState(false);
  const [zone, setZone] = useState("UTC");
  const [month, setMonth] = useState("");
  const [months, setMonths] = useState<Record<string, Month>>({});
  const [failed, setFailed] = useState(false);
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [booking, setBooking] = useState<Booking & { email: string }>();
  const [backup, setBackup] = useState("");

  const thisMonth = opened ? dayOf(Date.now(), zone).slice(0, 7) : "";
  const zones = useMemo(() => {
    // The server and the browser can know different zones, so the list waits for the browser.
    if (!opened) return [zone];
    const all = Intl.supportedValuesOf("timeZone");
    return all.includes(zone) ? all : [zone, ...all];
  }, [opened, zone]);
  const current = months[month];
  const byDay = useMemo(() => {
    const days = new Map<string, string[]>();
    for (const slot of current?.times ?? []) {
      const key = dayOf(slot, zone);
      if (key.startsWith(month)) days.set(key, [...(days.get(key) ?? []), slot]);
    }
    return days;
  }, [current, month, zone]);
  const shownDay = byDay.has(day) ? day : [...byDay.keys()][0];

  const showBackup = useCallback((path = "") => {
    setBackup(`${CALL}${path}?embed_type=Inline&embed_domain=${window.location.hostname}`);
  }, []);

  const load = useCallback(async (wanted: string, skipEmpty = 0) => {
    setFailed(false);
    try {
      const response = await fetch(`/api/call?month=${wanted}`);
      if (response.status === 503) return showBackup();
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const data: Month = await response.json();
      setMonths((known) => ({ ...known, [wanted]: data }));
      // At the end of a month, start with the next month that has an open time.
      if (skipEmpty > 0 && !data.times.some((slot) => slot.startsWith(wanted))) {
        const next = addMonths(wanted, 1);
        setMonth(next);
        await load(next, skipEmpty - 1);
      }
    } catch (error) {
      console.error("Error reading the open times:", error);
      setFailed(true);
    }
  }, [showBackup]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element) || !event.target.closest("a[data-book]")) return;
      event.preventDefault();
      ref.current?.showModal();
      // Each visit starts with fresh times.
      const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const now = dayOf(Date.now(), local).slice(0, 7);
      setZone(local);
      setMonth(now);
      setMonths({});
      setDay("");
      setTime("");
      setNotice("");
      setBooking(undefined);
      setBackup("");
      setOpened(true);
      void load(now, 2);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [load]);

  const goTo = (next: string) => {
    setMonth(next);
    setNotice("");
    if (!months[next]) void load(next);
  };
  const choose = (next: string) => {
    setTime(next);
    setNotice("");
    title.current?.focus();
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email"));
    setSending(true);
    setNotice("");
    try {
      const response = await fetch("/api/call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          start: time,
          timezone: zone,
          name: data.get("name"),
          email,
          website: data.get("website"),
          answers: Object.fromEntries(current.questions.map((q, i) => [q.name, data.get(`answer-${i}`) ?? ""])),
        }),
      });
      if (response.status === 503) return showBackup(`/${time.replace(".000Z", "Z")}`);
      if (response.status === 409) {
        choose("");
        setNotice("That time is not open now. Pick another time.");
        return void load(month);
      }
      if (!response.ok) throw new Error(`Status ${response.status}`);
      setBooking({ ...(await response.json()), email });
      title.current?.focus();
    } catch (error) {
      console.error("Error booking the call:", error);
      setNotice(`I cannot confirm this booking. Check your inbox before you try again, or email ${EMAIL}.`);
    } finally {
      setSending(false);
    }
  };

  const chosen = time && `${nameDay(dayOf(time, zone), { weekday: "long", month: "long", day: "numeric" })}, ${hourOf(time, zone)}`;

  return (
    <dialog
      ref={ref}
      className="call"
      aria-labelledby="call-title"
      data-lenis-prevent
      onClick={(event) => event.target === event.currentTarget && ref.current?.close()}
    >
      <div className="call-panel">
        <header>
          <h2 id="call-title" ref={title} tabIndex={-1}>
            {booking ? "Your call is booked." : chosen || "Pick a time."}
          </h2>
          <button className="text-link" type="button" onClick={() => ref.current?.close()}>Close</button>
        </header>

        {backup ? (
          <iframe src={backup} title="Calendly calendar to book a call with Ishaan" />
        ) : booking ? (
          <div className="call-done">
            <p className="lead">{chosen}</p>
            <p className="dim">{zone.replaceAll("_", " ")}. The details go to {booking.email}.</p>
            <p className="links">
              <a className="text-link" href={booking.rescheduleUrl} target="_blank" rel="noopener noreferrer">Change the time</a>
              <a className="text-link" href={booking.cancelUrl} target="_blank" rel="noopener noreferrer">Cancel the call</a>
            </p>
          </div>
        ) : time ? (
          <form className="call-form" onSubmit={submit}>
            <p className="dim">{current.duration} minutes with Ishaan. {zone.replaceAll("_", " ")}.</p>
            <label htmlFor="call-name">Name</label>
            <input id="call-name" name="name" autoComplete="name" maxLength={200} required />
            <label htmlFor="call-email">Email</label>
            <input id="call-email" name="email" type="email" autoComplete="email" maxLength={200} required />
            {current.questions.map((question, i) => {
              const field = { id: `call-answer-${i}`, name: `answer-${i}`, required: question.required };
              return (
                <div key={question.name}>
                  <label htmlFor={field.id}>{question.name}{!question.required && " (optional)"}</label>
                  {question.answer_choices?.length ? (
                    <select {...field} defaultValue="">
                      <option value="" disabled={question.required}>Choose one</option>
                      {question.answer_choices.map((choice) => <option key={choice}>{choice}</option>)}
                    </select>
                  ) : question.type === "text" ? (
                    <textarea {...field} rows={3} maxLength={5000} />
                  ) : (
                    <input {...field} type={question.type === "phone_number" ? "tel" : "text"} maxLength={1000} />
                  )}
                </div>
              );
            })}
            <input className="call-trap" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
            <p className="links">
              <button className="button" type="submit" disabled={sending}>{sending ? "Booking..." : "Book this call"}</button>
              <button className="text-link" type="button" disabled={sending} onClick={() => choose("")}>Pick another time</button>
            </p>
            <p className="form-status" role="status">{notice}</p>
          </form>
        ) : (
          <div className="call-pick">
            {notice && <p className="call-notice" role="status">{notice}</p>}
            <section aria-label="Day">
              <div className="call-month">
                <button type="button" aria-label="Previous month" disabled={month <= thisMonth} onClick={() => goTo(addMonths(month, -1))}>←</button>
                <h3 aria-live="polite">{month && nameDay(`${month}-01`, { month: "long", year: "numeric" })}</h3>
                <button type="button" aria-label="Next month" disabled={!month || month >= addMonths(thisMonth, 11)} onClick={() => goTo(addMonths(month, 1))}>→</button>
              </div>
              <div className="call-days" aria-busy={!current && !failed}>
                {WEEKDAYS.map((name) => <abbr key={name} title={name}>{name.slice(0, 2)}</abbr>)}
                {month && daysOf(month).map((date, i) => (
                  <button
                    key={date}
                    type="button"
                    style={i === 0 ? { gridColumnStart: utc(date).getUTCDay() + 1 } : undefined}
                    disabled={!byDay.has(date)}
                    aria-pressed={date === shownDay}
                    aria-label={nameDay(date, { weekday: "long", month: "long", day: "numeric" })}
                    onClick={() => setDay(date)}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
              <label htmlFor="call-zone">Time zone</label>
              <select id="call-zone" value={zone} onChange={(event) => setZone(event.target.value)}>
                {zones.map((name) => <option key={name} value={name}>{name.replaceAll("_", " ")}</option>)}
              </select>
            </section>

            <section aria-label="Time">
              {failed ? (
                <div role="alert">
                  <h3>The times did not load.</h3>
                  <p className="links">
                    <button className="text-link" type="button" onClick={() => load(month)}>Try again</button>
                    <a className="text-link" href={CALL} target="_blank" rel="noopener noreferrer">Open Calendly</a>
                  </p>
                </div>
              ) : !current ? (
                <h3 role="status">The open times load now.</h3>
              ) : !shownDay ? (
                <>
                  <h3 role="status">No open times this month.</h3>
                  <button className="text-link" type="button" onClick={() => goTo(addMonths(month, 1))}>Show the next month</button>
                </>
              ) : (
                <>
                  <h3 aria-live="polite">{nameDay(shownDay, { weekday: "long", month: "long", day: "numeric" })}</h3>
                  <ul className="call-times" key={shownDay}>
                    {byDay.get(shownDay)!.map((slot) => (
                      <li key={slot}><button type="button" onClick={() => choose(slot)}>{hourOf(slot, zone)}</button></li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </dialog>
  );
}
