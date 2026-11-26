function Screen({ title, text }) {
  return (
    <section className="page">
      <h1>{title}</h1>
      <p className="caption">{text}</p>
    </section>
  )
}

export default Screen
