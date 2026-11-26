function OrderNumber({ number, className }) {
  const clean = String(number || '').replace(/^#/, '')
  return (
    <bdi dir="ltr" className={className}>
      #{clean}
    </bdi>
  )
}

export default OrderNumber
