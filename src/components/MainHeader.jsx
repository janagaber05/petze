import './MainHeader.css'

function MainHeader({ title, subtitle, leading, actions, className = '' }) {
  return (
    <header className={`main-header ${className}`.trim()}>
      <div className="main-header-start">
        {leading ? <div className="main-header-leading">{leading}</div> : null}
        {title ? (
          <div className="main-header-titles">
            <h1>{title}</h1>
            {subtitle ? <p className="main-header-subtitle">{subtitle}</p> : null}
          </div>
        ) : null}
      </div>
      {actions ? <div className="main-header-actions">{actions}</div> : null}
    </header>
  )
}

export default MainHeader
