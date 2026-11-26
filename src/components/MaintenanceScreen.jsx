import { useLocale } from '../context/LocaleContext.jsx'
import { getMaintenanceCopy } from '../data/adminSettings.js'
import PetzeLogo from './PetzeLogo.jsx'
import './MaintenanceScreen.css'

export default function MaintenanceScreen() {
  const { locale } = useLocale()
  const copy = getMaintenanceCopy()
  const ar = locale === 'ar'
  return (
    <main className="maintenance" role="alert">
      <PetzeLogo size={56} />
      <h1>{(ar ? copy.titleAr : copy.titleEn) || copy.titleEn}</h1>
      <p>{(ar ? copy.bodyAr : copy.bodyEn) || copy.bodyEn}</p>
    </main>
  )
}
