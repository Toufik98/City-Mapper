# Frontend

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.0.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

With Node 25 or later, its built-in `localStorage` hides the one of the test browser. Run
`NODE_OPTIONS=--no-experimental-webstorage npm test` instead.

## Running end-to-end tests

The tests in `e2e/specs` drive a real browser at 360, 768 and 1440 px, against the real engine.
Start the backend on port 8080, then run:

```bash
npx playwright install chromium
npm run e2e -- --project=phone --project=tablet --project=desktop
```

To test a site that is already running, under its public path, give its address with a final slash:

```bash
E2E_BASE_URL=http://127.0.0.1:18400/projects/city-mapper/ npm run e2e
```

## Addresses

`/route/:fromId/:toId` shows a journey; the ids are platforms of `data/s.csv`, any platform of a
station will do. `?algo=a_star` or `?algo=dijkstra` names the algorithm; the page always writes it,
and falls back to A* without it. The page reads everything from this address, so reloading, going
back and sharing give the same journey.

## Watching the engine search

A journey offers to replay how Dijkstra, then A*, found it. The platforms, their order and their
number come from `/api/route/exploration`, asked for on demand; the browser computes none of it.
The pace of the animation is fixed (`exploration.service.ts`) and says nothing of the speed of the
engine. With reduced motion there is no animation: the whole search is shown, and can be gone
through step by step.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
