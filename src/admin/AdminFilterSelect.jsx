import './AdminPanel.css'

/** Labeled <select> with an "all" option, used in admin filter bars. */
export default function AdminFilterSelect({ label, value, onChange, options, allLabel }) {
  return (
    <label className="admin-field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="all">{allLabel}</option>
        {options.map(([k, text]) => (
          <option key={k} value={k}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}
