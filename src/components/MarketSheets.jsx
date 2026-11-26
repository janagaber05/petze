import BottomSheet from './BottomSheet.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import { CheckIcon } from './Icons.jsx'
import {
  defaultMarketFilters,
  marketAgeOptions,
  marketGenderOptions,
  marketSortOptions,
} from '../data/marketFilters.js'
import './MarketSheets.css'

function ChipGroup({ label, options, value, onChange }) {
  const { tOr } = useLocale()
  return (
    <div className="mkt-filter-block">
      <span className="label">{label}</span>
      <div className="mkt-chip-row">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`chip${value === option.id ? ' on' : ''}`}
            onClick={() => onChange(option.id)}
          >
            {tOr(`marketOpt.${option.id}`, option.label)}
          </button>
        ))}
      </div>
    </div>
  )
}

export function MarketFilterSheet({ open, onClose, draft, setDraft, areas, onApply, resultCount }) {
  const { t, tOr } = useLocale()
  const set = (key, value) => setDraft((prev) => ({ ...prev, [key]: value }))

  return (
    <BottomSheet open={open} title={t('market.filters')} onClose={onClose}>
      <div className="mkt-filter-block">
        <span className="label">{t('market.priceEgp')}</span>
        <div className="mkt-price-row">
          <input
            type="number"
            inputMode="numeric"
            min="0"
            placeholder={t('market.min')}
            aria-label={t('market.minPrice')}
            value={draft.priceMin}
            onChange={(event) => set('priceMin', event.target.value)}
          />
          <span aria-hidden="true">–</span>
          <input
            type="number"
            inputMode="numeric"
            min="0"
            placeholder={t('market.max')}
            aria-label={t('market.maxPrice')}
            value={draft.priceMax}
            onChange={(event) => set('priceMax', event.target.value)}
          />
        </div>
      </div>

      <ChipGroup label={t('market.age')} options={marketAgeOptions} value={draft.age} onChange={(v) => set('age', v)} />
      <ChipGroup
        label={t('market.gender')}
        options={marketGenderOptions}
        value={draft.gender}
        onChange={(v) => set('gender', v)}
      />
      <ChipGroup
        label={t('market.area')}
        options={[{ id: 'any', label: 'Any' }, ...areas.map((a) => ({ id: a, label: tOr(`areas.${a}`, a) }))]}
        value={draft.area}
        onChange={(v) => set('area', v)}
      />

      <div className="mkt-filter-block mkt-row">
        <span>{t('market.verifiedOnly')}</span>
        <button
          type="button"
          role="switch"
          aria-checked={draft.verifiedOnly}
          aria-label={t('market.verifiedOnly')}
          className={`toggle${draft.verifiedOnly ? ' on' : ''}`}
          onClick={() => set('verifiedOnly', !draft.verifiedOnly)}
        >
          <span className="toggle-knob" />
        </button>
      </div>

      <div className="sheet-actions-row">
        <button type="button" className="btn btn-ghost" onClick={() => setDraft(defaultMarketFilters)}>
          {t('common.reset')}
        </button>
        <button type="button" className="btn btn-primary" onClick={onApply}>
          {t(resultCount === 1 ? 'market.showOne' : 'market.showMany', { count: resultCount })}
        </button>
      </div>
    </BottomSheet>
  )
}

export function MarketSortSheet({ open, onClose, value, onSelect }) {
  const { t, tOr } = useLocale()
  return (
    <BottomSheet open={open} title={t('market.sortBy')} onClose={onClose}>
      <div className="mkt-sort-list">
        {marketSortOptions.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`mkt-sort-row${value === option.id ? ' on' : ''}`}
            onClick={() => onSelect(option.id)}
          >
            <span>{tOr(`marketOpt.${option.id}`, option.label)}</span>
            {value === option.id ? <CheckIcon /> : null}
          </button>
        ))}
      </div>
    </BottomSheet>
  )
}
