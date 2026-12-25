// Cuántas columnas y qué alto tienen los botones para llenar bien cada pantalla.
const SIZES = { // ancho mínimo y máximo de un botón, y alto mínimo
  phone: { gap: 12, s: [74, 100, 68], m: [104, 150, 82], l: [150, 230, 130] },
  tablet: { gap: 16, s: [128, 190, 88], m: [170, 290, 108], l: [250, 400, 170] },
};

/** Teléfono, de pie o tumbado. Mismos cortes que en app.css: un iPad tumbado, aun con las barras de Safari, no lo es. */
export const isPhone = (width, height) => width < 700 || height <= 460;

export function arrange({ count, width, height, size = 'm', phone }) {
  const kind = SIZES[phone ? 'phone' : 'tablet'], { gap } = kind, [min, max, low] = kind[size];
  const most = Math.max(1, Math.floor((width + gap) / (min + gap))), least = Math.min(most, Math.ceil((width + gap) / (max + gap)));
  const widthOf = (columns) => (width - gap * (columns - 1)) / columns;
  let best = null;
  for (let columns = least; columns <= most; columns++) {
    const rows = Math.ceil(count / columns), room = (height - gap * (rows - 1)) / rows, w = widthOf(columns);
    if (room < low) continue;
    const tall = Math.min(room, w * 1.12), area = Math.min(w, tall * 1.75) * tall; // ni torres ni tiras
    if (!best || area > best.area) best = { columns, height: Math.floor(tall), fits: true, area };
  }
  if (best) return { columns: best.columns, height: best.height, fits: true, gap };
  const comfortable = Math.min(widthOf(most), low * 1.3), visible = Math.max(1, Math.floor((height + gap) / (comfortable + gap)));
  return { columns: most, height: Math.floor((height + gap) / (visible + 0.35)) - gap, fits: false, gap };
}
