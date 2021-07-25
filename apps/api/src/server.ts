import http from "http";

import { createApp } from "./app";

const port = Number(process.env.PORT ?? 3001);
const app = createApp();
const server = http.createServer(app);

server.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(
    `[api] Serveur Express démarré sur http://localhost:${port} (${process.env.NODE_ENV ?? "development"})`
  );
});
