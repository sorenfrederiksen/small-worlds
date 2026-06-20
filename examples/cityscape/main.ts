import { World } from "../../src/index";
import { createCityscape } from "./world.config";
import { createOverheadCityscape } from "./world.topdown.config";

// Pick a scene from the URL: ?view=topdown shows the overhead (Zelda-style)
// variant; anything else shows the side-on (Mario-style) platformer.
const view =
  new URLSearchParams(location.search).get("view") === "topdown"
    ? "topdown"
    : "sideon";
const config =
  view === "topdown" ? createOverheadCityscape() : createCityscape();

const container = document.getElementById("app")!;
const world = new World(config, { container, interactive: true });
world.start();

// Reflect the active view in the page so the toggle links can show it.
document.body.dataset.view = view;

// Hot-module cleanup so the dev server doesn't leak WebGL contexts.
if (import.meta.hot) {
  import.meta.hot.dispose(() => world.dispose());
}
