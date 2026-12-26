// Cola de sucesos del modo Reinos: el motor resuelve de golpe toda una jugada (incluidas las batallas) y
// aquí se enseña paso a paso. Mientras queda algo por ver, `tablero` es el de antes; al acabar, el de verdad.
import type { EstadoReinos, GameEvent, SucesoReinos } from "@territorios/shared";
import { avanzarReinos, duracionSuceso } from "../../sesion/comun/reinos";
import { dur } from "../../estado/velocidad";
import type { Sesion } from "../../sesion/tipos";

/** Parte de la animación tras la que el tablero cambia (la tropa ya llegó, la moneda ya cayó). */
export const CAMBIA_EN: Partial<Record<SucesoReinos["tipo"], number>> = {
  EXPANSION: 0.72,
  MANIOBRA: 0.8,
  TRIBUTO: 0.8,
  ASALTO: 0.5,
  PUJAS: 0.7,
  BATALLA: 1,
  ELIMINADO: 0.6,
};

export interface FotoCola {
  version: number;
  /** El tablero que se ve ahora. */
  tablero: EstadoReinos | null;
  /** Lo que se está contando, con una clave distinta cada vez. */
  suceso: SucesoReinos | null;
  clave: number;
  ocupada: boolean;
  /** Del suceso en curso: el tablero ya cambió (la piedra ya cayó, la tropa ya llegó). */
  cambiado: boolean;
}

interface Pendiente {
  suceso: SucesoReinos;
  final: EstadoReinos;
  lote: number;
}

export class ColaSucesos {
  readonly #sesion: Sesion;
  readonly #instantanea: boolean;
  readonly #oyentes = new Set<() => void>();
  #pendientes: Pendiente[] = [];
  #actual: Pendiente | null = null;
  #cambiado = false;
  #lote = 0;
  #reloj: ReturnType<typeof setTimeout> | null = null;
  #baja: (() => void) | null = null;
  #final: EstadoReinos | null;
  #contador: number | undefined;
  #ultimo: GameEvent | undefined;
  #foto: FotoCola;

  constructor(sesion: Sesion, instantanea = false) {
    this.#sesion = sesion;
    this.#instantanea = instantanea;
    this.#final = this.#leer();
    this.#marcar(sesion.eventos());
    this.#foto = {
      version: 0,
      tablero: this.#final,
      suceso: null,
      clave: 0,
      ocupada: false,
      cambiado: false,
    };
  }

  readonly foto = (): FotoCola => this.#foto;

  readonly suscribir = (cb: () => void): (() => void) => {
    this.#oyentes.add(cb);
    this.#baja ??= this.#sesion.suscribir(() => this.#recibir());
    return () => {
      this.#oyentes.delete(cb);
      if (this.#oyentes.size > 0) return;
      this.#baja?.();
      this.#baja = null;
      // Nadie mira: lo que quedaba por contar se da por visto.
      if (this.#reloj) clearTimeout(this.#reloj);
      this.#reloj = null;
      this.#pendientes = [];
      this.#actual = null;
      this.#final = this.#leer();
      this.#marcar(this.#sesion.eventos());
      this.#foto = { ...this.#foto, tablero: this.#final, suceso: null, ocupada: false };
    };
  };

  /** Termina ya lo que se está viendo y pasa a lo siguiente. */
  readonly saltar = (): void => {
    if (this.#actual === null) return;
    if (this.#reloj) clearTimeout(this.#reloj);
    this.#terminar();
  };

  /** Detiene lo que se está viendo, para explicarlo; `reanudar` lo cuenta desde el principio. */
  readonly pausar = (): void => {
    if (this.#reloj) clearTimeout(this.#reloj);
    this.#reloj = null;
  };
  readonly reanudar = (): void => {
    if (this.#actual !== null && this.#reloj === null) this.#programar(this.#actual.suceso);
  };

  #programar(suceso: SucesoReinos): void {
    const ms = dur(duracionSuceso(suceso));
    const parte = CAMBIA_EN[suceso.tipo] ?? 0.3;
    this.#reloj = setTimeout(() => this.#cambiar(ms * (1 - parte)), ms * parte);
  }

  #leer(): EstadoReinos | null {
    return this.#sesion.vista("").publico.reinos ?? null;
  }

  #marcar(eventos: GameEvent[]): void {
    this.#contador = this.#sesion.contadorEventos?.();
    this.#ultimo = eventos.at(-1);
  }

  /** Los eventos que aún no se habían visto (tras reconectar, ninguno: se salta al estado actual). */
  #nuevos(): GameEvent[] {
    const eventos = this.#sesion.eventos();
    const contador = this.#sesion.contadorEventos?.();
    let nuevos: GameEvent[];
    if (contador !== undefined) {
      const n = contador - (this.#contador ?? contador);
      nuevos = n > 0 ? eventos.slice(-n) : [];
    } else if (this.#ultimo === undefined) nuevos = eventos;
    else nuevos = eventos.slice(eventos.lastIndexOf(this.#ultimo) + 1);
    this.#marcar(eventos);
    return nuevos;
  }

  #recibir(): void {
    const antes = this.#final;
    this.#final = this.#leer();
    const final = this.#final;
    const sucesos = this.#nuevos().flatMap((e) => (e.type === "REINOS" ? [e.suceso] : []));
    if (final && antes && !this.#instantanea && sucesos.length > 0) {
      const lote = ++this.#lote;
      for (const suceso of sucesos) this.#pendientes.push({ suceso, final, lote });
      if (this.#actual === null) {
        this.#foto = { ...this.#foto, tablero: antes };
        this.#siguiente();
        return;
      }
    }
    this.#publicar({});
  }

  #publicar(cambio: Partial<FotoCola>): void {
    const ocupada = this.#actual !== null;
    this.#foto = {
      ...this.#foto,
      ...cambio,
      version: this.#foto.version + 1,
      ocupada,
      cambiado: ocupada && this.#cambiado,
      ...(ocupada ? {} : { suceso: null, tablero: this.#final }),
    };
    for (const f of [...this.#oyentes]) f();
  }

  #aplicar(p: Pendiente): EstadoReinos | null {
    const t = this.#foto.tablero;
    return t ? avanzarReinos(t, p.suceso, p.final) : p.final;
  }

  #siguiente(): void {
    for (;;) {
      const p = this.#pendientes.shift() ?? null;
      this.#actual = p;
      if (p === null) return this.#publicar({});
      const ms = dur(duracionSuceso(p.suceso));
      // Muy atrasados (la pestaña estuvo dormida, o llegaron varias jugadas juntas): se salta lo viejo.
      if (ms === 0 || p.lote < this.#lote - 2) {
        this.#foto = { ...this.#foto, tablero: this.#aplicar(p) };
        continue;
      }
      this.#cambiado = false;
      this.#programar(p.suceso);
      return this.#publicar({ suceso: p.suceso, clave: this.#foto.clave + 1 });
    }
  }

  #cambiar(resto: number): void {
    const p = this.#actual;
    if (p === null) return;
    this.#cambiado = true;
    if (resto <= 0) return this.#terminar();
    this.#reloj = setTimeout(() => this.#terminar(), resto);
    this.#publicar({ tablero: this.#aplicar(p) });
  }

  #terminar(): void {
    const p = this.#actual;
    if (p && !this.#cambiado) this.#foto = { ...this.#foto, tablero: this.#aplicar(p) };
    this.#actual = null;
    this.#siguiente();
  }
}
