import { Clock, Fingerprint, MapPin, ShieldCheck } from 'lucide-react'

export function AuthHero() {
  return (
    <aside className="auth-hero">
      <div className="auth-rings" />
      <div className="brand" style={{ padding: 0 }}>
        <div className="brand-mark">
          <MapPin size={16} />
        </div>
        <span className="brand-name">GeoAttend</span>
      </div>
      <div>
        <h1>Attendance that is verified where the work happens.</h1>
        <ul>
          <li>
            <MapPin size={18} />
            Check-in works only inside the office area. Anyone outside it is refused.
          </li>
          <li>
            <ShieldCheck size={18} />
            Checks GPS accuracy, stale readings and impossible travel to stop fake locations.
          </li>
          <li>
            <Fingerprint size={18} />
            Each account is tied to its own phone, so nobody can sign in for a colleague.
          </li>
          <li>
            <Clock size={18} />
            Lateness, hours worked, leave and reports are calculated automatically.
          </li>
        </ul>
      </div>
      <p className="faint small">© {new Date().getFullYear()} GeoAttend</p>
    </aside>
  )
}
