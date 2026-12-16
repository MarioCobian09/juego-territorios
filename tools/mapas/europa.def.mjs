// Definición del mapa `europa` (SPEC-MAP-006): la Europa medieval, 49 territorios en nueve regiones con bono.
// La tierra es de Natural Earth; los territorios se siembran (siembra.mjs) con trazado propio.
import { sembrar } from "./siembra.mjs";

const t = (id, nombre, zona, ...en) => ({ id, nombre, zona, en });

const mapa = sembrar({
  id: "europa", nombre: "Europa", version: 2, frontera: 0.5, aire: 1.3, alcance: 3.2, baile: 0.35,
  tierra: {
    paises: ["Ireland", "United Kingdom", "Norway", "Sweden", "Finland", "Åland", "Denmark", "Estonia", "Latvia", "Lithuania", "Russia", "Belarus", "Ukraine", "Moldova", "Poland", "Germany", "Netherlands", "Belgium", "Luxembourg", "France", "Switzerland", "Liechtenstein", "Austria", "Czechia", "Slovakia", "Hungary", "Romania", "Bulgaria", "Serbia", "Kosovo", "Montenegro", "Bosnia and Herz.", "Croatia", "Slovenia", "Albania", "Macedonia", "Greece", "Turkey", "Italy", "San Marino", "Vatican", "Monaco", "Andorra", "Spain", "Portugal", "Morocco", "Algeria", "Tunisia"],
    caja: [-11, 32, 39, 68],
    recorte: [[-12, 33], [-3, 33.2], [5, 33.6], [12, 33], [20, 33.5], [37.5, 33.5], [37.6, 41.5], [37.4, 44], [36.7, 45.6], [37.2, 47], [38.4, 48], [38.6, 55], [38.2, 60.8], [31.8, 62.6], [30, 64.4], [20, 64.8], [10, 64.4], [-12, 64.6]],
    // Las Shetland, las islas de Estonia y las islas del Egeo pegadas a Turquía serían borrones.
    sin: [[[21.5, 57.75], [23.3, 57.75], [23.42, 58.75], [23.2, 59.2], [21.5, 59.2]], [[-2.5, 59.6], [0, 59.6], [0, 61.5], [-2.5, 61.5]], [[25.2, 36], [26.1, 38.1], [25.6, 39.6], [26.2, 39.6], [26.7, 39.2], [26.4, 38.6], [26.9, 37.9], [27.3, 37.1], [28, 36.6], [28.6, 36.2], [28, 35.5], [26.5, 35.6]]],
  },
  zonas: [
    { id: "britania", nombre: "Islas Británicas", color: "#3fa7a3", placa: [-10, 56.6] },
    { id: "nordicos", nombre: "Reinos del Norte", color: "#7fa8cf", placa: [2.5, 61.8] },
    { id: "iberia", nombre: "Iberia", color: "#d8a63a", placa: [-10.2, 36.2] },
    { id: "galia", nombre: "Galia", color: "#5b84c4", placa: [-5.5, 45.3] },
    { id: "imperio", nombre: "Sacro Imperio", color: "#a06ab4", placa: [4.2, 54.6] },
    { id: "italia", nombre: "Italia", color: "#4f9a63", placa: [10.9, 39.3] },
    { id: "centro", nombre: "Coronas del Este", color: "#e27d9b", placa: [17.3, 55.6] },
    { id: "rus", nombre: "Tierras de Rus", color: "#8f9a4a", placa: [31, 44.8] },
    { id: "balcanes", nombre: "Bizancio", color: "#c9674b", placa: [28.6, 35] },
    { id: "africa", nombre: "Berbería", color: "#e08e45", placa: [3, 37.8] },
  ],
  territorios: [
    t("irlanda", "Irlanda", "britania", [-8, 53], [-7, 54.5]),
    t("escocia", "Escocia", "britania", [-4.3, 57.3], [-4, 55.9]),
    t("gales", "Gales", "britania", [-3.8, 52.3]),
    t("inglaterra", "Inglaterra", "britania", [-1.5, 52.6], [-1.8, 54.3], [-0.3, 51.3], [0.8, 52.4], [-3.9, 50.7], [-2.2, 52.3]),

    t("noruega", "Noruega", "nordicos", [8, 61], [6.8, 59.3], [10.6, 61.2], [10.9, 59.8], [11.6, 63.9]),
    t("suecia", "Suecia", "nordicos", [14.5, 57], [15.5, 59.5], [13.2, 61.2], [12.8, 59.2], [16, 62.5], [15.5, 64]),
    t("finlandia", "Finlandia", "nordicos", [25, 62.5], [23.5, 61], [28, 62], [26, 64]),
    t("dinamarca", "Dinamarca", "nordicos", [9.3, 56.1], [11.8, 55.5]),

    t("portugal", "Portugal", "iberia", [-8.2, 40], [-8.1, 38], [-8.2, 41.3]),
    t("castilla", "León y Castilla", "iberia", [-4.2, 40.8], [-6, 42.6], [-3.4, 42.4], [-5.4, 39.1], [-7.9, 42.9], [-3.3, 39.3]),
    t("navarra", "Navarra", "iberia", [-1.6, 42.6], [-0.4, 42.2]),
    t("barcelona", "Barcelona", "iberia", [1.7, 41.8]),
    t("valencia", "Valencia", "iberia", [-0.8, 39.6], [-1, 40.9]),
    t("granada", "Granada", "iberia", [-3.6, 37.4], [-1.8, 37.8], [-5.3, 36.8]),

    t("normandia", "Normandía", "galia", [0.2, 49.1], [1.9, 50.2]),
    t("bretana", "Bretaña", "galia", [-3, 48.2], [-1.6, 48]),
    t("francia", "Francia", "galia", [1.8, 47.8], [0.3, 45.8], [2.4, 44.4], [3, 49], [2.8, 46.2], [0, 44]),
    t("borgona", "Borgoña", "galia", [4.8, 46.8], [5.4, 45], [5.8, 43.9]),
    t("lorena", "Lorena", "galia", [6, 49.3], [4.7, 50.6], [6.2, 48.2], [6.6, 50.7]),

    t("frisia", "Frisia", "imperio", [8.5, 53.2], [6.2, 52.6], [9.8, 54]),
    t("sajonia", "Sajonia", "imperio", [13, 52.3], [11.2, 51.7], [13.5, 51.2], [11.8, 53.3]),
    t("franconia", "Franconia", "imperio", [9.8, 50.2], [8.6, 50.5], [11.2, 49.9]),
    t("baviera", "Baviera", "imperio", [12.1, 48.4], [13.6, 47.5], [15.2, 47.8]),
    t("suabia", "Suabia", "imperio", [8.8, 47.2], [9.3, 48.4], [7.7, 46.8]),
    t("bohemia", "Bohemia", "imperio", [14.5, 49.9], [16.5, 49.5]),

    t("lombardia", "Lombardía", "italia", [8.7, 45], [10.6, 44.9], [7.7, 44.8]),
    t("venecia", "Venecia", "italia", [12.3, 45.8], [14.3, 45.4], [16.2, 44.5], [17.4, 43.6]),
    t("roma", "Roma", "italia", [12.3, 42.5], [11.3, 43.5], [13.1, 43]),
    t("sicilia", "Reino de Sicilia", "italia", [14.8, 41], [16.4, 40.7], [16.4, 39], [14, 37.5]),
    t("cerdena", "Cerdeña", "italia", [9, 40], [9.1, 42.2]),

    t("pomerania", "Pomerania", "centro", [16.5, 54], [18.2, 53.8], [15, 53.5]),
    t("prusia", "Prusia", "centro", [20.6, 54.1], [22.2, 53.7]),
    t("polonia", "Polonia", "centro", [19.3, 52], [21.7, 51.9], [17.5, 51.4], [21, 50.6]),
    t("tierras-altas", "Tierras Altas", "centro", [19.3, 49.1], [21.5, 49]),
    t("hungria", "Hungría", "centro", [19.5, 47], [22, 47.2], [24.5, 46.6], [17.6, 46.8]),

    t("estonia", "Estonia", "rus", [25.6, 58.7], [26, 57.6]),
    t("lituania", "Lituania", "rus", [23.6, 55.4], [23.6, 56.7]),
    t("novgorod", "Nóvgorod", "rus", [32, 58.6], [32.7, 61.5], [30.5, 60], [36, 59.3]),
    t("smolensk", "Smolensk", "rus", [33, 55], [36.5, 55.7], [35.5, 53.8]),
    t("polotsk", "Pólotsk", "rus", [28, 54.6], [28.8, 56.2]),
    t("kiev", "Rutenia", "rus", [30.5, 50.8], [34, 51], [36.6, 50.5], [27.5, 51.3]),
    t("galitzia", "Galitzia", "rus", [25, 49], [28.8, 48], [32, 47.5], [35.5, 47.6], [34.2, 45.3]),

    t("serbia", "Serbia", "balcanes", [20.8, 43.9], [18.9, 44], [20.6, 42.6]),
    t("bulgaria", "Bulgaria", "balcanes", [25.3, 43.6], [27.5, 44.3], [23.4, 43.2]),
    t("grecia", "Grecia", "balcanes", [22, 40], [21.8, 38.9], [24, 41.1], [20.4, 40.7], [22.2, 37.4]),
    t("turquia", "Constantinopla", "balcanes", [27.3, 41.4], [28.5, 39], [31, 39.5], [34.5, 39], [31, 37.4], [35.5, 37.2]),

    t("marruecos", "Marruecos", "africa", [-6.5, 34], [-3.8, 34.2]),
    t("argelia", "Argelia", "africa", [3, 35.6], [0.3, 35], [5.8, 35.5]),
    t("tunez", "Túnez", "africa", [9.6, 35.6], [9.6, 34]),
  ],
  mar: [
    ["irlanda", "escocia"], ["irlanda", "gales"], ["irlanda", "castilla", [[-9, 51.5], [-8.4, 43.4]]],
    ["escocia", "noruega", [[-2, 57.5], [5.6, 59]]],
    ["inglaterra", "normandia"], ["inglaterra", "frisia", [[1.7, 52.6], [4.7, 52.7]]],
    ["noruega", "dinamarca", [[8.2, 58.1], [9.6, 57.3]]], ["dinamarca", "suecia"], ["suecia", "finlandia", [[18.5, 60.3], [21.4, 60.7]]],
    ["suecia", "lituania", [[16.6, 57.2], [21.1, 56.6]]], ["finlandia", "estonia"],
    ["barcelona", "cerdena", [[3.1, 41.9], [8.6, 42.3]]], ["cerdena", "roma"], ["cerdena", "tunez"],
    ["valencia", "argelia", [[0.1, 38.8], [1.2, 36.5]]], ["granada", "marruecos"],
    ["sicilia", "venecia", [[16, 41.9], [16.4, 43.4]]], ["tunez", "grecia", [[11, 34.3], [21.7, 36.9]]],
    ["turquia", "galitzia", [[32.5, 41.9], [33.8, 44.5]]],
  ],
  estilo: { aire: [0.03, 0.05], margen: [0.07, 0.07], mares: [[1290, 800, 400]] },
  etiquetas: { sicilia: [15, 40.9], suecia: [15.2, 59] },
  mares: [{ name: "Océano Atlántico", at: [-6.6, 46.9] }, { name: "Mar Mediterráneo", at: [18.5, 35.2] }, { name: "Mar del Norte", at: [2.8, 56.3] }],
});
export const { meta, estilo, continents, territories, links, labelOverrides, bonusBadges, oceans } = mapa;
