import { useState } from "react";

const CLAVE = "territorios:guia-vista";

/** ¿Ya vio la guía de primera vez este navegador? Sin almacenamiento, se muestra cada vez. */
export function guiaVista(): boolean {
  try {
    return localStorage.getItem(CLAVE) === "1";
  } catch {
    return false;
  }
}

function marcarGuiaVista(): void {
  try {
    localStorage.setItem(CLAVE, "1");
  } catch {
    /* sin almacenamiento: se mostrará de nuevo */
  }
}

const PASOS: readonly { titulo: string; texto: string }[] = [
  {
    titulo: "Bienvenido a Bastión",
    texto:
      "Conquista territorios hasta cumplir el objetivo de la partida: dominar el mapa, una misión secreta, los cuarteles rivales o tener más territorios al final de las rondas.",
  },
  {
    titulo: "Al empezar",
    texto:
      "Según las reglas, los territorios se reparten al azar o cada quien elige los suyos. Después colocas tus ejércitos: toca un territorio tuyo para sumar uno, con − quitas, y con ✓ confirmas.",
  },
  {
    titulo: "Tu turno, en tres pasos",
    texto:
      "1) Refuerzos: coloca los ejércitos nuevos. 2) Ataque: toca un territorio tuyo y luego un vecino enemigo; los dados deciden. 3) Mover: pasa tropas entre tus territorios y termina el turno con el botón de siguiente fase.",
  },
  {
    titulo: "Bonos y cartas",
    texto:
      "Si controlas todos los territorios de una zona al empezar tu turno, recibes su bono (las placas «+N» del mapa y el botón 🏅). Conquistar un territorio en tu turno te da una carta; tres iguales o distintas se canjean por ejércitos (🃏).",
  },
  {
    titulo: "Botones del mapa",
    texto:
      "👥 jugadores y turno · 🏅 bonos por zona · 🃏 tus cartas · 🎯 tu misión (si hay) · 💬 chat de la sala. Con dos dedos acercas el mapa; ⌂ lo encuadra entero.",
  },
  {
    titulo: "Si te sales",
    texto:
      "En una partida en línea puedes cerrar la pestaña o perder la señal: al volver a abrir el juego aparece «Volver a la sala» en el inicio y entras con tu mismo lugar. Si tardas, los demás votan si un bot juega por ti o se saltan tus turnos hasta que regreses.",
  },
];

/** Guía de primera vez (también se abre desde «Cómo se juega»). */
export function GuiaInicial({ alCerrar }: { alCerrar(): void }) {
  const [paso, setPaso] = useState(0);
  const ultimo = paso === PASOS.length - 1;
  const actual = PASOS[paso] as (typeof PASOS)[number];
  function cerrar() {
    marcarGuiaVista();
    alCerrar();
  }
  return (
    <section className="aviso guia" role="dialog" aria-labelledby="titulo-guia">
      <p className="detalle">
        Paso {paso + 1} de {PASOS.length}
      </p>
      <h2 id="titulo-guia">{actual.titulo}</h2>
      <p>{actual.texto}</p>
      <div className="acciones-fila">
        {paso > 0 && (
          <button type="button" className="boton" onClick={() => setPaso(paso - 1)}>
            Anterior
          </button>
        )}
        {ultimo ? (
          <button type="button" className="boton primario" autoFocus onClick={cerrar}>
            Entendido
          </button>
        ) : (
          <>
            <button
              type="button"
              className="boton primario"
              autoFocus
              onClick={() => setPaso(paso + 1)}
            >
              Siguiente
            </button>
            <button type="button" className="boton" onClick={cerrar}>
              Saltar guía
            </button>
          </>
        )}
      </div>
    </section>
  );
}
