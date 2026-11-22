import productListingRouter from './product-listing';
import { Router, type IRouter } from "express";
import entriesRouter from './entries';
import healthRouter from "./health";
import productLinksRouter from "./product-links";
import productCatalogRouter from "./product-catalog";
import pinLinksRouter from "./pin-links";
import productReportsRouter from "./product-reports";
import reviewsRouter from "./reviews";
import purchaseLinksRouter from "./purchase-links";
import adminRouter from "./admin";
import memberSocialRouter from "./member-social";

const router: IRouter = Router();
router.use(entriesRouter);

router.use(productListingRouter);
router.use(healthRouter);
router.use(productLinksRouter);
router.use(productCatalogRouter);
router.use(pinLinksRouter);
router.use(productReportsRouter);
router.use(reviewsRouter);
router.use(purchaseLinksRouter);
router.use(adminRouter);
router.use(memberSocialRouter);

export default router;
