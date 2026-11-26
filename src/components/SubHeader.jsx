import { useNavigate } from 'react-router-dom'
import { BackIcon } from './Icons.jsx'
import { useLocale } from '../context/LocaleContext.jsx'
import './SubHeader.css'

function SubHeader({
  title,
  onBack,
  backTo,
  action,
  actions,
  hideBack = false,
  className = '',
}) {
  const navigate = useNavigate()
  const { t } = useLocale()
  const end = action ?? actions

  function handleBack() {
    if (onBack) {
      onBack()
      return
    }
    if (backTo) {
      navigate(backTo)
      return
    }
    if (window.history.length > 1) navigate(-1)
    else navigate('/')
  }

  return (
    <header className={`sub-header ${className}`.trim()}>
      {hideBack ? (
        <span className="sub-header-spacer" aria-hidden="true" />
      ) : (
        <button
          type="button"
          className="icon-button glass-btn sub-header-back"
          aria-label={t('common.back')}
          onClick={handleBack}
        >
          <BackIcon />
        </button>
      )}
      <h1>{title}</h1>
      {end ? <div className="sub-header-end">{end}</div> : <span className="sub-header-spacer" aria-hidden="true" />}
    </header>
  )
}

export default SubHeader
