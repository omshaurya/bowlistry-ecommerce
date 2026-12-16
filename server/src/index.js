import { app, connect, work, log } from "./app.js";
import { env } from "./config.js";
import { mongoose } from "./models.js";
await connect();
const server = app.listen(env.PORT, () =>
  log.info({ port: env.PORT }, "Bowlistry API ready"),
);
const timer = setInterval(work, 5000);
timer.unref();
for (const sig of ["SIGTERM", "SIGINT"])
  process.on(sig, () => {
    clearInterval(timer);
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
  });
