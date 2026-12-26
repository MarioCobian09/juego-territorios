// Lo que este navegador recuerda del tutorial: si la persona ya sabe jugar (al principio, no) y qué
// lecciones hizo. Es un almacén mínimo con suscripción, como las preferencias de audio.
const CLAVE = "territorios:tutorial";

export interface MemoriaTutorial {
  sabeJugar: boolean;
  /** El modo Reinos se aprende aparte: saber el normal no es saber este. */
  sabeReinos: boolean;
  aprendidas: readonly string[];
}

const NUEVA: MemoriaTutorial = { sabeJugar: false, sabeReinos: false, aprendidas: [] };

function leer(): MemoriaTutorial {
  try {
    const x = JSON.parse(localStorage.getItem(CLAVE) ?? "null") as Partial<MemoriaTutorial> | null;
    if (x === null || typeof x !== "object") return NUEVA;
    return {
      sabeJugar: x.sabeJugar === true,
      sabeReinos: x.sabeReinos === true,
      aprendidas: Array.isArray(x.aprendidas)
        ? x.aprendidas.filter((v): v is string => typeof v === "string")
        : [],
    };
  } catch {
    return NUEVA;
  }
}

let actual: MemoriaTutorial | null = null;
const oyentes = new Set<() => void>();

export function memoriaTutorial(): MemoriaTutorial {
  return (actual ??= leer());
}

export function alCambiarTutorial(f: () => void): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

function guardar(m: MemoriaTutorial): void {
  actual = m;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(m));
  } catch {
    /* sin almacenamiento: vale para esta visita */
  }
  for (const f of oyentes) f();
}

export function aprender(id: string): void {
  const m = memoriaTutorial();
  if (!m.aprendidas.includes(id)) guardar({ ...m, aprendidas: [...m.aprendidas, id] });
}

export const sabeElTutorial = (m: MemoriaTutorial, reinos = false): boolean =>
  reinos ? m.sabeReinos : m.sabeJugar;
export const saltarTutorial = (reinos = false): void =>
  guardar({ ...memoriaTutorial(), [reinos ? "sabeReinos" : "sabeJugar"]: true });
/** Vuelve a empezar el de este modo; lo aprendido del otro se queda. */
export function repetirTutorial(reinos = false): void {
  const m = memoriaTutorial();
  guardar({
    ...m,
    [reinos ? "sabeReinos" : "sabeJugar"]: false,
    aprendidas: m.aprendidas.filter((id) => id.startsWith("reinos-") !== reinos),
  });
}

/** Solo pruebas: vuelve a leer el almacenamiento. */
export function olvidarCache(): void {
  actual = null;
}
