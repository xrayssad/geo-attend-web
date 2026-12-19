import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CalendarOff,
  FlaskConical,
  RotateCcw,
  CheckCircle2,
  Crosshair,
  LocateFixed,
  LogIn,
  LogOut,
  MapPin,
  PartyPopper,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { api, ApiError, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { deviceId } from "@/lib/device";
import {
  bestFix,
  distanceMeters,
  Fix,
  formatDistance,
  GeoError,
  nearestOffice,
} from "@/lib/geo";
import { fmtDate, fmtMinutes, fmtTime, titleCase } from "@/lib/format";
import type { Attendance, Office, TodayStatus } from "@/lib/types";
import { useAsync } from "@/lib/useAsync";
import { demoInfo } from "@/lib/demo";
import {
  Badge,
  Button,
  Card,
  ErrorBox,
  Loading,
  PageHeader,
} from "@/shared/ui/kit";
import { AttendanceBadge, REASON_LABELS } from "@/shared/ui/status";
import { GeoMap } from "@/shared/ui/GeoMap";
import { useToast } from "@/shared/ui/Toast";

type Phase = "idle" | "locating" | "sending";

interface Outcome {
  ok: boolean;
  /** Server reject reason, or "GEO" when the browser could not locate at all */
  code?: string;
  title: string;
  message: string;
  hint?: string;
}

/** Office-local wall-clock time, kept in step with the server clock. */
function useOfficeClock(serverTime: string | undefined) {
  const [now, setNow] = useState(() => Date.now());
  const offset = useMemo(() => {
    if (!serverTime) return 0;
    const [d, t] = serverTime.split("T");
    const [y, m, day] = d.split("-").map(Number);
    const [hh, mm, ss] = t.split(":").map(parseFloat);
    // serverTime is the office wall clock; reading it "as UTC" lets us format with UTC getters.
    return Date.UTC(y, m - 1, day, hh, mm, Math.floor(ss || 0)) - Date.now();
  }, [serverTime]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const d = new Date(now + offset);
  const z = (n: number) => n.toString().padStart(2, "0");
  return {
    hhmm: `${z(d.getUTCHours())}:${z(d.getUTCMinutes())}`,
    ss: z(d.getUTCSeconds()),
    /** Minutes since midnight, office time */
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
    /** As a LocalDateTime-like epoch for elapsed-time maths */
    epoch: now + offset,
  };
}

function localEpoch(dt: string) {
  const [d, t] = dt.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [hh, mm, ss] = t.split(":").map(parseFloat);
  return Date.UTC(y, m - 1, day, hh, mm, Math.floor(ss || 0));
}

function explain(e: unknown): Outcome {
  if (e instanceof GeoError) {
    return {
      ok: false,
      code: "GEO",
      title: "Location unavailable",
      message: e.message,
    };
  }
  if (e instanceof ApiError) {
    const d = e.details as Record<string, number | string | undefined>;
    const title = REASON_LABELS[e.code] ?? "Not recorded";
    let hint: string | undefined;
    switch (e.code) {
      case "OUTSIDE_GEOFENCE":
        hint =
          d.distanceMeters !== undefined && d.radiusMeters !== undefined
            ? `You are ${formatDistance(Number(d.distanceMeters))} from ${d.locationName ?? "the office"}; you must be within ${d.radiusMeters} m.`
            : "Move inside the office area and try again.";
        break;
      case "LOW_ACCURACY":
        hint =
          "Turn on precise location / GPS, step near a window or outside, wait a few seconds, then retry.";
        break;
      case "STALE_POSITION":
        hint = "Your phone returned an old location. Try again.";
        break;
      case "DEVICE_MISMATCH":
        hint =
          "Use the phone you normally check in with, or ask an administrator to reset your registered device.";
        break;
      case "IP_NOT_ALLOWED":
        hint = "Connect to the office Wi-Fi and try again.";
        break;
      case "IMPOSSIBLE_TRAVEL":
        hint =
          "Turn off any location-faking apps or VPN location tools. This attempt has been logged.";
        break;
    }
    return { ok: false, code: e.code, title, message: e.message, hint };
  }
  return { ok: false, title: "Something went wrong", message: errorMessage(e) };
}

export function CheckInPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { data, error, loading, reload, setData } = useAsync(
    () => api.get<TodayStatus>("/attendance/today"),
    [],
  );
  const clock = useOfficeClock(data?.serverTime);

  const [phase, setPhase] = useState<Phase>("idle");
  const [fix, setFix] = useState<Fix | null>(null);
  const [tracking, setTracking] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [notes, setNotes] = useState("");
  const watchRef = useRef<number | null>(null);
  const [demo, setDemo] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  // demo: once this browser shows it cannot locate precisely (IP-based location), keep offering
  // the simulated fix, including for check-out after a simulated check-in
  const [poorLocation, setPoorLocation] = useState(false);
  // demo: the browser could not locate at all, so the visitor places Demo HQ by clicking the map
  const [pickOnMap, setPickOnMap] = useState(false);

  useEffect(() => {
    demoInfo().then((d) => setDemo(d.enabled));
  }, []);

  /** Demo only: move the demo office onto the visitor so the geofence can pass anywhere. */
  async function moveOfficeHere() {
    setOutcome(null);
    setDemoBusy(true);
    try {
      let f: Fix;
      try {
        f = await bestFix({
          goodEnough: 30,
          maxWaitMs: 15000,
          onProgress: setFix,
          seed: fix,
          allowCoarse: true,
        });
      } catch (e) {
        if (e instanceof GeoError && e.kind !== "INSECURE" && e.kind !== "UNSUPPORTED") {
          setPoorLocation(true);
          setPickOnMap(true);
          showToast(
            "Your browser could not share a location. Click the map where you are to place Demo HQ there.",
            "warning",
          );
          return;
        }
        throw e;
      }
      setFix(f);
      if (!tracking) startTracking();
      await api.post("/demo/office-here", {
        latitude: f.latitude,
        longitude: f.longitude,
        accuracy: f.accuracy,
      });
      reload();
      const max = data?.maxAccuracyMeters ?? 100;
      if (f.accuracy > max) {
        showToast(
          `Your browser could only locate you to ±${formatDistance(f.accuracy)} (by IP address, no GPS). Use "Simulate GPS at Demo HQ" instead.`,
          "warning",
        );
      } else {
        showToast(
          "Demo HQ moved to your location. Now press Check in.",
          "success",
        );
      }
    } catch (e) {
      setOutcome(explain(e));
    } finally {
      setDemoBusy(false);
    }
  }

  /** Demo only: place Demo HQ where the visitor clicked on the map. */
  async function placeOfficeAt(lat: number, lng: number) {
    setPickOnMap(false);
    setOutcome(null);
    setDemoBusy(true);
    try {
      await api.post("/demo/office-here", { latitude: lat, longitude: lng, accuracy: 50 });
      reload();
      showToast(
        'Demo HQ placed where you clicked. Your browser has no location, so use "Simulate GPS at Demo HQ" to check in.',
        "success",
      );
    } catch (e) {
      setOutcome(explain(e));
    } finally {
      setDemoBusy(false);
    }
  }

  async function resetToday() {
    setOutcome(null);
    setDemoBusy(true);
    try {
      await api.post("/demo/reset-today");
      reload();
    } catch (e) {
      setOutcome(explain(e));
    } finally {
      setDemoBusy(false);
    }
  }

  const offices: Office[] = useMemo(() => {
    if (!data) return [];
    const active = data.offices.filter((o) => o.active);
    // Employees tied to one office only see that office.
    if (user?.assignedLocationId)
      return active.filter((o) => o.id === user.assignedLocationId);
    return active;
  }, [data, user]);

  useEffect(() => {
    const max = data?.maxAccuracyMeters ?? 100;
    if (
      (fix && fix.accuracy > max) ||
      outcome?.code === "LOW_ACCURACY" ||
      outcome?.code === "GEO"
    )
      setPoorLocation(true);
  }, [fix, outcome, data?.maxAccuracyMeters]);

  const att: Attendance | null = data?.attendance ?? null;
  const checkedIn = !!att?.checkInTime;
  const checkedOut = !!att?.checkOutTime;
  const near = fix ? nearestOffice(fix.latitude, fix.longitude, offices) : null;
  const inside = !!near && near.edge <= 0;

  // Live position preview (only while the page is open).
  const startTracking = useCallback(() => {
    if (!("geolocation" in navigator) || watchRef.current !== null) return;
    setTracking(true);
    watchRef.current = navigator.geolocation.watchPosition(
      (p) =>
        setFix({
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
          accuracy: p.coords.accuracy,
          timestamp: p.timestamp,
        }),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setTracking(false);
          setOutcome(
            explain(
              new GeoError(
                "DENIED",
                "Location permission is blocked. Allow location for this site in your browser settings.",
              ),
            ),
          );
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
  }, []);

  useEffect(() => {
    // Start the preview straight away if the browser already has permission.
    navigator.permissions
      ?.query({ name: "geolocation" as PermissionName })
      .then((s) => s.state === "granted" && startTracking())
      .catch(() => {});
    return () => {
      if (watchRef.current !== null)
        navigator.geolocation.clearWatch(watchRef.current);
    };
  }, [startTracking]);

  // Refresh status when the user comes back to the tab (e.g. after the nightly close).
  useEffect(() => {
    const onVis = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [reload]);

  /**
   * Demo only: a pretend GPS fix at the demo office, for visitors whose browser can only locate
   * them by IP address (hundreds of km). The server marks the record and security log as simulated.
   */
  function simulatedFix(): Fix | null {
    const o = offices.find((x) => x.name === "Demo HQ") ?? offices[0];
    return o
      ? { latitude: o.latitude, longitude: o.longitude, accuracy: 10, timestamp: Date.now() }
      : null;
  }

  async function punch(kind: "check-in" | "check-out", simulate = false) {
    setOutcome(null);
    setPhase("locating");
    try {
      const max = data?.maxAccuracyMeters ?? 100;
      const sim = simulate ? simulatedFix() : null;
      const f =
        sim ??
        (await bestFix({
          goodEnough: Math.min(20, max / 2),
          maxWaitMs: 15000,
          onProgress: setFix,
          seed: fix,
        }));
      setFix(f);
      if (!tracking && !sim) startTracking();
      setPhase("sending");
      const res = await api.post<Attendance>(`/attendance/${kind}`, {
        latitude: f.latitude,
        longitude: f.longitude,
        accuracy: f.accuracy,
        positionTimestamp: f.timestamp,
        clientTimestamp: Date.now(),
        deviceId: deviceId(),
        notes: kind === "check-in" && notes.trim() ? notes.trim() : undefined,
        // the server accepts this only in demo mode and marks the record as simulated
        simulated: sim ? true : undefined,
      });
      setData((d) => (d ? { ...d, attendance: res, deviceBound: true } : d));
      const msg =
        kind === "check-in"
          ? res.status === "LATE"
            ? `Checked in at ${fmtTime(res.checkInTime)}, ${res.lateMinutes} min late.`
            : `Checked in at ${fmtTime(res.checkInTime)}. On time.`
          : `Checked out at ${fmtTime(res.checkOutTime)}. Worked ${fmtMinutes(res.workedMinutes)}.`;
      setOutcome({
        ok: true,
        title: kind === "check-in" ? "Checked in" : "Checked out",
        message: msg,
      });
      showToast(msg, "success");
      setNotes("");
    } catch (e) {
      const o = explain(e);
      setOutcome(o);
      if (
        e instanceof ApiError &&
        (e.code === "ALREADY_CHECKED_IN" || e.code === "ALREADY_CHECKED_OUT")
      )
        reload();
    } finally {
      setPhase("idle");
    }
  }

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return null;

  const assigned = user?.assignedLocationId
    ? data.offices.find((o) => o.id === user.assignedLocationId)
    : null;
  const office =
    (att?.locationId && data.offices.find((o) => o.id === att.locationId)) ||
    assigned ||
    near?.office ||
    offices[0];
  const busy = phase !== "idle";
  const elapsed =
    checkedIn && !checkedOut
      ? Math.max(
          0,
          Math.floor((clock.epoch - localEpoch(att!.checkInTime!)) / 60000),
        )
      : null;
  const beforeEnd = office ? clock.minutes < toMinutes(office.workEnd) : false;

  // What the day looks like before any button.
  let dayNote: { icon: JSX.Element; tone: string; text: string } | null = null;
  if (data.holidayName)
    dayNote = {
      icon: <PartyPopper size={18} />,
      tone: "info",
      text: `Today is a public holiday: ${data.holidayName}. You do not need to check in.`,
    };
  else if (data.leave)
    dayNote = {
      icon: <CalendarOff size={18} />,
      tone: "info",
      text: `You are on approved ${titleCase(data.leave.type).toLowerCase()} leave until ${fmtDate(data.leave.endDate)}.`,
    };
  else if (!data.workDay)
    dayNote = {
      icon: <CalendarOff size={18} />,
      tone: "info",
      text: "Today is not a working day for your office. Check-in is optional.",
    };

  return (
    <>
      <PageHeader
        title={`Hello, ${user?.fullName.split(" ")[0] ?? ""}`}
        subtitle={`${fmtDate(data.date)} · ${office ? `${office.name}, ${fmtTime(office.workStart)}–${fmtTime(office.workEnd)}` : "No office assigned"}`}
        actions={
          <Button
            variant="ghost"
            size="sm"
            onClick={reload}
            aria-label="Refresh"
          >
            <RefreshCw size={14} /> Refresh
          </Button>
        }
      />

      {demo && (
        <div style={{ marginBottom: 16 }}>
          <Card
            title={
              <>
                <FlaskConical size={16} /> Demo mode
              </>
            }
          >
            <div className="stack-sm">
              <p className="small">
                Check-in only works inside an office geofence. You are probably
                not at <b>Demo HQ</b> in Dar es Salaam, so try a check-in first
                to see it refused, then move the office to where you are and
                check in again.
              </p>
              {poorLocation && (
                <p className="small text-warning">
                  This browser cannot get a precise location (it is probably
                  locating you by IP address, without GPS or Wi-Fi). Use{" "}
                  <b>Simulate GPS at Demo HQ</b> to see the rest of the flow;
                  the record is marked as simulated.
                </p>
              )}
              <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                <Button size="sm" onClick={moveOfficeHere} loading={demoBusy}>
                  {!demoBusy && <MapPin size={14} />} Move Demo HQ to my
                  location
                </Button>
                {poorLocation && !checkedOut && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      punch(checkedIn ? "check-out" : "check-in", true)
                    }
                    loading={busy}
                    title="For browsers that cannot get a real GPS fix"
                  >
                    {!busy && <Crosshair size={14} />} Simulate GPS at Demo HQ
                    ({checkedIn ? "check out" : "check in"})
                  </Button>
                )}
                {checkedIn && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={resetToday}
                    disabled={demoBusy}
                  >
                    <RotateCcw size={14} /> Reset today
                  </Button>
                )}
              </div>
            </div>
          </Card>
        </div>
      )}

      <div className="punch">
        <Card>
          <div className="stack">
            <div
              className="row"
              style={{
                alignItems: "flex-end",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <div>
                <div className="faint small">Office time</div>
                <div className="clock">
                  {clock.hhmm}
                  <span className="faint" style={{ fontSize: 22 }}>
                    :{clock.ss}
                  </span>
                </div>
              </div>
              <div>
                {att ? (
                  <AttendanceBadge status={att.status} />
                ) : (
                  <Badge tone="neutral">Not checked in</Badge>
                )}
              </div>
            </div>

            <div className="timeline">
              <div>
                <div className="t-label">Check in</div>
                <div className="t-value">{fmtTime(att?.checkInTime)}</div>
                {att && att.lateMinutes > 0 && (
                  <div className="small text-warning">
                    {att.lateMinutes} min late
                  </div>
                )}
              </div>
              <div>
                <div className="t-label">Check out</div>
                <div className="t-value">{fmtTime(att?.checkOutTime)}</div>
                {att?.autoCheckedOut && (
                  <div className="small faint">automatic</div>
                )}
              </div>
              <div>
                <div className="t-label">
                  {elapsed !== null ? "At work" : "Worked"}
                </div>
                <div className="t-value">
                  {elapsed !== null
                    ? fmtMinutes(elapsed)
                    : fmtMinutes(att?.workedMinutes)}
                </div>
              </div>
            </div>

            {dayNote && (
              <div className={`alert alert-${dayNote.tone}`}>
                {dayNote.icon}
                <span>{dayNote.text}</span>
              </div>
            )}

            {offices.length === 0 && (
              <div className="alert alert-warning">
                <AlertTriangle size={18} />
                <span>
                  No active office is set up for you yet. Ask an administrator
                  to add your office.
                </span>
              </div>
            )}

            {outcome && (
              <div
                className={`alert ${outcome.ok ? "alert-success" : "alert-danger"}`}
                role="alert"
              >
                {outcome.ok ? (
                  <CheckCircle2 size={18} />
                ) : (
                  <XCircle size={18} />
                )}
                <div>
                  <strong>{outcome.title}</strong>
                  <div>{outcome.message}</div>
                  {outcome.hint && (
                    <div
                      className="small"
                      style={{ marginTop: 4, opacity: 0.85 }}
                    >
                      {outcome.hint}
                    </div>
                  )}
                </div>
              </div>
            )}

            {!checkedIn && !data.leave && (
              <>
                <textarea
                  className="textarea"
                  placeholder="Note for your manager (optional), e.g. reason for being late"
                  value={notes}
                  maxLength={1000}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                />
                <Button
                  size="lg"
                  className="punch-btn"
                  onClick={() => punch("check-in")}
                  loading={busy}
                  disabled={offices.length === 0}
                >
                  {!busy && <LogIn size={20} />}
                  {phase === "locating"
                    ? "Getting your location…"
                    : phase === "sending"
                      ? "Verifying…"
                      : "Check in"}
                </Button>
              </>
            )}

            {checkedIn && !checkedOut && (
              <Button
                size="lg"
                variant="secondary"
                className="punch-btn"
                loading={busy}
                onClick={() => {
                  if (
                    beforeEnd &&
                    !window.confirm(
                      `Your working day ends at ${fmtTime(office?.workEnd)}. Check out now?`,
                    )
                  )
                    return;
                  punch("check-out");
                }}
              >
                {!busy && <LogOut size={20} />}
                {phase === "locating"
                  ? "Getting your location…"
                  : phase === "sending"
                    ? "Verifying…"
                    : "Check out"}
              </Button>
            )}

            {checkedOut && (
              <div className="alert alert-success">
                <CheckCircle2 size={18} />
                <span>
                  Your day is complete: {fmtTime(att!.checkInTime)} –{" "}
                  {fmtTime(att!.checkOutTime)} ({fmtMinutes(att!.workedMinutes)}
                  ). <Link to="/app/tasks">Add to your work log</Link>
                </span>
              </div>
            )}

            {!data.deviceBound && !checkedIn && (
              <p className="small faint">
                Your first check-in registers this phone as your attendance
                device. Later check-ins from other devices are refused.
              </p>
            )}
          </div>
        </Card>

        <Card
          title={
            <>
              <MapPin size={16} /> Your location
            </>
          }
          actions={
            !tracking && (
              <Button variant="secondary" size="sm" onClick={startTracking}>
                <LocateFixed size={14} /> Show me
              </Button>
            )
          }
        >
          <div className="stack-sm">
            <GeoMap
              offices={offices}
              me={
                fix
                  ? {
                      lat: fix.latitude,
                      lng: fix.longitude,
                      accuracy: fix.accuracy,
                    }
                  : null
              }
              highlightOfficeId={inside ? near!.office.id : null}
              onMapClick={pickOnMap ? placeOfficeAt : undefined}
              className={pickOnMap ? "map-picking" : ""}
            />
            {pickOnMap && (
              <div className="row" style={{ gap: 8, alignItems: "center" }}>
                <Badge tone="warning">Click the map where you are</Badge>
                <span className="small muted">
                  Demo HQ will be placed there.
                </span>
                <Button size="sm" variant="ghost" onClick={() => setPickOnMap(false)}>
                  Cancel
                </Button>
              </div>
            )}
            {fix && near ? (
              <div className="geo-readout">
                <span>
                  {inside ? (
                    <Badge tone="success">Inside {near.office.name}</Badge>
                  ) : (
                    <Badge tone="danger">Outside office area</Badge>
                  )}
                </span>
                <span>
                  Distance{" "}
                  <b>
                    {formatDistance(
                      distanceMeters(
                        fix.latitude,
                        fix.longitude,
                        near.office.latitude,
                        near.office.longitude,
                      ),
                    )}
                  </b>{" "}
                  / {Math.round(near.office.radius)} m
                </span>
                <span>
                  Accuracy{" "}
                  <b
                    className={
                      fix.accuracy > (data.maxAccuracyMeters ?? 100)
                        ? "text-danger"
                        : ""
                    }
                  >
                    ±{Math.round(fix.accuracy)} m
                  </b>
                </span>
              </div>
            ) : (
              <p className="small faint row">
                <Crosshair size={14} />
                {tracking
                  ? "Waiting for GPS…"
                  : "Tap “Show me” to preview your position. The server makes the final decision when you check in."}
              </p>
            )}
            {fix && fix.accuracy > (data.maxAccuracyMeters ?? 100) && (
              <p className="small text-warning">
                GPS accuracy is weaker than the {data.maxAccuracyMeters} m
                allowed. Turn on precise location or move near a window.
              </p>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}

function toMinutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
