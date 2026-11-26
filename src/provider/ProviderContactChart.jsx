import SmoothAreaChart from '../components/SmoothAreaChart.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { formatChartWeekday } from '../utils/localeFormat.js'
import '../components/SmoothAreaChart.css'

export default function ProviderContactChart({ series, t }) {
  const { locale } = useLocale()
  const list = Array.isArray(series) ? series : []
  const mapped = list.map((d) => ({
    label: formatChartWeekday(d.dayKey || d.day, locale, { long: false }),
    tipLabel: formatChartWeekday(d.dayKey || d.day, locale, { long: true }),
    value: d.taps || 0,
    detail: (
      <ul>
        <li>
          <i className="call" />
          {t('provider.dash.calls')}
          <b>{d.call ?? 0}</b>
        </li>
        <li>
          <i className="wa" />
          {t('provider.dash.whatsapp')}
          <b>{d.whatsapp ?? 0}</b>
        </li>
        <li>
          <i className="dir" />
          {t('provider.dash.directions')}
          <b>{d.directions ?? 0}</b>
        </li>
      </ul>
    ),
  }))

  return (
    <SmoothAreaChart
      series={mapped}
      metric={t('provider.analytics.totalTaps')}
      totalLabel={t('provider.analytics.totalTaps')}
      avgLabel={t('provider.analytics.avgDay')}
      peakLabel={t('provider.analytics.peakDay')}
      ariaLabel={t('provider.dash.contactChart')}
    />
  )
}
