import express, { type Express } from "express";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth";
import { requireAuthMigration, sessionMiddleware } from "./middlewares/auth";
import { emailDeliveryScope } from "./lib/auth-email";

const app: Express = express();
app.set('trust proxy', 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
// Better Auth must receive the original stream, before express.json().
const handleAuth = toNodeHandler(auth);
app.all('/api/auth/*splat', requireAuthMigration, (req, res) =>
  emailDeliveryScope.run({ failed: false }, () => handleAuth(req, res)));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/api', sessionMiddleware);

app.use("/api", router);

export default app;
