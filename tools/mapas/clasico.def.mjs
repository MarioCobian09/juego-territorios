// Definición del mapa `clasico` (SPEC-MAP-004).
// Variante de seis continentes y 43 territorios grandes, con el aire de los tableros
// clásicos de conquista, pero con división, nombres y conexiones propios (ADR-0010, ADR-0021):
// las fronteras siguen agrupaciones de países reales y los estrechos reales.
// Mismo formato que mundo.def.mjs: países de Natural Earth completos o recortados con cajas.
import { O19, URAL, OB, YENISEI, OJOTSK, E180, entre, NUEVA_ZEMBLA, ALTAI, UNGAVA, PAPUA, EGEO, BESARABIA, PERU_NORTE } from "./cortes.mjs";

export const meta = { id: "clasico", name: "El Mundo Clásico", version: 1 };

export const continents = [
  { id: "america-norte", name: "América del Norte", bonus: 5, color: "#d8b545" },
  { id: "sudamerica", name: "América del Sur", bonus: 2, color: "#e08a3c" },
  { id: "europa", name: "Europa", bonus: 5, color: "#6b8cc7" },
  { id: "africa", name: "África", bonus: 4, color: "#cf5f55" },
  { id: "asia", name: "Asia", bonus: 7, color: "#78a557" },
  { id: "oceania", name: "Oceanía", bonus: 3, color: "#9a7bbf" },
];

const all = (...names) => names.map((c) => ({ c }));
const cut = (c, box) => ({ c, box });

export const territories = [
  // América del Norte (9)
  { id: "alaska", name: "Alaska", continent: "america-norte", src: [cut("United States of America", [-180, 50, -141, 72])] },
  { id: "artico", name: "Ártico Canadiense", continent: "america-norte", src: [{ c: "Canada", box: [-141.1, 58, -55, 84], minusPoly: UNGAVA }] },
  { id: "groenlandia", name: "Groenlandia", continent: "america-norte", src: all("Greenland") },
  { id: "canada-oeste", name: "Canadá Occidental", continent: "america-norte", src: [cut("Canada", [-141.1, 41, -95.5, 58]), cut("United States of America", [-141, 50, -129, 60.5])] },
  { id: "ontario", name: "Ontario", continent: "america-norte", src: [cut("Canada", [-95.5, 41, -80, 58]), cut("Canada", [-80, 41, -74.5, 46])] },
  { id: "canada-este", name: "Canadá Oriental", continent: "america-norte", src: [cut("Canada", [-80, 46, -52, 58]), cut("Canada", [-74.5, 41, -52, 46]), { c: "Canada", poly: UNGAVA }, ...all("St. Pierre and Miquelon")] },
  { id: "eeuu-oeste", name: "Oeste de EE. UU.", continent: "america-norte", src: [cut("United States of America", [-125, 24, -100, 50])] },
  { id: "eeuu-este", name: "Este de EE. UU.", continent: "america-norte", src: [cut("United States of America", [-100, 24, -66, 50])] },
  {
    id: "mexico", name: "México y Centroamérica", continent: "america-norte",
    src: all("Mexico", "Guatemala", "Belize", "El Salvador", "Honduras", "Nicaragua", "Costa Rica", "Panama", "Cuba", "Jamaica", "Haiti", "Dominican Rep.", "Puerto Rico", "Bahamas"),
  },
  // América del Sur (4)
  { id: "norte-andino", name: "Norte Andino", continent: "sudamerica", src: [cut("Peru", PERU_NORTE), ...all("Colombia", "Venezuela", "Ecuador", "Guyana", "Suriname", "Trinidad and Tobago"), cut("France", [-55, 1, -51, 6.5])] },
  { id: "andes-centrales", name: "Andes Centrales", continent: "sudamerica", src: [{ c: "Peru", minus: PERU_NORTE }, ...all("Bolivia")] },
  { id: "brasil", name: "Brasil", continent: "sudamerica", src: all("Brazil") },
  { id: "cono-sur", name: "Cono Sur", continent: "sudamerica", src: [...all("Argentina", "Uruguay", "Paraguay", "Falkland Is."), cut("Chile", [-80, -56, -66, -17])] },
  // Europa (7)
  { id: "islandia", name: "Islandia", continent: "europa", src: [{ c: "Iceland", escala: 1.45 }, ...all("Faeroe Is.")] },
  { id: "islas-britanicas", name: "Islas Británicas", continent: "europa", src: [cut("United Kingdom", [-11, 49, 2, 61]), ...all("Ireland", "Isle of Man", "Guernsey", "Jersey")] },
  { id: "escandinavia", name: "Escandinavia", continent: "europa", src: [cut("Norway", [4, 57, 32, 72]), ...all("Sweden", "Finland", "Åland"), cut("Denmark", [7, 54, 16, 58])] },
  {
    id: "europa-occidental", name: "Europa Occidental", continent: "europa",
    src: [cut("France", [-5.5, 41, 10, 51.5]), cut("Spain", [-10, 35, 5, 44]), cut("Portugal", [-10, 36, -6, 42.5]), cut("Netherlands", [3, 50, 8, 54]), ...all("Belgium", "Luxembourg", "Monaco", "Andorra")],
  },
  { id: "europa-central", name: "Europa Central", continent: "europa", src: all("Germany", "Poland", "Czechia", "Austria", "Switzerland", "Liechtenstein", "Slovakia", "Hungary") },
  { id: "europa-sur", name: "Italia y Balcanes", continent: "europa", src: [...all("Italy", "San Marino", "Vatican", "Malta", "Slovenia", "Croatia", "Bosnia and Herz.", "Serbia", "Montenegro", "Kosovo", "Albania", "Macedonia", "Bulgaria", "Romania", "Moldova"), { c: "Greece", minusPoly: EGEO }, { c: "Ukraine", poly: BESARABIA }] },
  { id: "europa-oriental", name: "Europa Oriental", continent: "europa", src: [{ c: "Ukraine", minusPoly: BESARABIA }, ...all("Belarus", "Estonia", "Latvia", "Lithuania"), { c: "Russia", poly: entre(O19, URAL), minus: NUEVA_ZEMBLA }] },
  // África (7)
  { id: "magreb", name: "Magreb", continent: "africa", src: all("Morocco", "W. Sahara", "Algeria", "Tunisia") },
  { id: "egipto", name: "Egipto y Libia", continent: "africa", src: all("Egypt", "Libya") },
  { id: "africa-occidental", name: "África Occidental", continent: "africa", src: all("Mauritania", "Mali", "Niger", "Chad", "Senegal", "Gambia", "Guinea-Bissau", "Guinea", "Sierra Leone", "Liberia", "Côte d'Ivoire", "Burkina Faso", "Ghana", "Togo", "Benin", "Nigeria") },
  { id: "africa-central", name: "Cuenca del Congo", continent: "africa", src: all("Cameroon", "Central African Rep.", "Congo", "Dem. Rep. Congo", "Gabon", "Eq. Guinea", "São Tomé and Principe") },
  { id: "africa-oriental", name: "África Oriental", continent: "africa", src: all("Sudan", "S. Sudan", "Eritrea", "Djibouti", "Ethiopia", "Somalia", "Somaliland", "Kenya", "Uganda", "Rwanda", "Burundi", "Tanzania") },
  { id: "africa-austral", name: "África Austral", continent: "africa", src: all("Angola", "Zambia", "Malawi", "Mozambique", "Zimbabwe", "Botswana", "Namibia", "South Africa", "Lesotho", "eSwatini") },
  { id: "madagascar", name: "Madagascar", continent: "africa", src: [...all("Madagascar", "Comoros", "Mauritius"), cut("France", [44, -22, 56, -12])] },
  // Asia (11)
  { id: "medio-oriente", name: "Oriente Medio", continent: "asia", src: all("Turkey", "Syria", "Lebanon", "Israel", "Palestine", "Jordan", "Iraq", "Iran", "Saudi Arabia", "Yemen", "Oman", "United Arab Emirates", "Qatar", "Bahrain", "Kuwait", "Cyprus", "N. Cyprus", "Georgia", "Armenia", "Azerbaijan") },
  { id: "asia-central", name: "Asia Central", continent: "asia", src: all("Kazakhstan", "Uzbekistan", "Turkmenistan", "Kyrgyzstan", "Tajikistan", "Afghanistan") },
  { id: "urales", name: "Urales", continent: "asia", src: [{ c: "Russia", poly: entre(URAL, OB) }, cut("Russia", NUEVA_ZEMBLA)] },
  { id: "siberia", name: "Siberia", continent: "asia", src: [{ c: "Russia", poly: entre(OB, YENISEI), minusPoly: ALTAI }] },
  { id: "siberia-oriental", name: "Siberia Oriental", continent: "asia", src: [{ c: "Russia", poly: entre(YENISEI, OJOTSK) }] },
  { id: "lejano-oriente", name: "Lejano Oriente Ruso", continent: "asia", src: [{ c: "Russia", poly: entre(OJOTSK, E180) }] },
  { id: "mongolia", name: "Mongolia", continent: "asia", src: [...all("Mongolia"), { c: "Russia", poly: ALTAI }] },
  { id: "china", name: "China y Corea", continent: "asia", src: all("China", "Taiwan", "North Korea", "South Korea", "Hong Kong", "Macao") },
  { id: "japon", name: "Japón", continent: "asia", src: [cut("Japan", [128, 30, 146, 46])] },
  { id: "india", name: "Subcontinente Indio", continent: "asia", src: all("India", "Pakistan", "Bangladesh", "Sri Lanka", "Nepal", "Bhutan", "Siachen Glacier") },
  { id: "sudeste-asiatico", name: "Sudeste Asiático", continent: "asia", src: [...all("Myanmar", "Thailand", "Laos", "Cambodia", "Vietnam", "Singapore"), cut("Malaysia", [99, 0, 105, 7])] },
  // Oceanía (5)
  { id: "insulindia", name: "Insulindia", continent: "oceania", src: [{ c: "Indonesia", minusPoly: PAPUA }, ...all("Timor-Leste", "Brunei", "Philippines"), cut("Malaysia", [108, 0, 120, 8])] },
  { id: "nueva-guinea", name: "Nueva Guinea", continent: "oceania", src: [...all("Papua New Guinea", "Solomon Is."), { c: "Indonesia", poly: PAPUA }] },
  { id: "australia-occidental", name: "Australia Occidental", continent: "oceania", src: [cut("Australia", [112, -36, 129, -10])] },
  { id: "australia-oriental", name: "Australia Oriental", continent: "oceania", src: [cut("Australia", [129, -44, 154, -10])] },
  { id: "nueva-zelanda", name: "Nueva Zelanda", continent: "oceania", src: [cut("New Zealand", [165, -48, 179, -34])] },
];

// Conexiones. sea: anclas [lon, lat] de la línea punteada; wrap: cruza el borde del mapa.
export const links = [
  // América del Norte
  ["alaska", "artico"], ["alaska", "canada-oeste"],
  ["alaska", "lejano-oriente", { sea: [[-167, 65.5], [177, 65.5]], wrap: true }],
  ["artico", "canada-oeste"], ["artico", "ontario"], ["artico", "canada-este", { sea: [[-73, 62.1], [-72, 63.8]] }],
  ["artico", "groenlandia", { sea: [[-66, 69], [-53, 69]] }],
  ["groenlandia", "canada-este", { sea: [[-60, 57], [-45, 60.5]] }],
  ["groenlandia", "islandia", { sea: [[-31, 66.5], [-23, 66]] }],
  ["canada-oeste", "ontario"], ["canada-oeste", "eeuu-oeste"], ["canada-oeste", "eeuu-este"],
  ["ontario", "canada-este"], ["ontario", "eeuu-este"],
  ["canada-este", "eeuu-este"],
  ["eeuu-oeste", "eeuu-este"], ["eeuu-oeste", "mexico"], ["eeuu-este", "mexico"],
  ["mexico", "norte-andino"],
  // América del Sur
  ["norte-andino", "andes-centrales"], ["norte-andino", "brasil"],
  ["andes-centrales", "brasil"], ["andes-centrales", "cono-sur"],
  ["brasil", "cono-sur"],
  ["brasil", "africa-occidental", { sea: [[-35, -6], [-17.5, 14.5]] }],
  ["cono-sur", "nueva-zelanda", { sea: [[-74.5, -45], [173, -41.5]], wrap: true }],
  // Europa
  ["islandia", "islas-britanicas", { sea: [[-15, 64], [-6, 58]] }],
  ["islandia", "escandinavia", { sea: [[-13.5, 65.5], [5, 62]] }],
  ["islas-britanicas", "escandinavia", { sea: [[-1.7, 57.5], [5.5, 58.8]] }],
  ["islas-britanicas", "europa-occidental", { sea: [[1.3, 51.1], [2.2, 50.3]] }],
  ["escandinavia", "europa-central"], ["escandinavia", "europa-oriental"],
  ["europa-occidental", "europa-central"], ["europa-occidental", "europa-sur"],
  ["europa-occidental", "magreb", { sea: [[-5.6, 36.1], [-5.6, 35.5]] }],
  ["europa-central", "europa-sur"], ["europa-central", "europa-oriental"],
  ["europa-sur", "europa-oriental"], ["europa-sur", "medio-oriente"],
  ["europa-sur", "magreb", { sea: [[12.4, 37.8], [10.6, 36.9]] }],
  ["europa-oriental", "urales"], ["europa-oriental", "asia-central"], ["europa-oriental", "medio-oriente"],
  // África
  ["magreb", "africa-occidental"], ["magreb", "egipto"],
  ["egipto", "africa-occidental"], ["egipto", "africa-oriental"], ["egipto", "medio-oriente"],
  ["africa-occidental", "africa-central"], ["africa-occidental", "africa-oriental"],
  ["africa-central", "africa-oriental"], ["africa-central", "africa-austral"],
  ["africa-oriental", "africa-austral"],
  ["africa-oriental", "madagascar", { sea: [[40.5, -10.5], [47.5, -14]] }],
  ["africa-oriental", "medio-oriente", { sea: [[48, 11.3], [48, 14.2]] }],
  ["africa-austral", "madagascar", { sea: [[35.5, -22], [43.5, -22]] }],
  // Asia
  ["medio-oriente", "asia-central"], ["medio-oriente", "india"],
  ["asia-central", "urales"], ["asia-central", "siberia"], ["asia-central", "mongolia"], ["asia-central", "china"], ["asia-central", "india"],
  ["urales", "siberia"],
  ["siberia", "mongolia"], ["siberia", "siberia-oriental"],
  ["siberia-oriental", "lejano-oriente"], ["siberia-oriental", "mongolia"], ["siberia-oriental", "china"],
  ["lejano-oriente", "japon", { sea: [[141.5, 47.5], [142.2, 45.3]] }],
  ["mongolia", "china"],
  ["china", "japon", { sea: [[129.2, 35.2], [130.8, 33.9]] }],
  ["china", "india"], ["china", "sudeste-asiatico"],
  ["china", "insulindia", { sea: [[120.9, 22.2], [121.5, 18.6]] }],
  ["india", "sudeste-asiatico"],
  ["sudeste-asiatico", "insulindia", { sea: [[104.2, 1.4], [109.3, 1.6]] }],
  // Oceanía
  ["insulindia", "nueva-guinea", { sea: [[128.5, -3.0], [131.5, -1.5]] }],
  ["insulindia", "australia-occidental", { sea: [[124.5, -10.3], [127, -14.2]] }],
  ["nueva-guinea", "australia-oriental", { sea: [[142.8, -9.3], [142.5, -11]] }],
  ["australia-occidental", "australia-oriental"],
  ["australia-oriental", "nueva-zelanda", { sea: [[151.5, -33.5], [172.5, -40.8]] }],
];

export const labelOverrides = {
  artico: [-105, 66],
  "canada-este": [-70, 52],
  "canada-oeste": [-115, 55],
  ontario: [-86, 51],
  mexico: [-102, 23],
  escandinavia: [16, 64],
  "islas-britanicas": [-2.5, 53.5],
  "europa-occidental": [1, 45],
  "europa-oriental": [36, 55],
  urales: [67, 61],
  siberia: [88, 62],
  "siberia-oriental": [118, 63],
  "lejano-oriente": [158, 64],
  insulindia: [114, 0],
  japon: [138.5, 36.5],
  "europa-sur": [19, 43.5],
  "medio-oriente": [45, 29],
  "norte-andino": [-68, 5],
  alaska: [-152, 64],
  groenlandia: [-41, 73],
  "nueva-zelanda": [172, -42],
  china: [104, 33],
  "australia-occidental": [121, -25],
  "australia-oriental": [140, -25],
};

export const bonusBadges = {
  "america-norte": [-143, 46],
  sudamerica: [-92, -20],
  europa: [-20, 52],
  africa: [-8, 2],
  asia: [160, 50],
  oceania: [100, -28],
};

export const oceans = [
  { name: "Océano Pacífico", at: [-135, 10] },
  { name: "Océano Pacífico", at: [160, 10] },
  { name: "Océano Atlántico", at: [-38, 28] },
  { name: "Océano Atlántico", at: [-18, -25] },
  { name: "Océano Índico", at: [80, -18] },
  { name: "Océano Ártico", at: [10, 79] },
  { name: "Océano Austral", at: [40, -50] },
];

