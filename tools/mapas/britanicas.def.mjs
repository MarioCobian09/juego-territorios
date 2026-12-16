// Mapa `britanicas` (SPEC-MAP-008): las Islas Británicas condado a condado, en once regiones. Tierra de Natural Earth.
import { sembrar } from "./siembra.mjs";

export const jugadores = 8;
const t = (id, nombre, zona, ...en) => ({ id, nombre, zona, en });

const mapa = sembrar({
  id: "britanicas", nombre: "Islas Británicas", frontera: 0.12, aire: 0.4, alcance: 0.9, baile: 0.1,
  tierra: {
    detalle: "10m", paises: ["Ireland", "United Kingdom", "Isle of Man"], caja: [-10.8, 49.85, 2, 58.8],
    mas: [[[0.68, 51.28], [1.1, 51.28], [1.1, 51.43], [0.68, 51.43]], [[-9.85, 53.72], [-9.5, 53.72], [-9.5, 53.9], [-9.85, 53.9]], [[-6.26, 53.27], [-6.05, 53.27], [-6.03, 53.43], [-6.26, 53.43]], [[-3.05, 53.28], [-2.75, 53.25], [-2.7, 53.4], [-3, 53.42]], [[-7.36, 54.98], [-6.95, 55.0], [-6.9, 55.2], [-7.1, 55.21]], [[-5.62, 56.48], [-5.42, 56.46], [-5.05, 56.85], [-5.25, 56.87]], [[-3.1, 51.35], [-2.8, 51.4], [-2.4, 51.75], [-2.75, 51.65]]],
    sin: [[[-4.06, 50.15], [-3.9, 50.15], [-3.9, 50.33], [-4.06, 50.33]], [[-8.4, 55.17], [-7.45, 55.17], [-7.45, 55.5], [-8.4, 55.5]]],
  },
  zonas: [
    { id: "tierras-altas", nombre: "Tierras Altas", color: "#b08a6a" },
    { id: "tierras-bajas", nombre: "Tierras Bajas", color: "#6f7fd0" },
    { id: "norte", nombre: "Norte", color: "#c66aa0" },
    { id: "centro", nombre: "Centro", color: "#d8c04a" },
    { id: "sureste", nombre: "Sureste", color: "#3fa7c9" },
    { id: "suroeste", nombre: "Suroeste", color: "#8d979e" },
    { id: "gales", nombre: "Gales", color: "#c9674b" },
    { id: "ulster", nombre: "Úlster", color: "#e08e45" },
    { id: "connacht", nombre: "Connacht", color: "#7fa8cf" },
    { id: "leinster", nombre: "Leinster", color: "#4f9a63" },
    { id: "munster", nombre: "Munster", color: "#9a6ac0" },
  ],
  territorios: [
    t("hebridas", "Hébridas", "tierras-altas", [-6.7, 58.2]),
    t("sutherland", "Sutherland", "tierras-altas", [-4.5, 58.3], [-3.4, 58.4]),
    t("cromarty", "Cromarty", "tierras-altas", [-5, 57.7], [-4.4, 57.8]),
    t("inverness", "Inverness", "tierras-altas", [-4.6, 57.15], [-5.3, 57.1]),
    t("aberdeen", "Aberdeen", "tierras-altas", [-2.6, 57.3], [-3.3, 57.4]),
    t("perth", "Perth", "tierras-altas", [-3.6, 56.6], [-2.8, 56.7]),

    t("argyll", "Argyll", "tierras-bajas", [-5.2, 56.35], [-5.75, 56.6], [-5.5, 55.6], [-5, 56.6]),
    t("stirling", "Stirling", "tierras-bajas", [-4.2, 55.95]),
    t("fronteras", "Fronteras", "tierras-bajas", [-2.9, 55.65]),
    t("galloway", "Galloway", "tierras-bajas", [-4.3, 55.1], [-3.5, 55.2]),

    t("northumbria", "Northumbria", "norte", [-1.9, 55.1], [-1.6, 54.7]),
    t("cumbria", "Cumbria", "norte", [-2.95, 54.55]),
    t("yorkshire", "Yorkshire", "norte", [-1.5, 54.1], [-0.9, 54.3]),
    t("lancashire", "Lancashire", "norte", [-2.6, 53.8]),
    t("sheffield", "Sheffield", "norte", [-1.6, 53.5]),
    t("humber", "Humber", "norte", [-0.5, 53.8]),

    t("cheshire", "Cheshire", "centro", [-2.65, 53.05]),
    t("derby", "Derby", "centro", [-1.5, 52.95]),
    t("lincoln", "Lincoln", "centro", [-0.3, 53.1]),
    t("worcester", "Worcester", "centro", [-2.5, 52.4]),
    t("midlands", "Midlands", "centro", [-1.2, 52.4]),
    t("gloucester", "Gloucester", "centro", [-2.1, 51.85]),

    t("anglia", "Anglia Oriental", "sureste", [1, 52.5], [0.6, 52.2]),
    t("oxford", "Oxford", "sureste", [-1.3, 51.75]),
    t("buckingham", "Buckingham", "sureste", [-0.5, 52]),
    t("londres", "Londres", "sureste", [0.2, 51.65]),
    t("kent", "Kent", "sureste", [0.4, 51.1]),
    t("hampshire", "Hampshire", "sureste", [-1.1, 51.1]),

    t("somerset", "Somerset", "suroeste", [-2.8, 51.2]),
    t("dorset", "Dorset", "suroeste", [-2.2, 50.85]),
    t("devon", "Devon", "suroeste", [-3.8, 50.75]),
    t("cornualles", "Cornualles", "suroeste", [-4.9, 50.35]),

    t("anglesey", "Anglesey", "gales", [-4.4, 53.28]),
    t("gwynedd", "Gwynedd", "gales", [-3.9, 52.95], [-3.3, 53.1]),
    t("powys", "Powys", "gales", [-3.4, 52.35]),
    t("pembroke", "Pembroke", "gales", [-4.6, 52]),
    t("glamorgan", "Glamorgan", "gales", [-3.5, 51.65]),

    t("donegal", "Donegal", "ulster", [-7.9, 54.9]),
    t("antrim", "Antrim", "ulster", [-6.4, 54.85]),
    t("tyrone", "Tyrone", "ulster", [-7.2, 54.55]),
    t("down", "Down", "ulster", [-6.1, 54.35]),
    t("monaghan", "Monaghan", "ulster", [-7, 54.05]),

    t("mayo", "Mayo", "connacht", [-9.4, 53.95]),
    t("leitrim", "Leitrim", "connacht", [-8.4, 54.15]),
    t("roscommon", "Roscommon", "connacht", [-8.2, 53.65]),
    t("galway", "Galway", "connacht", [-9, 53.4]),

    t("meath", "Meath", "leinster", [-6.6, 53.6]),
    t("offaly", "Offaly", "leinster", [-7.3, 53.3]),
    t("wicklow", "Wicklow", "leinster", [-6.4, 53]),
    t("kilkenny", "Kilkenny", "leinster", [-7.1, 52.75]),
    t("wexford", "Wexford", "leinster", [-6.55, 52.45]),

    t("clare", "Clare", "munster", [-8.9, 52.85]),
    t("tipperary", "Tipperary", "munster", [-8, 52.65]),
    t("kerry", "Kerry", "munster", [-9.7, 52.1]),
    t("cork", "Cork", "munster", [-8.8, 51.95]),
    t("waterford", "Waterford", "munster", [-7.7, 52.2]),

    t("man", "Man", "norte", [-4.5, 54.25]),
  ],
  mar: [
    ["hebridas", "sutherland"], ["hebridas", "cromarty"], ["hebridas", "donegal"], ["argyll", "antrim"], ["galloway", "antrim"], ["man", "cumbria"],
    ["man", "down"], ["man", "galloway"], ["anglesey", "meath"], ["anglesey", "gwynedd"], ["wexford", "pembroke"], ["cornualles", "waterford"],
  ],
  estilo: { pesoMinimo: 16, aire: [0.03, 0.04], margen: [0.22, 0.22], mares: [[800, 600, 1]] },
  mares: [{ name: "Mar del Norte", at: [0.9, 55.6] }, { name: "Mar Céltico", at: [-7.2, 51] }, { name: "Océano Atlántico", at: [-12, 55.5] }],
});
export const { meta, estilo, continents, territories, links, labelOverrides, bonusBadges, oceans } = mapa;
