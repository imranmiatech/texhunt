import express from "express";
import adminAuth from "../middleware/adminAuth.js";
import authUser from "../middleware/auth.js";
import {
  adminVerifyBkashPayment,
  bkashCallback,
  getBkashPaymentStatus,
  initiateBkashPayment,
} from "../controllers/bkashController.js";

const bkashRouter = express.Router();

// Initiate bKash Tokenized Checkout payment
bkashRouter.post("/create", authUser, initiateBkashPayment);

// bKash redirect callback (browser redirect from bKash hosted checkout - no auth header)
bkashRouter.get("/callback", bkashCallback);

// Verify / reconcile payment status for the signed-in user
bkashRouter.post("/status", authUser, getBkashPaymentStatus);

// Live verify / reconcile a bKash payment from Admin Dashboard
bkashRouter.post("/admin/verify", adminAuth, adminVerifyBkashPayment);

export default bkashRouter;
