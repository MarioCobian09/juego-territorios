// API HTTP del servidor (Express): crear una sala y resolver su código al `roomId` de Colyseus.
// Nada de esto revela más que lo público de una sala (SPEC-ARQ-001 §7).
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import type { GameEvent } from "@territorios/shared";
import { esCodigoValido } from "../rooms/codigo";
import { relojReal, type Reloj } from "../rooms/reloj";
import type { ResumenSala } from "../rooms/tipos";
import { cabecerasDeSeguridad, montarEstaticos } from "./estaticos";
import { LIMITE_CONSULTA, limitePorIp, type OpcionesLimiteHttp } from "./limiteHttp";

/** Lo que la API necesita del gestor de salas. */
export interface GestorSalas {
  /** Salas activas (incluidas las que se están creando). */
  total(): number;
  /** Máximo de salas activas. */
  readonly maximo: number;
  /** Crea una sala en LOBBY y devuelve su código. */
  crear(): Promise<{ codigo: string }>;
  /** Resumen público de la sala, o null si no existe. */
  consultar(
    codigo: string,
  ): (ResumenSala & { roomId: string }) | null | Promise<(ResumenSala & { roomId: string }) | null>;
  /** Eventos públicos de una partida terminada, o null. */
  cronica?(codigo: string, token?: string): Promise<GameEvent[] | null>;
}

/** Cuerpo de `GET /api/salas/:codigo`. */
export type RespuestaSala = ResumenSala & { roomId: string };

export interface OpcionesApp {
  /** Reloj del límite de tasa (las pruebas inyectan uno falso). */
  reloj?: Reloj;
  /** Límite de altas de sala por IP; por defecto D13 (10 cada 10 minutos). */
  limiteCreacion?: OpcionesLimiteHttp;
  /** Límite por IP de `GET /api/salas/:codigo`; por defecto 60 por minuto (el de `/matchmake`, en `limiteMatchmake`). */
  limiteConsulta?: OpcionesLimiteHttp;
  /**
   * Saltos de proxy de confianza (`trust proxy`): con N, la IP del cliente se lee de
   * `X-Forwarded-For` saltando los N últimos saltos; con 0 (por defecto) el encabezado se ignora y
   * cuenta la IP del socket. Tras el túnel de Cloudflare es 1 (ver despliegue.md §2.2).
   */
  trustProxy?: number;
  /** Carpeta del cliente compilado (`apps/client/dist`); si falta, solo se sirve la API. */
  carpetaCliente?: string;
  /** `PUBLIC_URL` para el enlace de invitación del lobby. */
  publicUrl?: string;
}

export function crearApp(gestor: GestorSalas, opciones: OpcionesApp = {}): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", opciones.trustProxy ?? 0);
  app.use(cabecerasDeSeguridad);
  const reloj = opciones.reloj ?? relojReal;
  const limite = limitePorIp(reloj, opciones.limiteCreacion);
  // Otro cubo: adivinar códigos o inundar el emparejamiento no gasta el cupo de altas ni al revés.
  const limiteConsulta = limitePorIp(reloj, opciones.limiteConsulta ?? LIMITE_CONSULTA);
  const frenarConsultas = (req: Request, res: Response, next: NextFunction): void => {
    const espera = limiteConsulta.intentar(req.ip ?? req.socket.remoteAddress ?? "desconocida");
    if (espera === null) {
      next();
      return;
    }
    res.set("Retry-After", String(Math.ceil(espera / 1000)));
    res.status(429).json({ error: "Demasiadas consultas desde tu red. Espera un poco." });
  };

  app.post("/api/salas", (req: Request, res: Response, next: NextFunction) => {
    const espera = limite.intentar(req.ip ?? req.socket.remoteAddress ?? "desconocida");
    if (espera !== null) {
      res.set("Retry-After", String(Math.ceil(espera / 1000)));
      res.status(429).json({ error: "Demasiadas salas creadas desde tu red. Espera un poco." });
      return;
    }
    if (gestor.total() >= gestor.maximo) {
      res.status(503).json({ error: "Hay demasiadas salas activas. Inténtalo más tarde." });
      return;
    }
    gestor.crear().then(({ codigo }) => res.status(201).json({ codigo }), next);
  });

  app.get("/api/salas/:codigo", frenarConsultas, async (req: Request, res: Response) => {
    const codigo = String(req.params["codigo"] ?? "").toUpperCase();
    const sala = esCodigoValido(codigo) ? await gestor.consultar(codigo) : null;
    if (!sala) {
      res.status(404).json({ error: "Sala no encontrada" });
      return;
    }
    const cuerpo: RespuestaSala = {
      roomId: sala.roomId,
      fase: sala.fase,
      jugadores: sala.jugadores,
      maxPlayers: sala.maxPlayers,
      admiteEspectadores: sala.admiteEspectadores,
    };
    res.json(cuerpo);
  });

  // Estadísticas y repetición: solo eventos públicos. Terminada, con el código basta; en curso hace
  // falta el token de un asiento (cabecera, nunca en la dirección).
  app.get(
    "/api/salas/:codigo/cronica",
    frenarConsultas,
    async (req: Request, res: Response) => {
      const codigo = String(req.params["codigo"] ?? "").toUpperCase();
      const token = req.get("x-asiento");
      const eventos = esCodigoValido(codigo)
        ? ((await gestor.cronica?.(codigo, token)) ?? null)
        : null;
      if (eventos === null) res.status(404).json({ error: "Partida no encontrada o sin terminar" });
      else res.json({ eventos });
    },
  );

  // Cualquier otra ruta de la API: 404 sin detalles.
  app.use("/api", (_req: Request, res: Response) => {
    res.status(404).json({ error: "No encontrado" });
  });

  // El cliente compilado va después de la API: lo desconocido sin extensión cae en `index.html`.
  if (opciones.carpetaCliente) {
    montarEstaticos(app, opciones.carpetaCliente, { publicUrl: opciones.publicUrl });
  }

  // Errores inesperados: nunca se filtra el detalle al cliente.
  // Express reconoce un manejador de errores por sus 4 parámetros: `_next` debe estar.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error("[http] error no controlado", err);
    res.status(500).json({ error: "Error interno del servidor" });
  });

  return app;
}
