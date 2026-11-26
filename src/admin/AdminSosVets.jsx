import { useMemo } from 'react'
import { VerifiedIcon } from '../components/Icons.jsx'
import { useToast } from '../components/Toast.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { setAdminVetEmergency, setAdminVetSos } from '../data/adminSos.js'
import AdminToggle from './AdminToggle.jsx'

function pinPos(vets) {
  const pts = vets.filter((v) => Number.isFinite(v.lat) && Number.isFinite(v.lng))
  if (!pts.length) return new Map()
  const lats = pts.map((v) => v.lat)
  const lngs = pts.map((v) => v.lng)
  const [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)]
  const [minLng, maxLng] = [Math.min(...lngs), Math.max(...lngs)]
  const span = (a, b) => (b - a) || 1
  return new Map(
    pts.map((v) => [
      v.id,
      {
        x: 8 + ((v.lng - minLng) / span(minLng, maxLng)) * 84,
        y: 8 + (1 - (v.lat - minLat) / span(minLat, maxLat)) * 84,
      },
    ]),
  )
}

export default function AdminSosVets({ vets, when }) {
  const { tOr } = useLocale()
  const { showToast } = useToast()
  const L = (k, f) => tOr(`admin.sos.${k}`, f)
  const pos = useMemo(() => pinPos(vets), [vets])

  const saved = () => showToast(tOr('admin.common.saved', 'Saved'))

  return (
    <>
      <div className="admin-map" role="img" aria-label={L('map', 'SOS vets map')}>
        {vets.map((v) => {
          const p = pos.get(v.id)
          if (!p) return null
          return (
            <span
              key={v.id}
              className={`admin-map-dot${v.sosOn ? ' sos' : ' off'}`}
              style={{ insetInlineStart: `${p.x}%`, insetBlockStart: `${p.y}%` }}
              title={v.name}
            />
          )
        })}
      </div>
      <ul className="admin-map-list">
        {vets.map((v) => (
          <li key={v.id}>
            <strong>{v.name}</strong> · {Number(v.lat).toFixed(3)}, {Number(v.lng).toFixed(3)}
          </li>
        ))}
      </ul>

      {vets.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {['photo', 'name', 'emergency', 'open24', 'sosOn', 'lastActive', 'sosViews'].map((c) => (
                  <th key={c}>{L(`col.${c}`, c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {vets.map((v) => (
                <tr key={v.id}>
                  <td>
                    <img className="admin-thumb" src={v.photo} alt="" />
                  </td>
                  <td className="admin-wrap">
                    <strong>{v.name}</strong>
                    <span className="verified" aria-label={tOr('common.verified', 'Verified')}>
                      <VerifiedIcon />
                    </span>
                    <br />
                    <span className="admin-muted">{v.area}</span>
                  </td>
                  <td>
                    <AdminToggle
                      on={v.emergency}
                      label={L('col.emergency', 'Emergency')}
                      onChange={(on) => {
                        setAdminVetEmergency(v.id, on)
                        saved()
                      }}
                    />
                  </td>
                  <td>
                    <span className={`admin-chip ${v.open24 ? 'ok' : ''}`}>
                      {v.open24 ? tOr('admin.common.yes', 'Yes') : tOr('admin.common.no', 'No')}
                    </span>
                  </td>
                  <td>
                    <AdminToggle
                      on={v.sosOn}
                      label={L('col.sosOn', 'SOS')}
                      onChange={(on) => {
                        setAdminVetSos(v.id, on)
                        saved()
                      }}
                    />
                  </td>
                  <td className="admin-nowrap">{when(v.lastActive)}</td>
                  <td className="admin-nowrap">{v.sosViews}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty">{L('emptyVets', 'No vets')}</div>
      )}
    </>
  )
}
