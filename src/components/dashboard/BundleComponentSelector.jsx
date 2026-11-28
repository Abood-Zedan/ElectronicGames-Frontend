export default function BundleComponentSelector({ values, onChange, products, existing, busy, error }) {
  const replace = values.replaceComponents;
  const update = (index, field, value) => onChange({ ...values, items: values.items.map((item, i) => i === index ? { ...item, [field]: value } : item) });
  return <section className="managed-bundle-components"><h3>Component products</h3>
    {existing && <label className="bundle-management-checkbox"><input name="replaceComponents" type="checkbox" checked={replace} disabled={busy} onChange={event => onChange({ ...values, replaceComponents: event.target.checked })} />Replace the complete component selection. Unchecking preserves every saved component.</label>}
    <p className="bundle-management-note">At least two distinct products are required. Changes replace the complete selection. Zero stock is allowed and may produce ComingSoon availability. Activation status is not exposed by the product API; the backend validates active products and categories.</p>
    {products.loading && <p role="status">Loading product choices…</p>}{products.error && <div className="bundle-management-error" role="alert">Product choices could not load. Saved components remain unchanged. <button type="button" onClick={products.retry}>Retry product choices</button></div>}
    {!products.loading && !products.error && !products.data.length && <p>No component products are available.</p>}
    <fieldset disabled={busy || !replace || products.loading || Boolean(products.error)}><legend className="sr-only">Bundle component selection</legend>
      {values.items.map((item, index) => <div className="bundle-component-row" key={index}>
        <label>Product {index + 1}<select aria-label={`Component ${index + 1} product`} value={item.productId} onChange={event => update(index, 'productId', event.target.value)}><option value="">Select a product</option>
          {item.productId && !(products.data || []).some(product => String(product.id) === item.productId) && <option value={item.productId} disabled>{existing?.components.find(component => String(component.productId) === item.productId)?.product.name || `Product #${item.productId}`} — not in loaded catalog</option>}
          {(products.data || []).map(product => <option key={product.id} value={product.id} disabled={values.items.some((other, i) => i !== index && Number(other.productId) === product.id)}>{product.name} (#{product.id})</option>)}</select></label>
        <label>Required quantity<input aria-label={`Component ${index + 1} quantity`} type="number" min="1" max="2147483647" step="1" value={item.quantity} onChange={event => update(index, 'quantity', event.target.value)} /></label>
        <button className="bundle-management-button secondary" type="button" aria-label={`Remove component ${index + 1}`} onClick={() => onChange({ ...values, items: values.items.filter((_, i) => i !== index) })}>Remove</button>
      </div>)}
      <button className="bundle-management-button secondary" type="button" onClick={() => onChange({ ...values, items: [...values.items, { productId: '', quantity: '1' }] })}>Add component</button>
    </fieldset>{error && <p className="bundle-management-field-error" id="bundle-items-error" role="alert">{error}</p>}
  </section>;
}
