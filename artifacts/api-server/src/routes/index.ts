import { Router, type IRouter } from "express";
import healthRouter from "./health";
import productLinksRouter from "./product-links";
import productCatalogRouter from "./product-catalog";
import pinLinksRouter from "./pin-links";
import productReportsRouter from "./product-reports";

const router: IRouter = Router();

router.use(healthRouter);
router.use(productLinksRouter);
router.use(productCatalogRouter);
router.use(pinLinksRouter);
router.use(productReportsRouter);

export default router;
