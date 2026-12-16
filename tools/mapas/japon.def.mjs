// Mapa `japon` (SPEC-MAP-008): las provincias antiguas de Japón, 50 territorios en ocho regiones. La tierra es de
// Natural Earth; el mapa va girado para que el archipiélago quepa a lo ancho.
import { geoMercator } from "d3-geo";
import { sembrar } from "./siembra.mjs";

export const jugadores = 8;
export const proyeccion = () => geoMercator().rotate([-136, 0]).angle(-32);
const t = (id, nombre, zona, ...en) => ({ id, nombre, zona, en });

const mapa = sembrar({
  id: "japon", nombre: "Japón", frontera: 0.14, aire: 0.5, alcance: 0.6, baile: 0.12,
  tierra: {
    detalle: "10m", paises: ["Japan"], caja: [128.5, 30.9, 142.2, 41.6],
    mas: [[[131.45, 33.2], [131.66, 33.2], [131.66, 33.36], [131.45, 33.36]], [[139.7, 35.52], [139.97, 35.52], [140, 35.72], [139.7, 35.72]], [[132.2, 34.22], [132.56, 34.2], [132.56, 34.42], [132.2, 34.42]]],
    sin: [[[134.6, 34.12], [134.78, 34.12], [134.76, 34.26], [134.6, 34.32]], [[129.9, 32.1], [130.42, 32.1], [130.42, 32.56], [129.9, 32.56]], [[139, 41.65], [142.5, 41.65], [142.5, 41.52], [140.3, 41.3], [139, 41.3]]],
  },
  zonas: [
    { id: "kyushu", nombre: "Kyushu", color: "#e08e45" },
    { id: "shikoku", nombre: "Shikoku", color: "#c9674b" },
    { id: "chugoku", nombre: "Chugoku", color: "#4f9a63" },
    { id: "tanba", nombre: "Tanba", color: "#e27d9b" },
    { id: "kinai", nombre: "Kinai", color: "#8d8f8a" },
    { id: "chubu", nombre: "Chubu", color: "#5b84c4", placa: [135.1, 37.1] },
    { id: "kanto", nombre: "Kanto", color: "#a06ab4", placa: [139.6, 34.2] },
    { id: "tohoku", nombre: "Tohoku", color: "#d8a63a" },
  ],
  territorios: [
    t("tsushima", "Tsushima", "kyushu", [129.28, 34.25], [129.37, 34.52]),
    t("hizen", "Hizen", "kyushu", [130.0, 33.2], [129.9, 32.85]),
    t("buzen", "Buzen", "kyushu", [130.8, 33.65], [131.3, 33.5]),
    t("chikugo", "Chikugo", "kyushu", [130.55, 33.2]),
    t("bungo", "Bungo", "kyushu", [131.4, 33.05]),
    t("higo", "Higo", "kyushu", [130.75, 32.5]),
    t("hyuga", "Hyuga", "kyushu", [131.35, 32.2]),
    t("satsuma", "Satsuma", "kyushu", [130.45, 31.65], [130.85, 31.4]),

    t("iyo", "Iyo", "shikoku", [132.75, 33.6]),
    t("tosa", "Tosa", "shikoku", [133.2, 33.35], [133.8, 33.6]),
    t("sanuki", "Sanuki", "shikoku", [134, 34.2]),
    t("awa", "Awa", "shikoku", [134.4, 33.85]),
    t("awaji", "Awaji", "shikoku", [134.85, 34.4]),

    t("nagato", "Nagato", "chugoku", [131.2, 34.25]),
    t("suo", "Suo", "chugoku", [131.95, 34.15]),
    t("iwami", "Iwami", "chugoku", [132.35, 34.85]),
    t("bingo", "Bingo", "chugoku", [132.95, 34.6]),
    t("izumo", "Izumo", "chugoku", [133.05, 35.25]),
    t("bitchu", "Bitchu", "chugoku", [133.65, 34.8]),
    t("oki", "Oki", "chugoku", [133.27, 36.25]),

    t("inaba", "Inaba", "tanba", [134.1, 35.4]),
    t("harima", "Harima", "tanba", [134.6, 34.95]),
    t("tajima", "Tajima", "tanba", [134.75, 35.5]),
    t("tamba", "Tamba", "tanba", [135.35, 35.3]),

    t("settsu", "Settsu", "kinai", [135.4, 34.8]),
    t("yamato", "Yamato", "kinai", [135.9, 34.4]),
    t("kii", "Kii", "kinai", [135.4, 33.95]),
    t("ise", "Ise", "kinai", [136.4, 34.45]),

    t("omi", "Omi", "chubu", [136.1, 35.2]),
    t("echizen", "Echizen", "chubu", [136.35, 35.95]),
    t("noto", "Noto", "chubu", [136.8, 37.1], [136.75, 36.7]),
    t("mino", "Mino", "chubu", [136.95, 35.6]),
    t("etchu", "Etchu", "chubu", [137.35, 36.6]),
    t("mikawa", "Mikawa", "chubu", [137.3, 34.95]),
    t("shinano", "Shinano", "chubu", [138.0, 35.9], [138.15, 36.5]),
    t("suruga", "Suruga", "chubu", [138.2, 35.05]),

    t("kai", "Kai", "kanto", [138.65, 35.6]),
    t("izu", "Izu", "kanto", [138.95, 34.9]),
    t("musashi", "Musashi", "kanto", [139.35, 35.9]),
    t("sagami", "Sagami", "kanto", [139.3, 35.4]),
    t("shimosa", "Shimosa", "kanto", [140.3, 35.75]),
    t("kazusa", "Kazusa", "kanto", [140.1, 35.2]),

    t("sado", "Sado", "tohoku", [138.4, 38.05]),
    t("kozuke", "Kozuke", "tohoku", [139, 36.55]),
    t("hitachi", "Hitachi", "tohoku", [140.3, 36.5]),
    t("echigo", "Echigo", "tohoku", [138.75, 37.2], [139.3, 37.8]),
    t("iwashiro", "Aizu", "tohoku", [140.2, 37.35]),
    t("dewa", "Dewa", "tohoku", [140.2, 38.6], [140.4, 39.6]),
    t("rikuzen", "Rikuzen", "tohoku", [141, 38.5], [141.4, 39.4]),
    t("mutsu", "Mutsu", "tohoku", [140.6, 40.6], [141.4, 40.5]),
  ],
  mar: [
    ["tsushima", "hizen"], ["tsushima", "nagato"], ["buzen", "nagato"], ["bungo", "iyo"], ["suo", "iyo"], ["bitchu", "sanuki"],
    ["sanuki", "awaji"], ["awa", "kii"], ["awaji", "settsu"], ["awaji", "harima"], ["oki", "izumo"], ["sado", "noto"], ["sado", "echigo"],
    ["ise", "mikawa"], ["izu", "kazusa", [[139.15, 34.85], [139.8, 35]]],
  ],
  estilo: { pesoMinimo: 16, margen: [0.02, 0.02], mares: [[800, 600, 1]] },
  mares: [{ name: "Mar de Japón", at: [135.4, 38.2] }, { name: "Océano Pacífico", at: [138.4, 33.3] }],
});
export const { meta, estilo, continents, territories, links, labelOverrides, bonusBadges, oceans } = mapa;
