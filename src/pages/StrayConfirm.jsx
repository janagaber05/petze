import { useLocation, useNavigate } from 'react-router-dom'
import { CheckIcon, PhoneIcon } from '../components/Icons.jsx'
import {
  firstAidTips,
  getNearestOpenPartner,
  loadStrayReport,
} from '../data/strayPartners.js'
import './StrayConfirm.css'

function StrayConfirm() {
  const navigate = useNavigate()
  const location = useLocation()
  const report = location.state?.report || loadStrayReport()
  const notified = report.notifiedCount || 3
  const nearest = getNearestOpenPartner(report.animal)

  return (
    <div className="sc-page">
      <div className="sc-hero">
        <span className="sc-check" aria-hidden="true">
          <CheckIcon />
        </span>
        <h1>Report sent to {notified} nearby partners</h1>
        <p className="caption">
          Stay calm. Help is on the way — keep an eye on the animal if you can.
        </p>
      </div>

      <section className="sc-section">
        <h2>First aid while you wait</h2>
        <div className="sc-tips">
          {firstAidTips.map((tip) => (
            <article key={tip.id} className="card sc-tip">
              <strong>{tip.title}</strong>
              <p className="caption">{tip.text}</p>
            </article>
          ))}
        </div>
      </section>

      <div className="sc-dock">
        {nearest ? (
          <a className="btn sc-call" href={`tel:${nearest.phone}`}>
            <PhoneIcon />
            Call nearest partner
          </a>
        ) : null}
        <button type="button" className="btn btn-secondary" onClick={() => navigate('/', { replace: true })}>
          Back to home
        </button>
      </div>
    </div>
  )
}

export default StrayConfirm
