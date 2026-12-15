// Definición del mapa `mexico` (SPEC-MAP-005): los 32 estados de México en seis regiones con bono.
// Mismo formato que clasico.def.mjs, pero las fronteras interiores no salen de un mapa de datos: son
// rectas dibujadas a mano entre vértices compartidos (`N`). Cada estado es un anillo de vértices que se recorta
// con el contorno real de México (Natural Earth), así la costa es la verdadera y las fronteras son líneas
// rectas y limpias (estilo minimalista, ADR-0032). Los tramos que salen al mar o a otro país se alargan de
// más: el recorte los quita.
export const meta = { id: "mexico", name: "México", version: 1 };

export const estilo = {
  // Sin redondear las fronteras ni la costa: líneas rectas.
  chaikin: false,
  suavidad: 0,
  // Costa más simple que la del mundo (px² mínimos de cada vértice al simplificar).
  pesoMinimo: 45,
  // Fronteras interiores: tolerancia del Douglas-Peucker (px) para dejarlas en pocos tramos rectos.
  tolFrontera: 6,
  // Largo máximo (px) de un segmento que no comparten dos territorios (frontera con EE. UU., costa recta).
  segmentoMaximo: 320,
};

export const continents = [
  { id: "noroeste", name: "Noroeste", bonus: 5, color: "#d8a63a" },
  { id: "noreste", name: "Noreste", bonus: 3, color: "#c9674b" },
  { id: "occidente", name: "Occidente", bonus: 4, color: "#4f9a63" },
  { id: "centro", name: "Centro", bonus: 6, color: "#5b84c4" },
  { id: "sur", name: "Sur", bonus: 3, color: "#a06ab4" },
  { id: "peninsula", name: "Península", bonus: 2, color: "#3fa7a3" },
];

// Vértices [lon, lat]. Los de mar o de otro país (lat 34, lon extremos…) solo sirven para cerrar los anillos.
const N = {
  // Noroeste
  a0: [-119.5, 34], a1: [-114.77, 34], a2: [-114.77, 31.7], a3: [-113.0, 29.0], a4: [-112.8, 28.0], a5: [-119.5, 28.0],
  b1: [-111.4, 27.0], gs: [-110.28, 25.4], b2: [-109.3, 24.0], b3: [-109.0, 21.0], b4: [-119.5, 21.0],
  s1: [-109.05, 34], s2: [-109.05, 31.33], s3: [-108.6, 28.5], t1: [-108.55, 26.7], s4: [-109.1, 26.2],
  c1: [-107.6, 26.3], td: [-106.5, 25.95],
  C1: [-103.15, 34], C2: [-103.15, 29.0], C3: [-103.35, 27.8], tCD: [-103.3, 26.8],
  d2: [-105.6, 26.1], d3: [-104.5, 26.4], dc1: [-103.46, 25.58], tDCZ: [-102.7, 25.1],
  dz1: [-103.45, 24.1], tDZN: [-104.3, 22.5], n2: [-104.7, 22.7], tSDN: [-105.3, 23.2],
  sd1: [-106.2, 24.8], sd2: [-105.5, 23.8],
  // Sinaloa / Nayarit
  coastSN: [-105.65, 22.5], e1: [-107.4, 22.0], n1: [-105.3, 22.8],
  tZJN: [-104.2, 21.85], nj1: [-104.7, 21.2], nj2: [-105.2, 20.85], JN: [-105.4, 20.6], jn_s: [-107.0, 20.6],
  // Noreste
  CN0: [-100.3, 34], CN1: [-100.3, 28.3], CN2: [-100.7, 26.4], CNZ: [-100.95, 24.85],
  NT0: [-99.5, 34], NT1: [-99.5, 27.5], NT2: [-99.55, 26.2], tNTS: [-99.7, 23.7], tNZS: [-100.2, 24.0],
  tm1: [-96.0, 34], tm2: [-96.0, 22.25], tv0: [-97.85, 22.25], tSTV: [-98.4, 22.25], ts1: [-99.1, 23.1],
  // Zacatecas, Aguascalientes, SLP, Guanajuato, Querétaro
  zs1: [-101.1, 23.1], tSZG: [-101.4, 22.1], tZGJ: [-101.85, 21.8],
  AgNE: [-101.9, 22.55], AgNW: [-103.0, 22.75], AgSW: [-102.9, 21.65], zj1: [-103.6, 21.4],
  sg1: [-101.05, 21.75], sg2: [-100.75, 21.45], tSQG: [-100.4, 21.25], sq1: [-100.0, 21.3], tSHQ: [-99.15, 21.25],
  sv1: [-98.5, 21.8], tSHV: [-98.6, 21.3],
  gj1: [-101.95, 20.95], tGJM: [-101.85, 20.2], gm1: [-101.0, 20.05], tGMQ: [-100.2, 20.1], gq1: [-100.35, 20.7],
  // Occidente
  jm1: [-102.55, 20.1], tJMC: [-103.45, 19.5], cj1: [-104.2, 19.65], JC: [-104.85, 19.2], jc_s: [-105.4, 18.2],
  cm_s: [-104.2, 17.8], CM0: [-103.6, 18.75], cm1: [-103.4, 19.0],
  // Michoacán, Guerrero, México, Morelos, CDMX
  tMQX: [-100.05, 19.85], mx1: [-100.15, 19.2], tMXG: [-100.3, 18.35], mg1: [-101.2, 18.4], MG: [-102.17, 17.93], mg_s: [-102.6, 16.8],
  gx1: [-99.9, 18.4], tXMG: [-99.5, 18.55], tGMP: [-98.85, 18.3], tGPO: [-98.55, 18.05], go1: [-98.45, 17.2],
  GO: [-98.3, 16.35], go_s: [-98.2, 15.0],
  tQXH: [-99.45, 20.1], xh1: [-99.0, 20.1], tXHT: [-98.5, 19.85], tXTP: [-98.45, 18.95], tXPM: [-98.7, 18.85],
  cd_nw: [-99.5, 19.75], cd_ne: [-98.9, 19.75], cd_se: [-98.85, 19.0], cd_sw: [-99.45, 19.0], mm1: [-99.55, 18.9],
  q_h1: [-99.3, 20.7],
  // Hidalgo, Tlaxcala, Puebla, Veracruz, Oaxaca
  hv1: [-98.2, 20.6], tHVP: [-98.15, 20.2], hp1: [-98.1, 20.1], tHTP: [-98.0, 19.95],
  tl1: [-97.45, 19.6], tl2: [-97.7, 18.95],
  pv1: [-97.35, 19.9], pv2: [-97.2, 19.2], tPVO: [-96.8, 18.3], po1: [-97.7, 17.95],
  vo1: [-96.0, 17.7], vo2: [-95.0, 17.3], tVCO: [-94.15, 17.1], tVTC: [-94.0, 17.5], TV: [-94.1, 18.2], vt_s: [-94.1, 20.0],
  oc1: [-94.0, 16.6], OC: [-94.1, 16.1], oc_s: [-94.0, 14.8],
  // Chiapas, Tabasco, península
  ct1: [-93.1, 17.35], ct2: [-92.45, 17.5], tTCg: [-91.4, 17.3], cg1: [-90.0, 17.6], cg2: [-90.0, 13.5], cg3: [-94.0, 13.5],
  tTCG: [-90.98, 17.82], tc1: [-91.45, 18.2], TC: [-91.95, 18.6], tc_s: [-91.95, 20.2],
  tCQB: [-89.15, 17.9], tCYQ: [-89.15, 19.55], cy1: [-89.85, 20.25], CY: [-90.45, 20.8], cy_s: [-90.45, 22.8],
  yq1: [-88.4, 20.2], QY: [-87.55, 21.6], yq_s: [-87.55, 22.8], q1: [-85.5, 22.8], q2: [-85.5, 17.4], cb: [-89.15, 17.4],
};

// Anillos de cada estado: nombres de vértices en orden.
const R = {
  "baja-california": ["a0", "a1", "a2", "a3", "a4", "a5"],
  "baja-california-sur": ["a5", "a4", "b1", "gs", "b2", "b3", "b4"],
  sonora: ["a1", "s1", "s2", "s3", "t1", "s4", "gs", "b1", "a4", "a3", "a2"],
  chihuahua: ["s1", "C1", "C2", "C3", "tCD", "d3", "d2", "td", "c1", "t1", "s3", "s2"],
  sinaloa: ["t1", "s4", "gs", "b2", "e1", "coastSN", "n1", "tSDN", "sd2", "sd1", "td", "c1"],
  durango: ["td", "d2", "d3", "tCD", "dc1", "tDCZ", "dz1", "tDZN", "n2", "tSDN", "sd2", "sd1"],
  coahuila: ["C1", "CN0", "CN1", "CN2", "CNZ", "tDCZ", "dc1", "tCD", "C3", "C2"],
  "nuevo-leon": ["CN0", "NT0", "NT1", "NT2", "tNTS", "tNZS", "CNZ", "CN2", "CN1"],
  tamaulipas: ["NT0", "tm1", "tm2", "tv0", "tSTV", "ts1", "tNTS", "NT2", "NT1"],
  nayarit: ["coastSN", "n1", "tSDN", "n2", "tDZN", "tZJN", "nj1", "nj2", "JN", "jn_s", "e1"],
  zacatecas: ["tDCZ", "CNZ", "tNZS", "zs1", "tSZG", "tZGJ", "AgNE", "AgNW", "AgSW", "zj1", "tZJN", "tDZN", "dz1"],
  aguascalientes: ["AgNW", "AgNE", "tZGJ", "AgSW"],
  jalisco: ["JN", "nj2", "nj1", "tZJN", "zj1", "AgSW", "tZGJ", "gj1", "tGJM", "jm1", "tJMC", "cj1", "JC", "jc_s", "jn_s"],
  colima: ["tJMC", "cj1", "JC", "jc_s", "cm_s", "CM0", "cm1"],
  michoacan: ["tJMC", "jm1", "tGJM", "gm1", "tGMQ", "tMQX", "mx1", "tMXG", "mg1", "MG", "mg_s", "cm_s", "CM0", "cm1"],
  guanajuato: ["tSZG", "tZGJ", "gj1", "tGJM", "gm1", "tGMQ", "gq1", "tSQG", "sg2", "sg1"],
  "san-luis-potosi": ["tNTS", "tNZS", "zs1", "tSZG", "sg1", "sg2", "tSQG", "sq1", "tSHQ", "tSHV", "sv1", "tSTV", "ts1"],
  queretaro: ["tSQG", "sq1", "tSHQ", "q_h1", "tQXH", "tMQX", "tGMQ", "gq1"],
  hidalgo: ["tSHQ", "tSHV", "hv1", "tHVP", "hp1", "tHTP", "tXHT", "xh1", "tQXH", "q_h1"],
  mexico: ["tMQX", "tQXH", "xh1", "tXHT", "tXTP", "tXPM", "cd_se", "cd_ne", "cd_nw", "cd_sw", "mm1", "tXMG", "gx1", "tMXG", "mx1"],
  cdmx: ["cd_sw", "cd_nw", "cd_ne", "cd_se"],
  morelos: ["tXMG", "mm1", "cd_sw", "cd_se", "tXPM", "tGMP"],
  tlaxcala: ["tHTP", "tXHT", "tXTP", "tl2", "tl1"],
  puebla: ["tHVP", "pv1", "pv2", "tPVO", "po1", "tGPO", "tGMP", "tXPM", "tXTP", "tl2", "tl1", "tHTP", "hp1"],
  guerrero: ["MG", "mg1", "tMXG", "gx1", "tXMG", "tGMP", "tGPO", "go1", "GO", "go_s", "mg_s"],
  oaxaca: ["tGPO", "po1", "tPVO", "vo1", "vo2", "tVCO", "oc1", "OC", "oc_s", "go_s", "GO", "go1"],
  veracruz: ["tm2", "tv0", "tSTV", "sv1", "tSHV", "hv1", "tHVP", "pv1", "pv2", "tPVO", "vo1", "vo2", "tVCO", "tVTC", "TV", "vt_s"],
  chiapas: ["tVCO", "tVTC", "ct1", "ct2", "tTCg", "cg1", "cg2", "cg3", "oc_s", "OC", "oc1"],
  tabasco: ["TV", "tVTC", "ct1", "ct2", "tTCg", "tTCG", "tc1", "TC", "tc_s", "vt_s"],
  campeche: ["TC", "tc1", "tTCG", "tCQB", "tCYQ", "cy1", "CY", "cy_s", "tc_s"],
  yucatan: ["CY", "cy1", "tCYQ", "yq1", "QY", "yq_s", "cy_s"],
  "quintana-roo": ["tCQB", "cb", "q2", "q1", "yq_s", "QY", "yq1", "tCYQ"],
};

const anillo = (id) => R[id].map((k) => {
  if (!N[k]) throw new Error(`Vértice desconocido "${k}" en ${id}`);
  return N[k];
});

// El estado es el trozo de México que cae dentro de su anillo.
const estado = (id, name, continent) => ({ id, name, continent, src: [{ c: "Mexico", poly: anillo(id) }] });

export const territories = [
  // Noroeste (6)
  estado("baja-california", "Baja California", "noroeste"),
  estado("baja-california-sur", "Baja California Sur", "noroeste"),
  estado("sonora", "Sonora", "noroeste"),
  estado("chihuahua", "Chihuahua", "noroeste"),
  estado("sinaloa", "Sinaloa", "noroeste"),
  estado("durango", "Durango", "noroeste"),
  // Noreste (4)
  estado("coahuila", "Coahuila", "noreste"),
  estado("nuevo-leon", "Nuevo León", "noreste"),
  estado("tamaulipas", "Tamaulipas", "noreste"),
  estado("san-luis-potosi", "San Luis Potosí", "noreste"),
  // Occidente (6)
  estado("nayarit", "Nayarit", "occidente"),
  estado("zacatecas", "Zacatecas", "occidente"),
  estado("aguascalientes", "Aguascalientes", "occidente"),
  estado("jalisco", "Jalisco", "occidente"),
  estado("colima", "Colima", "occidente"),
  estado("michoacan", "Michoacán", "occidente"),
  // Centro (8)
  estado("guanajuato", "Guanajuato", "centro"),
  estado("queretaro", "Querétaro", "centro"),
  estado("hidalgo", "Hidalgo", "centro"),
  estado("mexico", "Estado de México", "centro"),
  estado("cdmx", "CDMX", "centro"),
  estado("morelos", "Morelos", "centro"),
  estado("puebla", "Puebla", "centro"),
  estado("tlaxcala", "Tlaxcala", "centro"),
  // Sur (4)
  estado("guerrero", "Guerrero", "sur"),
  estado("oaxaca", "Oaxaca", "sur"),
  estado("chiapas", "Chiapas", "sur"),
  estado("veracruz", "Veracruz", "sur"),
  // Península (4)
  estado("tabasco", "Tabasco", "peninsula"),
  estado("campeche", "Campeche", "peninsula"),
  estado("yucatan", "Yucatán", "peninsula"),
  estado("quintana-roo", "Quintana Roo", "peninsula"),
];

export const links = [
  // Noroeste
  ["baja-california", "baja-california-sur"], ["baja-california", "sonora"],
  ["baja-california-sur", "sinaloa", { sea: [[-110.15, 24.3], [-108.0, 24.55]] }],
  ["sonora", "chihuahua"], ["sonora", "sinaloa"],
  ["chihuahua", "sinaloa"], ["chihuahua", "durango"], ["chihuahua", "coahuila"],
  ["sinaloa", "durango"], ["sinaloa", "nayarit"],
  ["durango", "nayarit"], ["durango", "zacatecas"], ["durango", "coahuila"],
  // Noreste
  ["coahuila", "nuevo-leon"], ["coahuila", "zacatecas"],
  ["nuevo-leon", "tamaulipas"], ["nuevo-leon", "san-luis-potosi"], ["nuevo-leon", "zacatecas"],
  ["tamaulipas", "san-luis-potosi"], ["tamaulipas", "veracruz"],
  ["san-luis-potosi", "zacatecas"], ["san-luis-potosi", "guanajuato"], ["san-luis-potosi", "queretaro"],
  ["san-luis-potosi", "hidalgo"], ["san-luis-potosi", "veracruz"],
  // Occidente
  ["nayarit", "zacatecas"], ["nayarit", "jalisco"],
  ["zacatecas", "aguascalientes"], ["zacatecas", "jalisco"], ["zacatecas", "guanajuato"],
  ["aguascalientes", "jalisco"],
  ["jalisco", "colima"], ["jalisco", "michoacan"], ["jalisco", "guanajuato"],
  ["colima", "michoacan"],
  ["michoacan", "guanajuato"], ["michoacan", "queretaro"], ["michoacan", "mexico"], ["michoacan", "guerrero"],
  // Centro
  ["guanajuato", "queretaro"],
  ["queretaro", "hidalgo"], ["queretaro", "mexico"],
  ["hidalgo", "mexico"], ["hidalgo", "tlaxcala"], ["hidalgo", "puebla"], ["hidalgo", "veracruz"],
  ["mexico", "cdmx"], ["mexico", "morelos"], ["mexico", "tlaxcala"], ["mexico", "puebla"], ["mexico", "guerrero"],
  ["cdmx", "morelos"],
  ["morelos", "puebla"], ["morelos", "guerrero"],
  ["tlaxcala", "puebla"],
  // Sur
  ["puebla", "veracruz"], ["puebla", "oaxaca"], ["puebla", "guerrero"],
  ["guerrero", "oaxaca"],
  ["oaxaca", "veracruz"], ["oaxaca", "chiapas"],
  ["veracruz", "chiapas"], ["veracruz", "tabasco"],
  // Península
  ["chiapas", "tabasco"],
  ["tabasco", "campeche"],
  ["campeche", "yucatan"], ["campeche", "quintana-roo"],
  ["yucatan", "quintana-roo"],
];

export const labelOverrides = {
  "baja-california": [-115.6, 30.3],
  "baja-california-sur": [-111.9, 25.3],
  sonora: [-110.6, 29.7],
  chihuahua: [-106.2, 28.9],
  coahuila: [-101.7, 27.3],
  "nuevo-leon": [-99.9, 25.9],
  tamaulipas: [-98.5, 24.5],
  mexico: [-99.85, 19.4],
  cdmx: [-99.17, 19.37],
  yucatan: [-89.1, 20.6],
  "quintana-roo": [-88.3, 19.1],
};

export const bonusBadges = {
  noroeste: [-113.8, 22.4],
  noreste: [-95.4, 28.3],
  occidente: [-108.8, 18.0],
  centro: [-96.2, 21.2],
  sur: [-97.9, 15.6],
  peninsula: [-89.6, 23.0],
};

export const oceans = [
  { name: "Océano Pacífico", at: [-110.5, 18.5] },
  { name: "Golfo de México", at: [-92.5, 24.5] },
];
