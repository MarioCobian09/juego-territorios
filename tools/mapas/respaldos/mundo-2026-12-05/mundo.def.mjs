// Definición del mapa `mundo` (SPEC-MAP-003).
// Cada territorio se arma con países de Natural Earth (nombre en world-atlas), completos
// o recortados con una caja [lonMin, latMin, lonMax, latMax]. Lo que queda fuera de todas
// las cajas (Hawái, islas remotas del Pacífico, la Antártida, …) no se dibuja.

export const meta = { id: "mundo", name: "El Mundo", version: 1 };

export const continents = [
  { id: "america-norte", name: "América del Norte", bonus: 5, color: "#d8b545" },
  { id: "mesoamerica", name: "Mesoamérica y Caribe", bonus: 2, color: "#4aa39c" },
  { id: "sudamerica", name: "América del Sur", bonus: 3, color: "#e08a3c" },
  { id: "europa", name: "Europa", bonus: 5, color: "#6b8cc7" },
  { id: "africa", name: "África", bonus: 4, color: "#cf5f55" },
  { id: "asia", name: "Asia", bonus: 7, color: "#78a557" },
  { id: "oceania", name: "Oceanía", bonus: 2, color: "#9a7bbf" },
];

const all = (...names) => names.map((c) => ({ c }));
const cut = (c, box) => ({ c, box });

export const territories = [
  // América del Norte
  { id: "alaska", name: "Alaska", continent: "america-norte", src: [cut("United States of America", [-180, 50, -141, 72])] },
  { id: "artico", name: "Ártico Canadiense", continent: "america-norte", src: [cut("Canada", [-141.1, 60, -55, 84])] },
  { id: "groenlandia", name: "Groenlandia", continent: "america-norte", src: all("Greenland") },
  { id: "canada-oeste", name: "Canadá Occidental", continent: "america-norte", src: [cut("Canada", [-141.1, 41, -97, 60]), cut("United States of America", [-141, 50, -129, 60.5])] },
  { id: "canada-este", name: "Canadá Oriental", continent: "america-norte", src: [cut("Canada", [-97, 41, -52, 60]), ...all("St. Pierre and Miquelon")] },
  { id: "eeuu-oeste", name: "EE. UU. Occidental", continent: "america-norte", src: [cut("United States of America", [-125, 24, -104, 50])] },
  { id: "eeuu-centro", name: "EE. UU. Central", continent: "america-norte", src: [cut("United States of America", [-104, 24, -90, 50])] },
  { id: "eeuu-este", name: "EE. UU. Oriental", continent: "america-norte", src: [cut("United States of America", [-90, 24, -66, 50])] },
  // Mesoamérica y Caribe
  { id: "mexico-norte", name: "Norte de México", continent: "mesoamerica", src: [cut("Mexico", [-118, 22.5, -96, 33])] },
  { id: "mexico-sur", name: "Sur de México", continent: "mesoamerica", src: [cut("Mexico", [-118, 14, -86, 22.5])] },
  { id: "centroamerica", name: "Centroamérica", continent: "mesoamerica", src: all("Guatemala", "Belize", "El Salvador", "Honduras", "Nicaragua", "Costa Rica", "Panama") },
  {
    id: "caribe", name: "Caribe", continent: "mesoamerica",
    src: [...all("Cuba", "Jamaica", "Haiti", "Dominican Rep.", "Puerto Rico", "Bahamas", "Turks and Caicos Is.", "Cayman Is.", "Trinidad and Tobago", "Barbados", "Grenada", "St. Vin. and Gren.", "Saint Lucia", "Dominica", "Antigua and Barb.", "St. Kitts and Nevis", "Montserrat", "Anguilla", "British Virgin Is.", "U.S. Virgin Is.", "Aruba", "Curaçao", "Sint Maarten", "St-Martin", "St-Barthélemy"), cut("France", [-62, 14, -60, 17]), cut("Netherlands", [-70, 11, -62, 19])],
  },
  // América del Sur
  { id: "norte-andino", name: "Norte Andino", continent: "sudamerica", src: [...all("Colombia", "Venezuela"), cut("Ecuador", [-82, -6, -75, 2])] },
  { id: "amazonia", name: "Amazonía", continent: "sudamerica", src: [...all("Guyana", "Suriname"), cut("France", [-55, 1, -51, 6.5]), cut("Brazil", [-75, -10, -48, 6])] },
  { id: "andes-centrales", name: "Andes Centrales", continent: "sudamerica", src: all("Peru", "Bolivia") },
  { id: "brasil", name: "Brasil Atlántico", continent: "sudamerica", src: [{ c: "Brazil", minus: [-75, -10, -48, 6] }] },
  { id: "cono-sur", name: "Cono Sur", continent: "sudamerica", src: [...all("Argentina", "Uruguay", "Paraguay", "Falkland Is."), cut("Chile", [-80, -56, -66, -17])] },
  // Europa
  { id: "islandia", name: "Islandia", continent: "europa", src: all("Iceland", "Faeroe Is.") },
  { id: "islas-britanicas", name: "Islas Británicas", continent: "europa", src: [cut("United Kingdom", [-11, 49, 2, 61]), ...all("Ireland", "Isle of Man", "Guernsey", "Jersey")] },
  { id: "escandinavia", name: "Escandinavia", continent: "europa", src: [cut("Norway", [4, 57, 32, 72]), ...all("Sweden", "Finland", "Åland"), cut("Denmark", [7, 54, 16, 58])] },
  { id: "iberia", name: "Península Ibérica", continent: "europa", src: [cut("Spain", [-10, 35, 5, 44]), cut("Portugal", [-10, 36, -6, 42.5]), ...all("Andorra")] },
  { id: "europa-occidental", name: "Europa Occidental", continent: "europa", src: [cut("France", [-5.5, 41, 10, 51.5]), cut("Netherlands", [3, 50, 8, 54]), ...all("Belgium", "Luxembourg", "Monaco")] },
  { id: "europa-central", name: "Europa Central", continent: "europa", src: all("Germany", "Poland", "Czechia", "Austria", "Switzerland", "Liechtenstein", "Slovakia", "Hungary") },
  { id: "europa-sur", name: "Italia y Balcanes", continent: "europa", src: all("Italy", "San Marino", "Vatican", "Malta", "Slovenia", "Croatia", "Bosnia and Herz.", "Serbia", "Montenegro", "Kosovo", "Albania", "Macedonia", "Greece", "Bulgaria", "Romania") },
  { id: "europa-oriental", name: "Europa Oriental", continent: "europa", src: [...all("Ukraine", "Belarus", "Estonia", "Latvia", "Lithuania", "Moldova"), cut("Russia", [19, 41, 60, 82])] },
  // África
  { id: "magreb", name: "Magreb", continent: "africa", src: all("Morocco", "W. Sahara", "Algeria", "Tunisia") },
  { id: "egipto", name: "Egipto y Libia", continent: "africa", src: all("Egypt", "Libya") },
  { id: "sahel", name: "Sahel y África Occ.", continent: "africa", src: all("Mauritania", "Mali", "Niger", "Chad", "Senegal", "Gambia", "Guinea-Bissau", "Guinea", "Sierra Leone", "Liberia", "Côte d'Ivoire", "Burkina Faso", "Ghana", "Togo", "Benin", "Nigeria") },
  { id: "africa-central", name: "Cuenca del Congo", continent: "africa", src: all("Cameroon", "Central African Rep.", "Congo", "Dem. Rep. Congo", "Gabon", "Eq. Guinea", "São Tomé and Principe") },
  { id: "africa-oriental", name: "Cuerno y Grandes Lagos", continent: "africa", src: all("Sudan", "S. Sudan", "Eritrea", "Djibouti", "Ethiopia", "Somalia", "Somaliland", "Kenya", "Uganda", "Rwanda", "Burundi", "Tanzania") },
  { id: "africa-austral", name: "África Austral", continent: "africa", src: all("Angola", "Zambia", "Malawi", "Mozambique", "Zimbabwe", "Botswana", "Namibia", "South Africa", "Lesotho", "eSwatini") },
  { id: "madagascar", name: "Madagascar", continent: "africa", src: [...all("Madagascar", "Comoros", "Mauritius"), cut("France", [44, -22, 56, -12])] },
  // Asia
  { id: "medio-oriente", name: "Oriente Medio", continent: "asia", src: all("Turkey", "Syria", "Lebanon", "Israel", "Palestine", "Jordan", "Iraq", "Iran", "Saudi Arabia", "Yemen", "Oman", "United Arab Emirates", "Qatar", "Bahrain", "Kuwait", "Cyprus", "N. Cyprus", "Georgia", "Armenia", "Azerbaijan") },
  { id: "asia-central", name: "Asia Central", continent: "asia", src: all("Kazakhstan", "Uzbekistan", "Turkmenistan", "Kyrgyzstan", "Tajikistan", "Afghanistan") },
  { id: "siberia-occidental", name: "Siberia Occidental", continent: "asia", src: [cut("Russia", [60, 45, 84, 82]), cut("Russia", [84, 51.5, 100, 82]), cut("Russia", [92, 45, 100, 51.5])] },
  { id: "siberia-oriental", name: "Siberia Oriental", continent: "asia", src: [cut("Russia", [100, 40, 180, 82])] },
  { id: "mongolia", name: "Mongolia", continent: "asia", src: [...all("Mongolia"), cut("Russia", [84, 45, 92, 51.5])] },
  { id: "china", name: "China y Corea", continent: "asia", src: all("China", "Taiwan", "North Korea", "South Korea", "Hong Kong", "Macao") },
  { id: "japon", name: "Japón", continent: "asia", src: [cut("Japan", [128, 30, 146, 46])] },
  { id: "india", name: "Subcontinente Indio", continent: "asia", src: all("India", "Pakistan", "Bangladesh", "Sri Lanka", "Nepal", "Bhutan", "Siachen Glacier") },
  { id: "sudeste-asiatico", name: "Sudeste Asiático", continent: "asia", src: [...all("Myanmar", "Thailand", "Laos", "Cambodia", "Vietnam", "Singapore"), cut("Malaysia", [99, 0, 105, 7])] },
  // Oceanía
  { id: "insulindia", name: "Insulindia", continent: "oceania", src: [...all("Indonesia", "Philippines", "Timor-Leste", "Papua New Guinea", "Brunei", "Solomon Is."), cut("Malaysia", [108, 0, 120, 8])] },
  { id: "australia-occidental", name: "Australia Occidental", continent: "oceania", src: [cut("Australia", [112, -39, 141, -10])] },
  { id: "australia-oriental", name: "Australia Oriental", continent: "oceania", src: [cut("Australia", [141, -44, 154, -10])] },
  { id: "nueva-zelanda", name: "Nueva Zelanda", continent: "oceania", src: [cut("New Zealand", [165, -48, 179, -34])] },
];

// Conexiones (SPEC-MAP-003 §3). sea: anclas [lon, lat] para dibujar la línea punteada.
// wrap: la ruta cruza el borde del mapa (sale por un lado y entra por el otro).
export const links = [
  ["alaska", "artico"], ["alaska", "canada-oeste"],
  ["alaska", "siberia-oriental", { sea: [[-167, 65.5], [177, 65.5]], wrap: true }],
  ["artico", "canada-oeste"], ["artico", "canada-este"],
  ["artico", "groenlandia", { sea: [[-66, 69], [-53, 69]] }],
  ["groenlandia", "canada-este", { sea: [[-60, 57], [-45, 60.5]] }],
  ["groenlandia", "islandia", { sea: [[-31, 66.5], [-23, 66]] }],
  ["canada-oeste", "canada-este"], ["canada-oeste", "eeuu-oeste"], ["canada-oeste", "eeuu-centro"],
  ["canada-este", "eeuu-centro"], ["canada-este", "eeuu-este"],
  ["eeuu-oeste", "eeuu-centro"], ["eeuu-oeste", "mexico-norte"],
  ["eeuu-centro", "eeuu-este"], ["eeuu-centro", "mexico-norte"],
  ["eeuu-este", "caribe", { sea: [[-80.3, 26], [-79.5, 23]] }],
  ["mexico-norte", "mexico-sur"],
  ["mexico-sur", "centroamerica"],
  ["mexico-sur", "caribe", { sea: [[-86.8, 21.4], [-84.6, 22.1]] }],
  ["centroamerica", "caribe", { sea: [[-83.5, 15.3], [-78, 17.8]] }],
  ["centroamerica", "norte-andino"],
  ["caribe", "norte-andino", { sea: [[-70.5, 18], [-71.5, 12.2]] }],
  ["norte-andino", "amazonia"], ["norte-andino", "andes-centrales"],
  ["amazonia", "andes-centrales"], ["amazonia", "brasil"],
  ["andes-centrales", "brasil"], ["andes-centrales", "cono-sur"],
  ["brasil", "cono-sur"],
  ["brasil", "sahel", { sea: [[-35, -6], [-17.5, 14.5]] }],
  ["cono-sur", "nueva-zelanda", { sea: [[-74.5, -45], [173, -41.5]], wrap: true }],
  ["islandia", "islas-britanicas", { sea: [[-15, 64], [-6, 58]] }],
  ["islandia", "escandinavia", { sea: [[-13.5, 65.5], [5, 62]] }],
  ["islas-britanicas", "escandinavia", { sea: [[-1.7, 57.5], [5.5, 58.8]] }],
  ["islas-britanicas", "europa-occidental", { sea: [[1.3, 51.1], [2.2, 50.3]] }],
  ["escandinavia", "europa-central"], ["escandinavia", "europa-oriental"],
  ["europa-occidental", "iberia"], ["europa-occidental", "europa-central"], ["europa-occidental", "europa-sur"],
  ["iberia", "magreb", { sea: [[-5.6, 36.1], [-5.6, 35.5]] }],
  ["europa-central", "europa-sur"], ["europa-central", "europa-oriental"],
  ["europa-sur", "europa-oriental"], ["europa-sur", "medio-oriente"],
  ["europa-sur", "magreb", { sea: [[12.4, 37.8], [10.6, 36.9]] }],
  ["europa-oriental", "siberia-occidental"], ["europa-oriental", "asia-central"], ["europa-oriental", "medio-oriente"],
  ["magreb", "sahel"], ["magreb", "egipto"],
  ["egipto", "sahel"], ["egipto", "africa-oriental"], ["egipto", "medio-oriente"],
  ["sahel", "africa-central"], ["sahel", "africa-oriental"],
  ["africa-central", "africa-oriental"], ["africa-central", "africa-austral"],
  ["africa-oriental", "africa-austral"],
  ["africa-oriental", "madagascar", { sea: [[40.5, -10.5], [47.5, -14]] }],
  ["africa-oriental", "medio-oriente", { sea: [[48, 11.3], [48, 14.2]] }],
  ["africa-austral", "madagascar", { sea: [[35.5, -22], [43.5, -22]] }],
  ["medio-oriente", "asia-central"], ["medio-oriente", "india"],
  ["asia-central", "siberia-occidental"], ["asia-central", "mongolia"], ["asia-central", "china"], ["asia-central", "india"],
  ["siberia-occidental", "mongolia"], ["siberia-occidental", "siberia-oriental"],
  ["siberia-oriental", "mongolia"], ["siberia-oriental", "china"],
  ["siberia-oriental", "japon", { sea: [[141.5, 47.5], [142.2, 45.3]] }],
  ["mongolia", "china"],
  ["china", "japon", { sea: [[129.2, 35.2], [130.8, 33.9]] }],
  ["china", "india"], ["china", "sudeste-asiatico"],
  ["india", "sudeste-asiatico"],
  ["sudeste-asiatico", "insulindia", { sea: [[104.2, 1.4], [109.3, 1.6]] }],
  ["insulindia", "australia-occidental", { sea: [[124.5, -10.3], [127, -14.2]] }],
  ["insulindia", "australia-oriental", { sea: [[142.8, -9.3], [142.5, -11]] }],
  ["australia-occidental", "australia-oriental"],
  ["australia-oriental", "nueva-zelanda", { sea: [[151.5, -33.5], [172.5, -40.8]] }],
];

// Ajustes manuales de la posición de la etiqueta [lon, lat] cuando el centroide queda mal.
export const labelOverrides = {
  artico: [-105, 66],
  "canada-este": [-77, 51],
  "canada-oeste": [-113, 55],
  caribe: [-76, 20.5],
  escandinavia: [16, 64],
  "islas-britanicas": [-2.5, 53.5],
  "europa-oriental": [36, 55],
  "siberia-occidental": [82, 63],
  "siberia-oriental": [130, 63],
  insulindia: [114, 0],
  japon: [138.5, 36.5],
  "europa-sur": [19, 43.5],
  "medio-oriente": [45, 29],
  "norte-andino": [-70, 5],
  alaska: [-152, 64],
  groenlandia: [-41, 73],
  "nueva-zelanda": [172, -42],
  china: [104, 33],
};

// Insignias de bono de cada continente [lon, lat], en el océano.
export const bonusBadges = {
  "america-norte": [-143, 46],
  mesoamerica: [-112, 12],
  sudamerica: [-92, -20],
  europa: [-20, 52],
  africa: [-8, 2],
  asia: [160, 50],
  oceania: [118, -30],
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

// Montañas decorativas [lon, lat] a lo largo de cordilleras reales (simples, sin detalle).
// El generador exige que cada una caiga dentro de algún territorio.
export const montanas = [
  // Rocosas
  [-116, 58], [-114, 52], [-112, 47], [-110, 43],
  // Sierra Madre
  [-106, 28], [-103, 23],
  // Andes
  [-74.75, 5.5], [-77.75, -1.5], [-73, -12], [-68.5, -16.5], [-68.25, -27.5], [-69.25, -34.5], [-69.75, -42.75],
  // Alpes y Pirineos
  [8, 46.5], [11, 46.8], [0.25, 43.7], [-3, 41.9],
  // Alpes Escandinavos
  [8.5, 61.25], [14.75, 65],
  // Urales
  [59, 60], [60, 54],
  // Cáucaso
  [44.5, 42.45],
  // Atlas
  [-5, 32], [3, 34],
  // Macizo etíope
  [39, 9],
  // Drakensberg
  [28.5, -28.5],
  // Zagros
  [49, 33], [53.5, 30.5],
  // Himalaya
  [78, 32], [85, 28], [92, 28],
  // Tian Shan y Altái
  [78, 42], [87.75, 47.5],
  // Gran Cordillera Divisoria
  [148, -33], [147, -26],
];
