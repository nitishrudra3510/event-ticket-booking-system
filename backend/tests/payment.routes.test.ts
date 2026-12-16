import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { createPaymentRouter } from "../src/payments/payment.routes";

describe("payment admin routes", () => {
  const jwtSecret = "test-jwt-secret-with-at-least-32-bytes";
  const adminToken = jwt.sign(
    { role: "ADMIN" },
    jwtSecret,
    { subject: "admin-user" }
  );
  const userToken = jwt.sign(
    { role: "USER" },
    jwtSecret,
    { subject: "regular-user" }
  );
  const paymentId = "d9428888-122b-4a2e-8b12-7e8f4e3a9c10";

  function createApp(service: {
    listRefundsForAdmin: jest.Mock;
    refundPayment: jest.Mock;
    reconcileRefund?: jest.Mock;
  }) {
    const app = express();
    app.use("/api/payments", createPaymentRouter(service as never, jwtSecret));
    return app;
  }

  it("allows admins to list refund requests requiring attention", async () => {
    const refunds = [{ paymentId, status: "REFUND_REQUIRED" }];
    const service = {
      listRefundsForAdmin: jest.fn().mockResolvedValue(refunds),
      refundPayment: jest.fn()
    };

    await request(createApp(service))
      .get("/api/payments/refunds/required")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200, { data: { refunds } });
    expect(service.listRefundsForAdmin).toHaveBeenCalledTimes(1);
  });

  it("does not allow regular users to list or issue refunds", async () => {
    const service = {
      listRefundsForAdmin: jest.fn(),
      refundPayment: jest.fn()
    };

    await request(createApp(service))
      .get("/api/payments/refunds/required")
      .set("Authorization", `Bearer ${userToken}`)
      .expect(403);
    await request(createApp(service))
      .post(`/api/payments/${paymentId}/refund`)
      .set("Authorization", `Bearer ${userToken}`)
      .expect(403);

    expect(service.listRefundsForAdmin).not.toHaveBeenCalled();
    expect(service.refundPayment).not.toHaveBeenCalled();
  });

  it("allows admins to reconcile a pending refund but denies regular users", async () => {
    const reconciled = {
      paymentId,
      status: "REFUND_PENDING",
      providerRefundId: "rfnd_test"
    };
    const service = {
      listRefundsForAdmin: jest.fn(),
      refundPayment: jest.fn(),
      reconcileRefund: jest.fn().mockResolvedValue(reconciled)
    };

    await request(createApp(service))
      .post(`/api/payments/${paymentId}/refund/reconcile`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200, { data: reconciled });
    expect(service.reconcileRefund).toHaveBeenCalledWith(paymentId);

    await request(createApp(service))
      .post(`/api/payments/${paymentId}/refund/reconcile`)
      .set("Authorization", `Bearer ${userToken}`)
      .expect(403);
  });

  it("rejects malformed payment identifiers before refund processing", async () => {
    const service = {
      listRefundsForAdmin: jest.fn(),
      refundPayment: jest.fn()
    };

    await request(createApp(service))
      .post("/api/payments/not-a-uuid/refund")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(404);
    expect(service.refundPayment).not.toHaveBeenCalled();
  });
});
