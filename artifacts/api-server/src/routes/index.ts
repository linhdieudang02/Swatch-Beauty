import { Router, type IRouter } from "express";
import healthRouter from "./health";
import productLinksRouter from "./product-links";

const router: IRouter = Router();

router.use(healthRouter);
router.use(productLinksRouter);

export default router;
