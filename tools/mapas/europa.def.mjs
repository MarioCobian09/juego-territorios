// Definición del mapa `europa` (SPEC-MAP-006): 39 territorios en ocho regiones con bono. Los países salen de
// Natural Earth, completos, unidos o partidos con líneas a mano; el estilo es el de México (ADR-0032):
// líneas rectas, sin redondear, con la costa simplificada.
import { BESARABIA } from "./cortes.mjs";

export const meta = { id: "europa", name: "Europa", version: 1 };

export const estilo = {
  chaikin: false, suavidad: 0, pesoMinimo: 60, tolFrontera: 7, segmentoMaximo: 420,
  // Mares interiores permitidos: [x, y, radio] en px del SVG. El de Azov.
  mares: [[1207, 686, 30]],
};

export const continents = [
  { id: "islas", name: "Islas del Norte", bonus: 3, color: "#3fa7a3" },
  { id: "iberia", name: "Iberia", bonus: 2, color: "#d8a63a" },
  { id: "galia", name: "Galia", bonus: 3, color: "#5b84c4" },
  { id: "centro", name: "Europa Central", bonus: 5, color: "#a06ab4" },
  { id: "nordicos", name: "Países Nórdicos", bonus: 3, color: "#7fa8cf" },
  { id: "italia", name: "Italia", bonus: 2, color: "#4f9a63" },
  { id: "balcanes", name: "Balcanes", bonus: 5, color: "#c9674b" },
  { id: "este", name: "Europa del Este", bonus: 6, color: "#8f9a4a" },
];

const all = (...names) => names.map((c) => ({ c }));
const cut = (c, box) => ({ c, box });

// Alemania: la línea acaba en Polonia (no en el punto donde se juntan Alemania, Polonia y Chequia: ahí se
// tocarían cuatro territorios y no se sabría quién es vecino de quién).
const ALEMANIA_NORTE = [[5, 50.9], [9.5, 51.1], [12, 51.4], [14, 51.8], [16, 51.8], [16, 56], [5, 56]];
// Islas del Egeo orientales: pegadas a Turquía, quedarían como un borrón.
const EGEO = [[24.75, 36.5], [24.75, 38.3], [24.6, 40.35], [30, 40.35], [30, 34], [27, 34], [26.6, 36.5]];
// El mar de Mármara se rellena: a esta escala sería una rendija dentro de Turquía.
const MARMARA = [[26.1, 40], [29.4, 40.2], [29.3, 41.2], [28, 41.2], [27.3, 41], [26.7, 40.6], [26.15, 40.2]];
const ULSTER = [-8.3, 53.9, -5.35, 55.4];
const CRIMEA = [32, 44, 36.65, 46.4];
const DNIEPER = 33.2;

export const territories = [
  { id: "islandia", name: "Islandia", continent: "islas", src: all("Iceland") },
  { id: "irlanda", name: "Irlanda", continent: "islas", src: [...all("Ireland"), cut("United Kingdom", ULSTER)] },
  { id: "escocia", name: "Escocia", continent: "islas", src: [{ c: "United Kingdom", box: [-8, 55, 0, 59.2], minus: ULSTER }] },
  { id: "inglaterra", name: "Inglaterra", continent: "islas", src: [{ c: "United Kingdom", box: [-7, 49.8, 2, 55], minus: ULSTER }] },

  { id: "portugal", name: "Portugal", continent: "iberia", src: [cut("Portugal", [-10, 36, -6, 42.5])] },
  { id: "espana-norte", name: "Castilla", continent: "iberia", src: [cut("Spain", [-10, 40.2, -1.8, 44])] },
  { id: "espana-este", name: "Aragón", continent: "iberia", src: [cut("Spain", [-1.8, 38.7, 5, 43.5]), ...all("Andorra")] },
  { id: "espana-sur", name: "Andalucía", continent: "iberia", src: [cut("Spain", [-8, 35.9, -1.8, 40.2]), cut("Spain", [-1.8, 35.9, 1, 38.7])] },

  { id: "francia-norte", name: "Norte de Francia", continent: "galia", src: [cut("France", [-5.5, 46.8, 8.5, 51.5])] },
  { id: "francia-sur", name: "Sur de Francia", continent: "galia", src: [cut("France", [-5.5, 42, 8, 46.8]), ...all("Monaco")] },
  { id: "benelux", name: "Benelux", continent: "galia", src: [cut("Netherlands", [3, 50, 8, 54]), ...all("Belgium", "Luxembourg")] },

  { id: "alemania-norte", name: "Norte de Alemania", continent: "centro", src: [{ c: "Germany", poly: ALEMANIA_NORTE }] },
  { id: "alemania-sur", name: "Baviera", continent: "centro", src: [{ c: "Germany", minusPoly: ALEMANIA_NORTE }] },
  { id: "polonia", name: "Polonia", continent: "centro", src: all("Poland") },
  { id: "chequia", name: "Bohemia", continent: "centro", src: all("Czechia", "Slovakia") },
  { id: "alpes", name: "Alpes", continent: "centro", src: all("Austria", "Switzerland", "Liechtenstein") },
  { id: "hungria", name: "Hungría", continent: "centro", src: all("Hungary") },

  { id: "dinamarca", name: "Dinamarca", continent: "nordicos", src: [cut("Denmark", [7, 54, 13, 58])] },
  { id: "noruega", name: "Noruega", continent: "nordicos", src: [cut("Norway", [4, 57, 32, 72])] },
  { id: "suecia", name: "Suecia", continent: "nordicos", src: all("Sweden") },
  { id: "finlandia", name: "Finlandia", continent: "nordicos", src: all("Finland", "Åland") },

  { id: "italia-norte", name: "Norte de Italia", continent: "italia", src: [cut("Italy", [6, 42.9, 14, 47.2]), ...all("San Marino")] },
  { id: "italia-sur", name: "Sur de Italia", continent: "italia", src: [cut("Italy", [10, 36, 19, 42.9]), ...all("Vatican")] },
  { id: "cerdena", name: "Cerdeña y Córcega", continent: "italia", src: [cut("Italy", [7.5, 38.5, 9.95, 41.4]), cut("France", [8.2, 41, 9.8, 43.2])] },

  { id: "croacia", name: "Croacia y Bosnia", continent: "balcanes", src: all("Slovenia", "Croatia", "Bosnia and Herz.") },
  { id: "serbia", name: "Serbia", continent: "balcanes", src: all("Serbia", "Kosovo", "Montenegro") },
  { id: "albania", name: "Albania y Macedonia", continent: "balcanes", src: all("Albania", "Macedonia") },
  { id: "grecia", name: "Grecia", continent: "balcanes", src: [{ c: "Greece", minusPoly: EGEO }] },
  { id: "bulgaria", name: "Bulgaria", continent: "balcanes", src: all("Bulgaria") },
  { id: "rumania", name: "Rumania", continent: "balcanes", src: [...all("Romania", "Moldova"), { c: "Ukraine", poly: BESARABIA }] },
  { id: "turquia", name: "Turquía", continent: "balcanes", src: [cut("Turkey", [25.5, 35.8, 34, 42.2]), { tierra: MARMARA }] },

  { id: "baltico", name: "Países Bálticos", continent: "este", src: [...all("Estonia", "Latvia", "Lithuania"), cut("Russia", [19, 54, 23, 55.5])] },
  { id: "bielorrusia", name: "Bielorrusia", continent: "este", src: all("Belarus") },
  { id: "ucrania-oeste", name: "Kiev", continent: "este", src: [{ c: "Ukraine", box: [22, 44, DNIEPER, 53], minusPoly: BESARABIA }] },
  { id: "ucrania-este", name: "Crimea y Donbás", continent: "este", src: [cut("Ukraine", [DNIEPER, 44, 41, 53]), cut("Russia", CRIMEA)] },
  { id: "rusia-oeste", name: "Moscú", continent: "este", src: [cut("Russia", [27, 50, 45, 60])] },
  { id: "rusia-norte", name: "Arcángel", continent: "este", src: [cut("Russia", [27, 60, 56, 69.5])] },
  { id: "volga", name: "Volga", continent: "este", src: [cut("Russia", [45, 50, 56, 60])] },
  { id: "caucaso", name: "Cáucaso Norte", continent: "este", src: [cut("Russia", [36.65, 41, 49.5, 50])] },
];

export const links = [
  ["islandia", "escocia", { sea: [[-14.2, 64.5], [-5.4, 58.4]] }],
  ["islandia", "noruega", { sea: [[-13.8, 65.2], [5.2, 62.1]] }],
  ["irlanda", "escocia", { sea: [[-6.1, 55.1], [-5.1, 55.2]] }],
  ["irlanda", "inglaterra", { sea: [[-6.3, 53.2], [-4.4, 53.1]] }],
  ["escocia", "inglaterra"],
  ["escocia", "noruega", { sea: [[-2, 57.5], [5.6, 59]] }],
  ["inglaterra", "francia-norte", { sea: [[0.3, 50.9], [0.9, 49.9]] }],
  ["inglaterra", "benelux", { sea: [[1.5, 52.4], [4.4, 52.3]] }],
  ["portugal", "espana-norte"], ["portugal", "espana-sur"],
  ["espana-norte", "espana-sur"], ["espana-norte", "espana-este"], ["espana-este", "espana-sur"],
  ["espana-norte", "francia-sur"], ["espana-este", "francia-sur"],
  ["francia-norte", "francia-sur"], ["francia-norte", "benelux"], ["francia-norte", "alemania-sur"],
  ["francia-norte", "alpes"], ["francia-sur", "alpes"], ["francia-sur", "italia-norte"],
  ["francia-sur", "cerdena", { sea: [[6.4, 43.2], [8.7, 42.3]] }],
  ["benelux", "alemania-norte"], ["benelux", "alemania-sur"],
  ["alemania-norte", "alemania-sur"], ["alemania-norte", "polonia"], ["alemania-norte", "dinamarca"],
  ["alemania-sur", "chequia"], ["alemania-sur", "polonia"], ["alemania-sur", "alpes"],
  ["polonia", "chequia"], ["polonia", "baltico"], ["polonia", "bielorrusia"], ["polonia", "ucrania-oeste"],
  ["chequia", "alpes"], ["chequia", "hungria"], ["chequia", "ucrania-oeste"],
  ["alpes", "hungria"], ["alpes", "italia-norte"], ["alpes", "croacia"],
  ["hungria", "croacia"], ["hungria", "serbia"], ["hungria", "rumania"], ["hungria", "ucrania-oeste"],
  ["dinamarca", "noruega", { sea: [[9.6, 57.3], [8.5, 58.3]] }],
  ["dinamarca", "suecia", { sea: [[10.6, 56.5], [12.8, 56.9]] }],
  ["noruega", "suecia"], ["noruega", "finlandia"], ["noruega", "rusia-norte"],
  ["suecia", "finlandia"], ["finlandia", "rusia-norte"],
  ["finlandia", "baltico", { sea: [[24.9, 60.2], [25, 59.5]] }],
  ["suecia", "baltico", { sea: [[16.7, 57.5], [21.4, 57]] }],
  ["italia-norte", "italia-sur"], ["italia-norte", "croacia"],
  ["italia-sur", "cerdena", { sea: [[12.4, 41.6], [9.7, 40.6]] }],
  ["italia-sur", "grecia", { sea: [[17.1, 39.1], [20.9, 38.6]] }],
  ["croacia", "serbia"],
  ["serbia", "albania"], ["serbia", "bulgaria"], ["serbia", "rumania"],
  ["albania", "grecia"], ["albania", "bulgaria"],
  ["grecia", "bulgaria"], ["grecia", "turquia"],
  ["bulgaria", "rumania"], ["bulgaria", "turquia"],
  ["turquia", "ucrania-este", { sea: [[33.3, 42], [33.9, 44.5]] }],
  ["rumania", "ucrania-oeste"],
  ["baltico", "bielorrusia"], ["baltico", "rusia-oeste"],
  ["bielorrusia", "ucrania-oeste"], ["bielorrusia", "rusia-oeste"],
  ["ucrania-oeste", "ucrania-este"], ["ucrania-oeste", "rusia-oeste"],
  ["ucrania-este", "rusia-oeste"], ["ucrania-este", "caucaso"],
  ["rusia-oeste", "rusia-norte"], ["rusia-oeste", "volga"], ["rusia-oeste", "caucaso"],
  ["rusia-norte", "volga"], ["volga", "caucaso"],
];

export const labelOverrides = {
  alpes: [14, 47.4],
  noruega: [9, 61.3],
  suecia: [15.5, 62.5],
  croacia: [17.2, 44.8],
  "italia-sur": [15.6, 41],
  grecia: [21.9, 39.4],
  inglaterra: [-1.4, 52.5],
  turquia: [30.5, 39],
};

export const bonusBadges = {
  islas: [-13, 57.5],
  iberia: [-11.5, 43.8],
  galia: [-6.5, 46.8],
  centro: [3.4, 55.7],
  nordicos: [8, 66.5],
  italia: [11.5, 38.8],
  balcanes: [22, 33.7],
  este: [40, 42.2],
};

export const oceans = [
  { name: "Océano Atlántico", at: [-12.5, 49.2] },
  { name: "Mar Mediterráneo", at: [9.5, 36.4] },
  { name: "Mar de Noruega", at: [-5, 68.4] },
];
