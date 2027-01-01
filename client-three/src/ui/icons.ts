/** Small pictures shared by the HUD (as SVG) and the edge-of-screen guides (as canvas paths). 24 units wide. */
export const ICON = {
  leave: "M3 2h11v4h-3V5H6v14h5v-1h3v4H3zM15.500 6.500L22 12l-6.500 5.500V14H9v-4h6.500z",
  skull: "M12 2C6.500 2 3 5.800 3 10.600c0 3 1.400 5 3.200 6.200V20.500h2.400v-2h1.500v2h3.800v-2h1.500v2h2.400v-3.700c1.800-1.200 3.200-3.200 3.200-6.200C21 5.800 17.500 2 12 2zM8.300 8.600a2.400 2.400 0 1 1 0 4.800 2.400 2.400 0 0 1 0-4.800zM15.700 8.600a2.400 2.400 0 1 1 0 4.800 2.400 2.400 0 0 1 0-4.800zM12 13l1.600 2.900h-3.200z",
  bag: "M7.500 1.500l2.300 1.600L12 1.500l2.200 1.600 2.300-1.600-1.300 4.500H8.800zM8 7.400h8c3.300 2.300 5.500 6 5.500 9.600 0 3.700-2.500 5.500-6 5.500h-7c-3.500 0-6-1.800-6-5.500 0-3.600 2.200-7.300 5.500-9.600zM9 12v6.500h6V12z",
  person: "M12 2a4.600 4.600 0 0 1 4.600 4.600v1.200A4.600 4.600 0 0 1 12 12.400a4.600 4.600 0 0 1-4.600-4.600V6.600A4.600 4.600 0 0 1 12 2zM3 21.500v-2.300c0-3 2.600-5.200 5.600-5.200h6.800c3 0 5.600 2.200 5.600 5.200v2.300z",
  chest: "M5 4h14a3.500 3.500 0 0 1 3.500 3.500V11H15V9.500H9V11H1.500V7.500A3.500 3.500 0 0 1 5 4zM1.500 12.800H9v2.700h6v-2.700h7.500V20.500h-21zM10.800 11.300h2.400v2.400h-2.400z",
  cross: "M5.500 2.500L12 9l6.500-6.500 3 3L15 12l6.500 6.500-3 3L12 15l-6.500 6.500-3-3L9 12 2.500 5.500z",
  aegis: "M12 1l9 3v7c0 6-4 10-9 12-5-2-9-6-9-12V4zM10.400 5.500v4H6.500v3.200h3.900V19h3.200v-6.300h3.900V9.500h-3.900v-4z",
  ship: "M12 1l2.200 4.500V9.500L22.500 14v3.200l-8.300-1.700V19l3.200 2v2L12 21.800 6.600 23v-2l3.200-2v-3.500L1.500 17.200V14l8.300-4.500V5.500z",
  boss: "M1.500 5l5 4.500L12 1.500l5.500 8 5-4.500-2.300 11H3.800zM4 18h16v4.500H4zM12 10.200l-2 2.600 2 2.600 2-2.600z",
  shop: "M3.500 1.500h17L23 8.500a2.800 2.800 0 0 1-5.500 1 2.800 2.800 0 0 1-5.500 0 2.800 2.800 0 0 1-5.500 0 2.800 2.800 0 0 1-5.500-1zM3 13.300h18v9.200h-6.500v-6h-5v6H3z",
};
export type IconName = keyof typeof ICON;

export function icon(name: IconName): SVGSVGElement {
  const box = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  box.setAttribute("viewBox", "0 0 24 24");
  box.ariaHidden = "true";
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", ICON[name]);
  p.setAttribute("fill", "currentColor");
  p.setAttribute("fill-rule", "evenodd");
  box.append(p);
  return box;
}
