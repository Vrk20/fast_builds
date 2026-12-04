export function toLocalDatetimeInput(ms) {
  const d = new Date(ms || Date.now());
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDisplayDate(dtStr) {
  if (!dtStr) return 'Unknown date';
  const d = new Date(dtStr);
  if (Number.isNaN(d.getTime())) return dtStr;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function extractDateFromFilename(name) {
  if (!name) return null;
  const m = name.match(/(20\d{2})[-_]?(\d{2})[-_]?(\d{2})[-_]?(\d{2})[-_]?(\d{2})(?:[-_]?(\d{2}))?/);
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : null;
}

export function extractExifDate(arrayBuffer, fallbackMs, filename) {
  try {
    const view = new DataView(arrayBuffer);
    if (view.getUint16(0, false) !== 0xFFD8) {
      return extractDateFromFilename(filename) || toLocalDatetimeInput(fallbackMs);
    }
    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xFFE1) {
        if (view.getUint32(offset + 2, false) !== 0x45786966) break;
        const tiffOffset = offset + 8;
        const little = view.getUint16(tiffOffset, false) === 0x4949;
        const firstIfd = view.getUint32(tiffOffset + 4, little);
        const entriesCount = view.getUint16(tiffOffset + firstIfd, little);
        let exifIfdPtr = null;
        for (let i = 0; i < entriesCount; i++) {
          const ent = tiffOffset + firstIfd + 2 + i * 12;
          if (view.getUint16(ent, little) === 0x8769) {
            exifIfdPtr = view.getUint32(ent + 8, little);
            break;
          }
        }
        if (exifIfdPtr) {
          const subCount = view.getUint16(tiffOffset + exifIfdPtr, little);
          for (let i = 0; i < subCount; i++) {
            const ent = tiffOffset + exifIfdPtr + 2 + i * 12;
            const tag = view.getUint16(ent, little);
            if (tag === 0x9003 || tag === 0x9004) {
              const valOffset = view.getUint32(ent + 8, little);
              let s = '';
              for (let j = 0; j < 19; j++) {
                s += String.fromCharCode(view.getUint8(tiffOffset + valOffset + j));
              }
              const m = s.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/);
              if (m) return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
            }
          }
        }
        break;
      } else if ((marker & 0xFF00) !== 0xFF00) {
        break;
      } else {
        offset += view.getUint16(offset, false);
      }
    }
  } catch (err) {
    // Fallback to filename or file timestamp
  }
  return extractDateFromFilename(filename) || toLocalDatetimeInput(fallbackMs);
}

export function fileToResizedDataUrl(file, maxW = 1100) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.82), canvas });
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function dataUrlToCanvas(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext('2d').drawImage(img, 0, 0);
      resolve(canvas);
    };
    img.onerror = reject;
    img.src = dataUrl;
  });
}
