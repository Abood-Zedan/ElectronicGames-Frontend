import { useEffect, useRef, useState } from 'react';
import { imageError } from '../../utils/productManagement.js';

function SelectedImage({ file }) {
  const image = useRef(null), [validatedFile, setValidatedFile] = useState(null);
  useEffect(() => {
    let active = true, url;
    imageError(file).then(error => {
      if (!active || error || !window.URL.createObjectURL) return;
      url = window.URL.createObjectURL(file); image.current.src = url; setValidatedFile(file);
    });
    return () => { active = false; if (url) window.URL.revokeObjectURL(url); };
  }, [file]);
  return <img ref={image} hidden={validatedFile !== file} alt={`Selected image: ${file.name}`} width="80" height="80" />;
}

export default function ProductSubImagePicker({ files, onChange, error }) {
  return <div className="products-sub-image-picker products-full">
    <label htmlFor="product-subImages">Add additional images<input id="product-subImages" name="subImages" type="file" accept=".png,.jpg,.jpeg,.webp" multiple onChange={event => {
      const selected = Array.from(event.target.files || []);
      if (selected.length) onChange(current => [...current, ...selected]);
      event.target.value = '';
    }} aria-invalid={Boolean(error)} aria-describedby="product-subImages-help" /></label>
    <p id="product-subImages-help" className="products-note">PNG, JPEG or WebP, up to 5 MiB each. Reopen the picker to append more selections. Remove an unsaved selection below to discard it.</p>
    {error && <p className="products-field-error" id="error-subImages">{[].concat(error).join(' ')}</p>}
    <div className="products-image-gallery">{files.map((file, index) => <div className="products-selected-sub-image" key={index}>
      <SelectedImage file={file} /><span>{file.name}</span><button className="products-button secondary" type="button" aria-label={`Discard selected image ${index + 1}: ${file.name}`} onClick={() => onChange(current => current.filter((_, i) => i !== index))}>Discard selection</button>
    </div>)}</div>
  </div>;
}
