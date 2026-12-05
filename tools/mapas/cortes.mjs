// Líneas de corte dibujadas a mano [lon, lat], de sur a norte, para dividir países grandes (Rusia, Canadá)
// con fronteras de forma orgánica en vez de las rectas de una caja (ADR-0022). Cada línea empieza y
// termina fuera de tierra o en el borde del país y nunca cruza a otra.

// Oeste de Rusia (Kaliningrado queda al este).
export const O19 = [[19, 40], [19, 82]];
// Urales: sigue la cordillera y la bahía de Baidarata; al norte pasa al este de Nueva Zembla, por mar.
export const URAL = [[58.5, 40], [57.8, 51], [59.5, 53], [59.2, 55], [59.5, 57], [59, 59], [59.5, 61.5], [60.5, 63], [62, 64.5], [64.5, 66.5], [65.8, 68.2], [65.5, 69.3], [64.5, 71], [66, 74], [70, 77], [70, 82]];
// Entre Urales y Siberia: llanura del Ob; al norte entra en el golfo del Ob.
export const OB = [[73.5, 40], [73.5, 54.5], [74.5, 56.5], [73, 58.5], [74.5, 60.5], [76.5, 62], [75, 64], [73.5, 66.5], [74, 68.5], [73.3, 70.5], [73.3, 82]];
// Entre Siberia y Siberia Oriental: cerca del Yeniséi y el macizo del Taimir.
export const YENISEI = [[98, 40], [98, 50.8], [96.5, 53], [98.5, 55.5], [100.5, 57.5], [99, 60], [101, 62.5], [99.5, 65], [101.5, 67.5], [100, 70], [102, 73.2], [103, 82]];
// Entre Siberia Oriental y el Lejano Oriente: por el estrecho de Tartaria y el mar de Ojotsk (Sajalín queda al este).
export const OJOTSK = [[141.25, 40], [141.25, 51], [141.55, 52], [141.6, 53.2], [143, 56], [143.6, 59], [143.8, 60.5], [142.5, 62], [141, 64.5], [143, 67.5], [146, 70.5], [153, 72], [153, 82]];
export const E180 = [[180, 40], [180, 82]];

// Polígono entre dos líneas (la occidental y la oriental).
export const entre = (oeste, este) => [...oeste, ...[...este].reverse()];

// Nueva Zembla (al sur deja la isla Vaigach).
export const NUEVA_ZEMBLA = [40, 70.5, 70, 82]; // incluye la Tierra de Francisco José
// República de Altái (Rusia): se da a Mongolia para que China no toque Siberia por un hilo.
export const ALTAI = [[83.5, 45], [83.5, 51.2], [85.5, 52.4], [87.5, 52.2], [89.5, 51.6], [91, 50.7], [92, 48], [92, 45]];

// Ungava y Labrador norte (Canadá continental al norte de 58° N, sin tocar la isla de Baffin): van con Canadá Oriental.
export const UNGAVA = [[-80, 58], [-80, 62.7], [-71, 62.7], [-71, 61.4], [-55, 61.4], [-55, 58]];

// Papúa indonesia (mitad occidental de Nueva Guinea, con Raja Ampat, Kai y Aru; deja fuera Seram y Halmahera).
export const PAPUA = [[129.5, 0.5], [141.1, 0.5], [141.1, -11], [132, -11], [132, -3], [131.2, -3], [131.2, -2.4], [129.5, -2.4]];
