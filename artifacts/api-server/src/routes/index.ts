import productListingRouter from './product-listing';
import { Router, type IRouter } from "express";
import healthRouter from "./health";
import productLinksRouter from "./product-links";
import productCatalogRouter from "./product-catalog";
import pinLinksRouter from "./pin-links";
import productReportsRouter from "./product-reports";
import purchaseLinksRouter from "./purchase-links";
import adminRouter from "./admin";
import authConfigRouter from "./auth-config";

const router: IRouter = Router();

router.use(productListingRouter);
router.use(healthRouter);
router.use(authConfigRouter);
router.use(productLinksRouter);
router.use(productCatalogRouter);
router.use(pinLinksRouter);
router.use(productReportsRouter);
router.use(purchaseLinksRouter);
router.use(adminRouter);

export default router;
