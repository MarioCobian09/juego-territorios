// Mapa `norteamerica` (SPEC-MAP-008): de Alaska a Panamá y el Caribe, en nueve regiones. La tierra es de Natural
// Earth, con los Grandes Lagos recortados; proyección cónica para que el norte no se estire.
import { geoAlbers } from "d3-geo";
import { sembrar } from "./siembra.mjs";

export const jugadores = 8;
export const proyeccion = () => geoAlbers().rotate([96, 0]).center([0, 40]).parallels([15, 62]);
const t = (id, nombre, zona, ...en) => ({ id, nombre, zona, en });

// Contornos propios, muy simplificados, de los Grandes Lagos.
const LAGOS = [
  [[-92, 46.8], [-90, 47.8], [-88.4, 48.7], [-86, 48.6], [-84.8, 47.4], [-85, 46.7], [-87.5, 46.6], [-89.5, 46.9]],
  [[-87.9, 43], [-87.8, 44.6], [-86.9, 45.6], [-85.5, 45.7], [-86.3, 44], [-86.4, 42.6], [-87.2, 41.8]],
  [[-83.4, 45.2], [-83.6, 46], [-81, 45.8], [-80, 44.7], [-81.6, 44.2], [-82, 43.2], [-82.7, 43.9]],
  [[-83.2, 41.8], [-81.5, 42.6], [-79.2, 42.8], [-80.5, 41.9]],
];

const mapa = sembrar({
  id: "norteamerica", nombre: "Norteamérica", frontera: 1.3, aire: 3.4, alcance: 7, baile: 1, cos: 0.68,
  tierra: {
    paises: ["United States of America", "Canada", "Greenland", "Mexico", "Guatemala", "Belize", "Honduras", "El Salvador", "Nicaragua", "Costa Rica", "Panama", "Cuba", "Haiti", "Dominican Rep.", "Jamaica", "Puerto Rico"],
    caja: [-169, 7, -16, 80],
    recorte: [[-172, 5], [-60, 5], [-40, 40], [-14, 68], [-19, 72.5], [-31, 75.2], [-46, 76.8], [-61, 77.6], [-77, 79], [-95, 79], [-130, 77.5], [-172, 73]],
    mas: [[[-85.2, 45.5], [-84.2, 45.2], [-82.3, 45.5], [-82.3, 46.4], [-85, 46.2]], [[-77, 68.2], [-75.5, 68.2], [-75.5, 68.9], [-77, 68.9]]],
    sin: [...LAGOS, [[-180, 50], [-163.5, 50], [-163.5, 55.5], [-180, 55.5]], [[-162, 17], [-150, 17], [-150, 24], [-162, 24]]],
  },
  zonas: [
    { id: "pacifico", nombre: "Pacífico Norte", color: "#4f9a63" },
    { id: "artico", nombre: "Ártico", color: "#8f86c9" },
    { id: "quebec", nombre: "Nueva Francia", color: "#3fa7c9" },
    { id: "rocosas", nombre: "Montañas Rocosas", color: "#7c93a3" },
    { id: "lagos", nombre: "Grandes Llanuras", color: "#e08e45" },
    { id: "sur", nombre: "Sur", color: "#d8c04a" },
    { id: "oeste", nombre: "Lejano Oeste", color: "#c9674b" },
    { id: "mexico", nombre: "México", color: "#3fa78a" },
    { id: "caribe", nombre: "Caribe", color: "#c66aa0" },
  ],
  territorios: [
    t("alaska", "Alaska", "pacifico", [-153, 65], [-157, 60], [-148, 62]),
    t("yukon", "Yukón", "pacifico", [-135, 64], [-134, 67]),
    t("columbia", "Columbia", "pacifico", [-125, 56], [-128, 58]),
    t("vancouver", "Vancouver", "pacifico", [-121, 51], [-118, 50], [-125.5, 49.7]),
    t("oregon", "Oregón", "pacifico", [-121, 46], [-120.5, 43.5]),

    t("groenlandia", "Groenlandia", "artico", [-40, 70]),
    t("ellesmere", "Ellesmere", "artico", [-81, 77.8], [-87, 75]),
    t("victoria", "Victoria", "artico", [-110, 71], [-120, 73]),
    t("baffin", "Baffin", "artico", [-72, 69], [-84, 72]),
    t("mackenzie", "Mackenzie", "artico", [-122, 64], [-110, 65], [-97, 65]),

    t("quebec", "Quebec", "quebec", [-74, 55], [-74, 60], [-70, 57]),
    t("labrador", "Labrador", "quebec", [-62, 53.5], [-64, 51.5], [-56, 48.8]),
    t("san-lorenzo", "San Lorenzo", "quebec", [-75, 48.5], [-71, 49]),
    t("acadia", "Acadia", "quebec", [-67.5, 46.5], [-63.5, 45], [-70, 45]),
    t("nueva-york", "Nueva York", "quebec", [-75, 42.8], [-72.3, 42.6], [-77, 41]),
    t("detroit", "Detroit", "quebec", [-80.5, 43.6], [-79, 45], [-82, 40.5]),

    t("alberta", "Alberta", "rocosas", [-112, 50.5], [-112, 47.8]),
    t("dakota", "Dakota", "rocosas", [-105, 45], [-101.5, 45.5]),
    t("idaho", "Idaho", "rocosas", [-113, 44], [-112, 41]),
    t("colorado", "Colorado", "rocosas", [-105.5, 39.8], [-105.5, 37]),

    t("saskatchewan", "Saskatchewan", "lagos", [-112, 57], [-104, 57.5]),
    t("manitoba", "Manitoba", "lagos", [-96.5, 57], [-97, 54.5]),
    t("winnipeg", "Winnipeg", "lagos", [-101, 50.5], [-97, 49.8]),
    t("ontario", "Ontario", "lagos", [-88, 52], [-84, 49.5], [-90, 50]),
    t("minnesota", "Minnesota", "lagos", [-94, 46], [-90, 45]),
    t("nebraska", "Nebraska", "lagos", [-99, 41.8]),
    t("iowa", "Iowa", "lagos", [-93, 41.5]),
    t("michigan", "Illinois", "lagos", [-88.8, 40.5], [-85.3, 43.5], [-85.5, 40.5]),

    t("oklahoma", "Oklahoma", "sur", [-98, 37], [-95, 37.5]),
    t("texas", "Texas", "sur", [-99, 31.5], [-97, 30], [-101.5, 33.5]),
    t("luisiana", "Luisiana", "sur", [-92.3, 34.5], [-92, 31]),
    t("misisipi", "Misisipi", "sur", [-88, 33]),
    t("kentucky", "Kentucky", "sur", [-86, 37.2]),
    t("virginia", "Virginia", "sur", [-78.8, 37.6]),
    t("georgia", "Georgia", "sur", [-82.5, 33.8], [-80, 34.5]),
    t("florida", "Florida", "sur", [-81.6, 28.5], [-83, 30.5]),

    t("nevada", "Nevada", "oeste", [-117.5, 40], [-121.5, 40.3]),
    t("california", "California", "oeste", [-119.5, 36], [-117, 34]),
    t("arizona", "Arizona", "oeste", [-111.5, 34.6], [-108, 34.2]),
    t("baja", "Baja California", "oeste", [-115.3, 31.5], [-113.3, 27.5]),
    t("sonora", "Sonora", "oeste", [-110.5, 29.8]),
    t("chihuahua", "Chihuahua", "oeste", [-106, 29]),

    t("monterrey", "Monterrey", "mexico", [-100.5, 26.5], [-99.2, 24.5]),
    t("guadalajara", "Guadalajara", "mexico", [-104.5, 23], [-103.8, 20]),
    t("ciudad-mexico", "México", "mexico", [-99.5, 20.2]),
    t("oaxaca", "Oaxaca", "mexico", [-96.3, 17.3], [-93, 16.8]),
    t("yucatan", "Yucatán", "mexico", [-89, 20], [-90.5, 18.6]),

    t("guatemala", "Guatemala", "caribe", [-90.3, 15.2], [-87.8, 14.8]),
    t("nicaragua", "Nicaragua", "caribe", [-85, 13]),
    t("panama", "Panamá", "caribe", [-80.2, 8.5], [-83.2, 9.2]),
    t("cuba", "Cuba", "caribe", [-79, 22]),
    t("la-espanola", "La Española", "caribe", [-71, 18.9]),
  ],
  mar: [
    ["groenlandia", "ellesmere"], ["groenlandia", "baffin"], ["ellesmere", "baffin"], ["ellesmere", "victoria"], ["victoria", "mackenzie"],
    ["victoria", "baffin"], ["baffin", "mackenzie"], ["baffin", "quebec"], ["florida", "cuba"], ["cuba", "yucatan"], ["cuba", "la-espanola"],
    ["la-espanola", "panama", [[-72, 17.9], [-79.5, 9.8]]], ["cuba", "nicaragua", [[-81, 22], [-83.6, 14.6]]],
  ],
  estilo: { pesoMinimo: 28, aire: [0.02, 0.03], margen: [0.22, 0.2], mares: [[800, 800, 500]] },
  etiquetas: { panama: [-82.2, 8.7] },
  mares: [{ name: "Océano Pacífico", at: [-137, 38] }, { name: "Océano Atlántico", at: [-60, 34] }, { name: "Golfo de México", at: [-90, 25] }],
});
export const { meta, estilo, continents, territories, links, labelOverrides, bonusBadges, oceans } = mapa;
