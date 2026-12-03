import { fileURLToPath } from "node:url";
import { svelte, vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Le plugin Svelte est nécessaire pour compiler les composants `.svelte`
  // testés en SSR (`render()` de `svelte/server`) : le projet SvelteKit fournit
  // ce plugin via `vite.config.ts`, que Vitest ne lit pas.
  plugins: [
    svelte({
      preprocess: vitePreprocess(),
      // Le prébundle des bibliothèques Svelte passe par l'optimiseur de
      // dépendances (rolldown, Vite 8), qui échoue sur `node:module` dans
      // l'environnement de test ; les tests n'en ont pas besoin.
      prebundleSvelteLibraries: false,
    }),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // 390 fichiers de test tournent en parallèle : sous charge, un test qui
    // lance un processus externe peut dépasser les 5 s par défaut. Ce délai
    // évite les échecs aléatoires sans masquer une vraie régression.
    testTimeout: 20_000,
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    // Ne jamais ramasser .next/standalone : sinon chaque test tourne deux fois.
    exclude: ["node_modules", ".next", "coverage", "e2e"],
    // L'optimiseur de dépendances (rolldown, Vite 8) échoue sur
    // `node:module` avec le provider de couverture installé ; les tests
    // n'en ont pas besoin.
    deps: { optimizer: { ssr: { enabled: false }, client: { enabled: false } } },
    coverage: {
      provider: "v8",
      // SC-013 (spec 006, FR-030) : périmètre mesuré = domaine + application.
      include: ["src/domain/**", "src/application/**"],
      reporter: ["text-summary", "json-summary"],
      // Seuil appliqué en CI (FR-030) : 100 % exigé sur le périmètre mesuré
      // (domaine + application). Un pourcentage manquant fait échouer la CI :
      // une fonction d'erreur non testée est une promesse non tenue.
      thresholds: {
        lines: 100,
        functions: 100,
        statements: 100,
        branches: 100,
      },
    },
  },
});
