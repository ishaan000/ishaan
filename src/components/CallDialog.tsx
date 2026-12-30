"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Booking, Month } from "@/lib/calendly";
import { CALL, EMAIL } from "@/lib/content";
import { desk } from "@/lib/desk";
import { inCall } from "@/lib/voice";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Calendar dates are "2027-01-05" strings. Dates in UTC keep them free of time zone shifts.
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const nameDay = (day: string, options: Intl.DateTimeFormatOptions) =>
  utc(day).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
const dayOf = (time: string | number, timeZone: string) =>
  new Date(time).toLocaleDateString("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
const hourOf = (time: string, timeZone: string) =>
  new Date(time).toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
const longDay = (day: string) => nameDay(day, { weekday: "long", month: "long", day: "numeric" });
/** "14:30", "2:30 PM" and "2:30pm" are the same time. */
const minutesOf = (time: string) => {
  const [, hour, minute = "0", half] = /^\s*(\d{1,2})(?::(\d{2}))?\s*([ap])?/i.exec(time) ?? [];
  if (!hour) return -1;
  const hours = half ? (Number(hour) % 12) + (half.toLowerCase() === "p" ? 12 : 0) : Number(hour);
  return hours * 60 + Number(minute);
};
const addMonths = (month: string, count: number) => {
  const date = utc(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + count);
  return date.toISOString().slice(0, 7);
};
const daysOf = (month: string) => {
  const count = (utc(`${addMonths(month, 1)}-01`).getTime() - utc(`${month}-01`).getTime()) / 86_400_000;
  return Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
};

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** What the form holds now, in words for the voice agent. */
const readForm = (form: HTMLFormElement) => {
  const value = (name: string) => {
    const field = form.elements.namedItem(name);
    return field && "value" in field ? String(field.value) : "";
  };
  const gaps = [...form.elements]
    .filter((field) => "validity" in field && !(field as HTMLInputElement).validity.valid)
    .map((field) => form.querySelector(`label[for="${field.id}"]`)?.textContent)
    .filter(Boolean);
  return {
    done: gaps.length === 0,
    started: Boolean(value("name") || value("email")),
    text: `The form shows name "${value("name")}" and email "${value("email")}". ${gaps.length ? `Not complete or not valid: ${gaps.join(", ")}.` : "The form is complete."}`,
  };
};

/**
 * The calendar to book a call. Links with `data-book` open it. The times and the bookings go
 * through /api/call to Calendly. If that fails, the window shows Calendly's own calendar.
 */
export function CallDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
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
  // The time that the agent is about to choose. It lights up first, so that the visitor can follow.
  const [picked, setPicked] = useState("");
  // What the visitor typed. It stays when the window closes, until the call is booked.
  const [draft, setDraft] = useState<Record<string, string>>({});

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

  const load = useCallback(async (wanted: string, skipEmpty = 0): Promise<Month | undefined> => {
    setFailed(false);
    try {
      const response = await fetch(`/api/call?month=${wanted}`);
      if (response.status === 503) {
        showBackup();
        return;
      }
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const data: Month = await response.json();
      setMonths((known) => ({ ...known, [wanted]: data }));
      // At the end of a month, start with the next month that has an open time.
      if (skipEmpty > 0 && !data.times.some((slot) => slot.startsWith(wanted))) {
        const next = addMonths(wanted, 1);
        setMonth(next);
        await load(next, skipEmpty - 1);
      }
      return data;
    } catch (error) {
      console.error("Error reading the open times:", error);
      setFailed(true);
    }
  }, [showBackup]);

  /** Opens the window empty. In a call the page stays usable, so that the visitor can end the call. */
  const open = useCallback((beside: boolean) => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) {
      dialog.toggleAttribute("data-beside", beside);
      if (beside) dialog.show();
      else dialog.showModal();
    }
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    setZone(local);
    setMonth(dayOf(Date.now(), local).slice(0, 7));
    setMonths({});
    setDay("");
    setTime("");
    setPicked("");
    setNotice("");
    setBooking(undefined);
    setBackup("");
    setOpened(true);
  }, []);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element) || !event.target.closest("a[data-book]")) return;
      event.preventDefault();
      // Each visit starts with fresh times.
      open(inCall());
      void load(dayOf(Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone).slice(0, 7), 2);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [load, open]);

  const goTo = (next: string) => {
    setMonth(next);
    setNotice("");
    if (!months[next]) void load(next);
  };
  const choose = (next: string) => {
    // The form must be on the page before the next step fills it.
    flushSync(() => {
      setTime(next);
      setPicked("");
      setNotice("");
    });
    title.current?.focus();
  };
  const onType = (event: FormEvent<HTMLFormElement>) => {
    const { name, value } = event.target as HTMLInputElement;
    if (name && name !== "website") setDraft((known) => ({ ...known, [name]: value }));
  };

  /** Books the call with the details in the form. The answer is for the voice agent. */
  const send = async (element: HTMLFormElement): Promise<string> => {
    const data = new FormData(element);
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
      if (response.status === 503) {
        showBackup(`/${time.replace(".000Z", "Z")}`);
        return "Not booked. The visitor must finish on the Calendly page that is now on the screen.";
      }
      if (response.status === 409) {
        choose("");
        setNotice("That time is not open now. Pick another time.");
        void load(month);
        return "Not booked. Another person took that time. Use find_times again.";
      }
      if (!response.ok) throw new Error(`Status ${response.status}`);
      setBooking({ ...(await response.json()), email });
      setDraft({});
      title.current?.focus();
      return `Booked: ${chosen}. Calendly sends the invite to ${email}.`;
    } catch (error) {
      console.error("Error booking the call:", error);
      setNotice(`I cannot confirm this booking. Check your inbox before you try again, or email ${EMAIL}.`);
      return "Not confirmed. Do not try again. Ask the visitor to check their inbox, or to email Ishaan.";
    } finally {
      setSending(false);
    }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sending) void send(event.currentTarget);
  };

  const chosen = time && `${nameDay(dayOf(time, zone), { weekday: "long", month: "long", day: "numeric" })}, ${hourOf(time, zone)}`;

  // The voice agent uses the same window as the visitor, so the visitor sees each step.
  useEffect(() => {
    const manual = "The calendar shows Calendly's own page now. The visitor must finish there by hand.";
    /** Opens the window if needed. A new window is empty, so it must load the times again. */
    const reader = () => {
      const again = !ref.current?.open || Boolean(booking);
      if (again) open(true);
      return async (wanted: string) => (again ? undefined : months[wanted]) ?? (await load(wanted));
    };
    const openDays = (data: Month, wanted: string) => {
      const days = new Map<string, string[]>();
      for (const slot of data.times) {
        const key = dayOf(slot, zoneNow);
        if (key.startsWith(wanted)) days.set(key, [...(days.get(key) ?? []), slot]);
      }
      return days;
    };
    const visible = ref.current?.open && opened;
    const zoneNow = visible ? zone : Intl.DateTimeFormat().resolvedOptions().timeZone;
    const today = () => dayOf(Date.now(), zoneNow);
    const isDay = (value?: string): value is string =>
      /^\d{4}-\d{2}-\d{2}$/.test(value ?? "") && !Number.isNaN(utc(value!).getTime());

    desk.current = {
      findTimes: async ({ day: asked }) => {
        const read = reader();
        const now = `Now it is ${longDay(today())}, ${today()}, ${hourOf(new Date().toISOString(), zoneNow)}. The times are in ${zoneNow}.`;
        const last = addMonths(today().slice(0, 7), 11);
        const from = isDay(asked) && asked >= today() ? asked : today();
        let wanted = from.slice(0, 7);
        if (wanted > last) return `${now} The calendar opens at most a year ahead.`;
        for (let tries = 0; tries < 3 && wanted <= last; tries++, wanted = addMonths(wanted, 1)) {
          const data = await read(wanted);
          if (!data) return "The open times did not load. The visitor can look at the calendar on the screen.";
          const found = [...openDays(data, wanted)].filter(([key]) => key >= from);
          if (!found.length) continue;
          setMonth(wanted);
          setDay(found[0][0]);
          setTime("");
          setNotice("");
          const exact = found[0][0] === asked;
          if (!asked) {
            const some = found.slice(0, 3).map(([key, slots]) => {
              const mid = slots.filter((slot) => minutesOf(hourOf(slot, zoneNow)) >= 600);
              return `${longDay(key)} (${key}), ${hourOf((mid.length ? mid : slots)[0], zoneNow)}`;
            });
            return `${now} The calendar is on the screen. If the visitor did not say when they are free, ask which day suits them, and morning or afternoon. Say no times yet. Only if they are not sure or want the soonest, suggest one of these: ${some.join("; ")}.`;
          }
          const lines = found.slice(0, exact ? 1 : 3)
            .map(([key, slots]) => `${longDay(key)} (${key}): ${slots.map((slot) => hourOf(slot, zoneNow)).join(", ")}`);
          const miss = isDay(asked) && !exact ? `Nothing is open on ${longDay(asked)}. The next open days:` : "Open times:";
          return `${now} ${miss}\n${lines.join("\n")}`;
        }
        return `${now} I found no open time in these months.`;
      },
      chooseTime: async ({ day: asked, time: hour }) => {
        if (backup) return manual;
        if (!isDay(asked) || !hour) return "Give a day such as 2027-01-05 and a time such as 14:30.";
        const read = reader();
        const wanted = asked.slice(0, 7);
        const data = await read(wanted);
        const slots = (data && openDays(data, wanted).get(asked)) ?? [];
        const slot = slots.find((item) => minutesOf(hourOf(item, zoneNow)) === minutesOf(hour));
        if (!data || !slot) {
          const rest = slots.map((item) => hourOf(item, zoneNow)).join(", ");
          return `That time is not open. ${rest ? `Open on that day: ${rest}.` : "Use find_times."}`;
        }
        setMonth(wanted);
        setDay(asked);
        if (!form.current && !calm()) {
          setPicked(slot);
          await new Promise((done) => window.setTimeout(done, 650));
          if (!ref.current?.open) return "The visitor closed the calendar.";
        }
        choose(slot);
        const kept = form.current && readForm(form.current);
        if (kept?.started) return `Selected ${longDay(asked)}, ${hourOf(slot, zoneNow)}, ${data.duration} minutes. ${kept.text}`;
        const needs = data.questions.filter((question) => question.required).map((question) => question.name);
        return `Selected ${longDay(asked)}, ${hourOf(slot, zoneNow)}, ${data.duration} minutes. The form is on the screen. It needs a name and an email.${needs.length ? ` It also needs: ${needs.join("; ")}.` : ""}`;
      },
      fillDetails: (details) => {
        if (booking) return `It is booked already: ${chosen}.`;
        const element = form.current;
        if (!element) return backup ? manual : "Choose a time first.";
        const put = (name: string, value?: string) => {
          const field = element.elements.namedItem(name);
          const text = value?.trim();
          if (!text || !(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) || field.value === text) return;
          field.value = text;
          setDraft((known) => ({ ...known, [name]: text }));
          // A short glow shows the visitor what changed.
          if (!calm()) field.animate([{ borderColor: "#ffb547" }, { borderColor: "#ffb547", offset: 0.4 }], 1400);
        };
        put("name", details.name);
        put("email", details.email?.replace(/\s+/g, "").toLowerCase());
        const open = current.questions.findIndex((question) => question.type === "text" || question.type === "string");
        if (open >= 0) put(`answer-${open}`, details.topic);
        const now = readForm(element);
        return now.done ? `Selected: ${chosen}. ${now.text} Check the time and the email with the visitor, and ask for a yes before book_call.` : `Selected: ${chosen}. ${now.text}`;
      },
      bookCall: async () => {
        if (booking) return `It is booked already: ${chosen}.`;
        if (backup) return manual;
        if (sending) return "The booking is on its way. Wait.";
        const element = form.current;
        if (!element) return "Not booked. Choose a time first.";
        if (!element.reportValidity()) return "Not booked. The form is not complete. Use fill_details.";
        return send(element);
      },
    };
    return () => {
      desk.current = null;
    };
  });

  return (
    <dialog
      ref={ref}
      className="call"
      aria-labelledby="call-title"
      data-lenis-prevent
      onKeyDown={(event) => event.key === "Escape" && ref.current?.close()}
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
          <form className="call-form" ref={form} onSubmit={submit} onInput={onType}>
            <p className="dim">{current.duration} minutes with Ishaan. {zone.replaceAll("_", " ")}.</p>
            <label htmlFor="call-name">Name</label>
            <input id="call-name" name="name" autoComplete="name" maxLength={200} defaultValue={draft.name} required />
            <label htmlFor="call-email">Email</label>
            <input id="call-email" name="email" type="email" autoComplete="email" maxLength={200} defaultValue={draft.email} required />
            {current.questions.map((question, i) => {
              const field = { id: `call-answer-${i}`, name: `answer-${i}`, required: question.required, defaultValue: draft[`answer-${i}`] ?? "" };
              return (
                <div key={question.name}>
                  <label htmlFor={field.id}>{question.name}{!question.required && " (optional)"}</label>
                  {question.answer_choices?.length ? (
                    <select {...field}>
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
                      <li key={slot}>
                        <button type="button" aria-pressed={slot === picked} onClick={() => choose(slot)}>{hourOf(slot, zone)}</button>
                      </li>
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
