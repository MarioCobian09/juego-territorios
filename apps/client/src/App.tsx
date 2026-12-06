import { cargarMapa } from "./mapa/datos";

const mapa = cargarMapa("prueba");

export function App() {
  return (
    <main className="app">
      <h1>Territorios</h1>
      <p>
        Mapa cargado: <strong>{mapa.name}</strong> ({mapa.territories.length} territorios)
      </p>
    </main>
  );
}
