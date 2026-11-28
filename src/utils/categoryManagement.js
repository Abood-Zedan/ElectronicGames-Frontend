const svgNamespace = 'http://www.w3.org/2000/svg';
const shapes = new Set(['path','rect','circle','ellipse','line','polyline','polygon']);
const svgElements = new Set([...shapes,'svg','g','defs','linearGradient','radialGradient','stop','title','desc']);
const presentation = new Set(['fill','stroke','color','opacity','fill-opacity','stroke-opacity','stroke-width','stroke-linecap','stroke-linejoin','stroke-miterlimit','stroke-dasharray','stroke-dashoffset','fill-rule','clip-rule','transform','vector-effect']);
const attributes = {
  svg: ['viewBox','width','height','preserveAspectRatio','version','role','aria-hidden','aria-label','focusable'],
  path: ['d','pathLength'], rect: ['x','y','width','height','rx','ry'], circle: ['cx','cy','r'], ellipse: ['cx','cy','rx','ry'],
  line: ['x1','y1','x2','y2'], polyline: ['points'], polygon: ['points'],
  linearGradient: ['x1','y1','x2','y2','gradientUnits','gradientTransform','spreadMethod'],
  radialGradient: ['cx','cy','r','fx','fy','fr','gradientUnits','gradientTransform','spreadMethod'], stop: ['offset','stop-color','stop-opacity'],
};
const svgError = 'Use a safe static SVG with shapes and presentation attributes, without CSS, scripts or external resources.';

async function readBytes(blob) {
  if (typeof blob.arrayBuffer === 'function') return new Uint8Array(await blob.arrayBuffer());
  return new Promise((resolve,reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(new Uint8Array(reader.result)); reader.onerror = reject; reader.readAsArrayBuffer(blob);
  });
}

// Preflight only. The backend's bounded XML allowlist remains authoritative and
// sanitizes again before storage and serving. SVG is never inserted into HTML.
function validateStaticSvg(bytes) {
  try {
    const encoding = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : 'utf-8';
    const source = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    if (/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(source)) return svgError;
    const document = new DOMParser().parseFromString(source, 'image/svg+xml');
    const root = document.documentElement;
    if (document.querySelector('parsererror') || document.doctype || root.localName !== 'svg' || root.namespaceURI !== svgNamespace) return svgError;
    const ids = new Map(), references = [];
    let nodes = 0, elements = 0, shapeCount = 0, gradients = 0, stops = 0;
    const stack = [{ node: root, depth: 0 }];
    while (stack.length) {
      const { node, depth } = stack.pop();
      if (++nodes > 6000 || depth > 32 || [4,7,10].includes(node.nodeType)) return svgError;
      if (node.nodeType !== 1) {
        if (node.nodeType === 3 && !['title','desc'].includes(node.parentNode.localName) && node.textContent.trim()) return svgError;
        continue;
      }
      const tag = node.localName;
      if (++elements > 2000 || node.attributes.length > 32 || node.namespaceURI !== svgNamespace || !svgElements.has(tag) || (tag === 'svg' && node !== root)) return svgError;
      if (shapes.has(tag) && ++shapeCount > 512 || ['linearGradient','radialGradient'].includes(tag) && ++gradients > 64 || tag === 'stop' && ++stops > 512) return svgError;
      for (const attribute of node.attributes) {
        if (attribute.namespaceURI === 'http://www.w3.org/2000/xmlns/') {
          if (![svgNamespace,'http://www.w3.org/1999/xlink'].includes(attribute.value)) return svgError;
          continue;
        }
        const name = attribute.name, value = attribute.value.trim();
        if (attribute.namespaceURI || value.length > 32768 || !(name === 'id' || presentation.has(name) || (attributes[tag] || []).includes(name))) return svgError;
        if (name === 'id') {
          if (!/^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/.test(value) || ids.has(value)) return svgError;
          ids.set(value,tag);
        }
        if (['fill','stroke','color','stop-color'].includes(name)) {
          const reference = /^url\(#([A-Za-z_][A-Za-z0-9_.-]{0,63})\)$/.exec(value);
          if (reference) { if (['color','stop-color'].includes(name)) return svgError; references.push(reference[1]); }
          else if (!/^(?:#[a-f\d]{3}|#[a-f\d]{4}|#[a-f\d]{6}|#[a-f\d]{8}|[a-z]{1,24}|(?:rgb|rgba|hsl|hsla)\([0-9.,%+\- ]{1,100}\))$/i.test(value)) return svgError;
        }
      }
      if ((shapes.has(tag) || ['stop','title','desc'].includes(tag)) && node.children.length) return svgError;
      for (const child of node.childNodes) stack.push({ node: child, depth: depth + 1 });
    }
    return shapeCount && references.length <= 2000 && references.every(id => ['linearGradient','radialGradient'].includes(ids.get(id))) ? null : svgError;
  } catch { return svgError; }
}

export async function validateCategoryIcon(file) {
  if (!file) return null;
  if (file.size <= 0 || file.size > 2 * 1024 * 1024) return 'Icon must be non-empty and at most 2 MiB.';
  const extension = file.name.split('.').pop().toLowerCase();
  const mime = { png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml' }[extension];
  if (!mime || file.type.toLowerCase() !== mime) return 'Choose PNG, JPG/JPEG, WebP or a safe static SVG with a matching file type.';
  try {
    const bytes = await readBytes(extension === 'svg' ? file : file.slice(0,12));
    if (extension === 'svg') return validateStaticSvg(bytes);
    const starts = signature => signature.every((value,index) => bytes[index] === value);
    const valid = extension === 'png' ? starts([137,80,78,71,13,10,26,10]) : ['jpg','jpeg'].includes(extension)
      ? starts([255,216,255]) : bytes.length === 12 && starts([82,73,70,70]) && [87,69,66,80].every((value,index) => bytes[index+8] === value);
    return valid ? null : 'The file content does not match its image format.';
  } catch { return 'The selected icon could not be read.'; }
}

export async function validateCategoryDraft(name, { icon, removeIcon = false } = {}) {
  const errors = {};
  if (typeof name !== 'string' || !name.trim()) errors.name = 'Category name is required.';
  if (icon && removeIcon) errors.icon = 'Choose a replacement icon or Remove icon, not both.';
  else { const error = await validateCategoryIcon(icon); if (error) errors.icon = error; }
  return errors;
}

export function categoryErrorMessage(error) {
  if (error?.outcomeUnknown) return 'The request outcome is uncertain. Do not repeat it. Close the dialog and reload categories to check the saved state first.';
  if (error?.status === 401) return 'Your session has expired. Sign in again.';
  if (error?.status === 403) return 'You do not have permission to perform this operation.';
  if (error?.kind === 'timeout') return 'Loading categories timed out. Please retry.';
  return error?.message && error.message !== '...' ? error.message : 'The category request could not be completed.';
}
