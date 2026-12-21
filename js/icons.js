const SVG_NS = "http://www.w3.org/2000/svg";

const PATHS = {
  bed: ["M3 19V8M3 14h18v5M21 14v-2a3 3 0 0 0-3-3h-8v5", "M6.2 10.7h.01"],
  bath: ["M4 12h16v2a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-2Z", "M6 12V6a2 2 0 0 1 4 0", "M5 19l-1 1.5M19 19l1 1.5"],
  home: ["M3 11.5 12 4l9 7.5", "M5.5 10v9.5h13V10", "M9.5 19.5V14h5v5.5"],
  car: ["M4 16v-4l2.2-4h11.6L20 12v4", "M4 12h16v4h-2.5v-2h-11v2H4v-4Z", "M7 16h.01M17 16h.01"],
  ruler: ["M4 17.5 17.5 4 20 6.5 6.5 20 4 17.5Z", "M8 14.5l2 2M11 11.5l2 2M14 8.5l2 2"],
  arrowRight: ["M5 12h14M14 7l5 5-5 5"],
  arrowLeft: ["M19 12H5M10 7l-5 5 5 5"],
  arrowUp: ["M12 19V5M7 10l5-5 5 5"],
  arrowDown: ["M12 5v14M7 14l5 5 5-5"],
  chevronLeft: ["M15 5l-7 7 7 7"],
  chevronRight: ["M9 5l7 7-7 7"],
  close: ["M6 6l12 12M18 6 6 18"],
  menu: ["M4 8h16M4 16h16"],
  expand: ["M9 4H4v5M15 4h5v5M9 20H4v-5M20 15v5h-5"],
  pin: ["M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z", "M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"],
  phone: ["M6.5 3.5 9 7 7.5 9c1.2 2.3 3.2 4.3 5.5 5.5L15 13l3.5 2.5-.5 4c-8.3.5-14.5-5.7-14-14l2.5-2Z"],
  copy: ["M9 9h10v11H9V9Z", "M5 15H4V4h11v1"],
  whatsapp: [
    "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z",
  ],
  external: ["M14 4h6v6M20 4l-9 9", "M19 14v5H5V5h5"],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  alert: ["M12 3 2.8 20h18.4L12 3Z", "M12 9v5M12 17h.01"],
  trash: ["M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"],
  edit: ["m4 20 4.2-1 10.6-10.6a1.5 1.5 0 0 0 0-2.1l-1.1-1.1a1.5 1.5 0 0 0-2.1 0L5 15.8 4 20Z", "M13.5 6.5l4 4"],
  plus: ["M12 5v14M5 12h14"],
  upload: ["M12 16V4M7 9l5-5 5 5", "M4 17v3h16v-3"],
  image: ["M4 5h16v14H4V5Z", "M4 16l4.5-4.5 3.5 3.5 2.5-2.5L20 18", "M15.5 9h.01"],
  cover: ["M4 5h16v14H4V5Z", "M8 15.5l3-3 2 2 3-3 2.5 2.5", "M8 9h.01"],
  logout: ["M10 5H5v14h5", "M14 8l4 4-4 4M18 12H9"],
  more: ["M5 12h.01M12 12h.01M19 12h.01"],
  lock: ["M6 11h12v9H6v-9Z", "M8.5 11V8a3.5 3.5 0 0 1 7 0v3"],
  save: ["M5 4h12l2 2v14H5V4Z", "M8 4v6h8V4M8 20v-6h8v6"],
  info: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M12 11v5M12 8h.01"],
  snow: ["M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 5l2.5 2 2.5-2M9.5 19l2.5-2 2.5 2"],
  sun: ["M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z", "M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"],
};

export function icon(name, { size = 20, className = "" } = {}) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  const solid = name === "whatsapp";
  svg.setAttribute("fill", solid ? "currentColor" : "none");
  svg.setAttribute("stroke", solid ? "none" : "currentColor");
  svg.setAttribute("stroke-width", solid ? "0" : "1.6");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add("icon");
  if (className) svg.classList.add(...className.split(" ").filter(Boolean));
  for (const pathData of PATHS[name] ?? PATHS.info) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", pathData);
    svg.append(path);
  }
  return svg;
}
