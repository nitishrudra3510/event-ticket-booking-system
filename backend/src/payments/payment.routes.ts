import { Router, type RequestHandler } from "express";
import { createAuthenticateToken, requireRole } from "../middleware/auth.middleware";
import { sendApiError } from "../http/api-error";
import { isValidBookingId } from "../bookings/booking.validators";
import {
  InvalidPaymentSignatureError,
  PaymentBookingError,
  PaymentConfigurationError,
  PaymentOrderCreationError,
  PaymentOrderInProgressError,
  PaymentRefundError,
  PaymentRefundInProgressError,
  PaymentService
} from "./payment.service";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function createPaymentRouter(
  service: PaymentService,
  jwtSecret: string
): Router {
  const router = Router();
  const authenticate = createAuthenticateToken(jwtSecret);

  router.post(
    "/orders/:bookingId",
    authenticate,
    (async (req, res, next) => {
      if (!req.authUser) {
        sendApiError(res, 401, "UNAUTHENTICATED", "Authentication is required");
        return;
      }
      try {
        const bookingId =
          typeof req.params.bookingId === "string"
            ? req.params.bookingId
            : "";
        if (!bookingId) {
          sendApiError(res, 400, "VALIDATION_ERROR", "Booking id is required");
          return;
        }
        const order = await service.createOrder(
          req.authUser.id,
          bookingId
        );
        res.status(201).json({ data: { order } });
      } catch (error) {
        if (error instanceof PaymentConfigurationError) {
          sendApiError(
            res,
            503,
            "PAYMENT_NOT_CONFIGURED",
            "Payment gateway is not configured"
          );
          return;
        }
        if (error instanceof PaymentBookingError) {
          sendApiError(
            res,
            409,
            "PAYMENT_BOOKING_NOT_ELIGIBLE",
            "The booking is not eligible for payment"
          );
          return;
        }
        if (error instanceof PaymentOrderInProgressError) {
          sendApiError(
            res,
            409,
            "PAYMENT_ORDER_IN_PROGRESS",
            "A payment order is already being created"
          );
          return;
        }
        if (error instanceof PaymentOrderCreationError) {
          sendApiError(
            res,
            502,
            "PAYMENT_ORDER_FAILED",
            "Payment order creation failed; the unpaid booking was cancelled"
          );
          return;
        }
        next(error);
      }
    }) as RequestHandler
  );

  router.post(
    "/verify",
    authenticate,
    (async (req, res, next) => {
      if (!req.authUser) {
        sendApiError(res, 401, "UNAUTHENTICATED", "Authentication is required");
        return;
      }
      if (
        !isRecord(req.body) ||
        typeof req.body.orderId !== "string" ||
        typeof req.body.paymentId !== "string" ||
        typeof req.body.signature !== "string"
      ) {
        sendApiError(res, 400, "VALIDATION_ERROR", "Invalid payment data");
        return;
      }
      try {
        const result = await service.verifyPayment(req.authUser.id, {
          orderId: req.body.orderId,
          paymentId: req.body.paymentId,
          signature: req.body.signature
        });
        res.status(200).json({ data: result });
      } catch (error) {
        if (error instanceof InvalidPaymentSignatureError) {
          sendApiError(
            res,
            400,
            "INVALID_PAYMENT_SIGNATURE",
            "Payment signature is invalid"
          );
          return;
        }
        if (
          error instanceof PaymentBookingError ||
          error instanceof PaymentConfigurationError
        ) {
          sendApiError(
            res,
            409,
            "PAYMENT_NOT_VERIFIED",
            "Payment could not be verified"
          );
          return;
        }
        next(error);
      }
    }) as RequestHandler
  );

  router.post(
    "/:paymentId/refund/reconcile",
    authenticate,
    requireRole("ADMIN"),
    (async (req, res, next) => {
      const paymentId =
        typeof req.params.paymentId === "string" ? req.params.paymentId : "";
      if (!isValidBookingId(paymentId)) {
        sendApiError(res, 404, "PAYMENT_NOT_FOUND", "Payment was not found");
        return;
      }
      try {
        const result = await service.reconcileRefund(paymentId);
        res.status(200).json({ data: result });
      } catch (error) {
        if (error instanceof PaymentConfigurationError) {
          sendApiError(res, 503, "PAYMENT_NOT_CONFIGURED", "Payment gateway is not configured");
          return;
        }
        if (error instanceof PaymentRefundInProgressError) {
          sendApiError(res, 409, "REFUND_IN_PROGRESS", "The provider refund outcome could not be confirmed");
          return;
        }
        if (error instanceof PaymentRefundError) {
          sendApiError(res, 409, "REFUND_NOT_ELIGIBLE", "The payment could not be reconciled");
          return;
        }
        next(error);
      }
    }) as RequestHandler
  );

  router.post(
    "/:paymentId/refund",
    authenticate,
    requireRole("ADMIN"),
    (async (req, res, next) => {
      const paymentId =
        typeof req.params.paymentId === "string" ? req.params.paymentId : "";
      if (!isValidBookingId(paymentId)) {
        sendApiError(res, 404, "PAYMENT_NOT_FOUND", "Payment was not found");
        return;
      }
      try {
        const result = await service.refundPayment(paymentId);
        res
          .status(result.status === "REFUNDED" ? 200 : 202)
          .json({ data: result });
      } catch (error) {
        if (error instanceof PaymentConfigurationError) {
          sendApiError(
            res,
            503,
            "PAYMENT_NOT_CONFIGURED",
            "Payment gateway is not configured"
          );
          return;
        }
        if (error instanceof PaymentRefundInProgressError) {
          sendApiError(
            res,
            409,
            "REFUND_IN_PROGRESS",
            "Refund status is pending provider confirmation"
          );
          return;
        }
        if (error instanceof PaymentRefundError) {
          sendApiError(
            res,
            409,
            "REFUND_NOT_ELIGIBLE",
            "The payment could not be refunded"
          );
          return;
        }
        next(error);
      }
    }) as RequestHandler
  );

  router.get(
    "/refunds/required",
    authenticate,
    requireRole("ADMIN"),
    (async (_req, res, next) => {
      try {
        const refunds = await service.listRefundsForAdmin();
        res.status(200).json({ data: { refunds } });
      } catch (error) {
        next(error);
      }
    }) as RequestHandler
  );

  return router;
}

export function createPaymentWebhookRouter(
  service: PaymentService
): Router {
  const router = Router();
  router.post("/", (async (req, res, next) => {
    const signature = req.get("x-razorpay-signature");
    if (
      typeof signature !== "string" ||
      !Buffer.isBuffer(req.body)
    ) {
      sendApiError(res, 400, "INVALID_WEBHOOK", "Invalid webhook request");
      return;
    }
    try {
      const result = await service.processWebhook(req.body, signature);
      res.status(200).json({ data: result });
    } catch (error) {
      if (
        error instanceof InvalidPaymentSignatureError ||
        error instanceof PaymentConfigurationError
      ) {
        sendApiError(
          res,
          400,
          "INVALID_WEBHOOK",
          "Webhook signature or configuration is invalid"
        );
        return;
      }
      next(error);
    }
  }) as RequestHandler);
  return router;
}
