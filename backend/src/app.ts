import express, { type Express } from "express";
import helmet from "helmet";
import type { Pool } from "pg";

import type { AppConfig } from "./config/env.js";
import {
  createErrorHandler,
  createCorsMiddleware,
  createDatabaseRateLimiter,
  createRequestContext,
  notFoundHandler,
} from "./http/middleware.js";
import type { Logger } from "./observability/logger.js";
import { createHealthRouter } from "./modules/health.routes.js";
import { createCatalogRouter } from "./modules/catalog.routes.js";
import { createCartRouter } from "./modules/cart/cart.routes.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import type { OtpDelivery } from "./modules/auth/auth.service.js";
import { createAdminAuthRouter } from "./modules/admin/admin.routes.js";
import { createAdminTeamRouter } from "./modules/admin/team.routes.js";
import { createCheckoutRouter } from "./modules/checkout/checkout.routes.js";
import { createAdminSettingsRouter } from "./modules/admin/settings.routes.js";
import { createAdminCouponsRouter } from "./modules/admin/coupons.routes.js";
import { createAdminCustomersRouter } from "./modules/admin/customers.routes.js";
import { createCustomerReviewsRouter, createPublicReviewsRouter, createAdminReviewsRouter } from "./modules/reviews/reviews.routes.js";
import { createPublicNewsletterRouter, createAdminNewsletterRouter, type NewsletterDelivery } from "./modules/newsletter/newsletter.routes.js";
import { createAdminContentRouter, createPublicContentRouter } from "./modules/admin/content.routes.js";
import { createAdminStoreSettingsRouter, createPublicStoreSettingsRouter } from "./modules/admin/store-settings.routes.js";
import { createAdminAnalyticsRouter } from "./modules/admin/analytics.routes.js";
import { createAdminOrdersRouter } from "./modules/admin/orders.routes.js";
import { createAdminCatalogRouter, createAdminInventoryRouter } from "./modules/admin/catalog.routes.js";
import { createS3MediaStorage, type MediaStorage } from "./modules/admin/media-storage.js";
import { createCustomerAddressRouter } from "./modules/account/address.routes.js";
import { createCustomerOrderRouter } from "./modules/account/orders.routes.js";

export function createApp(dependencies: {
  config: AppConfig;
  database: Pick<Pool, "query" | "connect">;
  logger: Logger;
  otpDelivery?: OtpDelivery;
  newsletterDelivery?: NewsletterDelivery;
  mediaStorage?: MediaStorage;
}): Express {
  const { config, database, logger, otpDelivery, newsletterDelivery } = dependencies;
  const mediaStorage = dependencies.mediaStorage ?? createS3MediaStorage(config);
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", config.TRUST_PROXY_HOPS);
  app.use(createRequestContext(logger));
  app.use(helmet());
  app.use(createCorsMiddleware(config));

  // Liveness deliberately does not depend on PostgreSQL.
  app.use("/health", createHealthRouter(database));

  app.use("/api/v1", createDatabaseRateLimiter(database, config));
  app.use(express.json({ limit: "32kb", strict: true }));

  app.get("/api/v1", (_request, response) => {
    response.json({
      data: {
        service: "naseer-perfumes-api",
        version: "1",
        endpoints: {
          health: "/health/live",
          readiness: "/health/ready",
          categories: "/api/v1/categories",
          products: "/api/v1/products",
          cart: "/api/v1/cart",
          auth: "/api/v1/auth",
          account: "/api/v1/account",
          adminAuth: "/api/v1/admin/auth",
          adminTeam: "/api/v1/admin/team",
          adminSettings: "/api/v1/admin/settings",
          adminOrders: "/api/v1/admin/orders",
          adminCatalog: "/api/v1/admin/catalog",
          adminInventory: "/api/v1/admin/inventory",
          adminCoupons: "/api/v1/admin/coupons",
          adminCustomers: "/api/v1/admin/customers",
          adminReviews: "/api/v1/admin/reviews",
          adminNewsletter: "/api/v1/admin/newsletter",
          adminContent: "/api/v1/admin/content",
          adminAnalytics: "/api/v1/admin/analytics",
          storeSettings: "/api/v1/store/settings",
          newsletter: "/api/v1/newsletter",
          orders: "/api/v1/orders",
        },
      },
    });
  });

  app.use("/api/v1/auth", createAuthRouter(database, config, otpDelivery));
  app.use("/api/v1/account", createCustomerAddressRouter(database, config));
  app.use("/api/v1/account/orders", createCustomerOrderRouter(database, config));
  app.use("/api/v1/account/reviews", createCustomerReviewsRouter(database, config));
  app.use("/api/v1/admin/auth", createAdminAuthRouter(database, config));
  app.use("/api/v1/admin/settings", createAdminSettingsRouter(database, config));
  app.use("/api/v1/admin/settings", createAdminStoreSettingsRouter(database, config));
  app.use("/api/v1/admin/coupons", createAdminCouponsRouter(database, config));
  app.use("/api/v1/admin/customers", createAdminCustomersRouter(database, config));
  app.use("/api/v1/admin/reviews", createAdminReviewsRouter(database, config));
  app.use("/api/v1/admin/newsletter", createAdminNewsletterRouter(database, config));
  app.use("/api/v1/admin/content", createAdminContentRouter(database, config));
  app.use("/api/v1/admin/analytics", createAdminAnalyticsRouter(database, config));
  app.use("/api/v1/admin/orders", createAdminOrdersRouter(database, config));
  app.use("/api/v1/admin/catalog", createAdminCatalogRouter(database, config, mediaStorage));
  app.use("/api/v1/admin/inventory", createAdminInventoryRouter(database, config));
  app.use("/api/v1/admin/team", createAdminTeamRouter(database, config));
  app.use("/api/v1/newsletter", createPublicNewsletterRouter(database, config, newsletterDelivery));
  app.use("/api/v1/content", createPublicContentRouter(database));
  app.use("/api/v1/store/settings", createPublicStoreSettingsRouter(database));
  app.use("/api/v1/products", createPublicReviewsRouter(database));
  app.use("/api/v1/cart", createCartRouter(database));
  app.use("/api/v1/orders", createCheckoutRouter(database, config));
  app.use("/api/v1", createCatalogRouter(database));
  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}
