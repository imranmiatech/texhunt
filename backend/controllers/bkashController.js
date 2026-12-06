import mongoose from "mongoose";
import orderModel from "../models/orderModel.js";
import productModel from "../models/productModel.js";
import userModel from "../models/userModel.js";
import {
  createBkashPayment,
  executeBkashPayment,
  queryBkashPayment,
} from "../services/bkashService.js";

const DELIVERY_FEE = 120;

const getFrontendBaseUrl = () => {
  return (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "");
};

const getBackendBaseUrl = (req) => {
  if (process.env.BACKEND_URL) {
    return process.env.BACKEND_URL.trim().replace(/\/+$/, "");
  }
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "http";
  const host = req.headers["x-forwarded-host"] || req.get("host");
  return `${proto}://${host}`.replace(/\/+$/, "");
};

const calculateOrderAmount = async (items) => {
  const validObjectIds = items
    .map((item) => item?._id)
    .filter((id) => id && mongoose.Types.ObjectId.isValid(String(id)));

  const dbProducts =
    validObjectIds.length > 0
      ? await productModel.find({ _id: { $in: validObjectIds } }).lean()
      : [];

  const priceById = new Map(dbProducts.map((p) => [String(p._id), Number(p.price)]));

  let subtotal = 0;
  for (const item of items) {
    const qty = Number(item?.quantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      throw new Error("Invalid item quantity in order");
    }

    const dbPrice = item?._id ? priceById.get(String(item._id)) : undefined;
    const unitPrice = dbPrice !== undefined ? dbPrice : Number(item?.price);

    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw new Error("Invalid item price in order");
    }

    subtotal += unitPrice * qty;
  }

  return Math.round((subtotal + DELIVERY_FEE) * 100) / 100;
};

const isCompletedBkashResponse = (data) => {
  return (
    data?.statusCode === "0000" &&
    data?.transactionStatus === "Completed" &&
    Boolean(data?.trxID)
  );
};

// POST /api/bkash/create (authUser)
const initiateBkashPayment = async (req, res) => {
  let createdOrder = null;

  try {
    const userId = req.userId || req.body.userId;
    const { items, address } = req.body;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized access" });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "Order items are required" });
    }

    if (!address || typeof address !== "object") {
      return res.status(400).json({ success: false, message: "Delivery address is required" });
    }

    const totalAmount = await calculateOrderAmount(items);
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      return res.status(400).json({ success: false, message: "Invalid order total" });
    }

    const tempOrder = new orderModel({
      userId,
      items,
      amount: totalAmount,
      address,
      paymentMethod: "bKash",
      payment: false,
      paymentStatus: "Pending",
      status: "Pending Payment",
      date: Date.now(),
    });

    const merchantInvoiceNumber = `TH-${String(tempOrder._id).slice(-8)}-${Date.now()
      .toString()
      .slice(-5)}`;
    tempOrder.merchantInvoiceNumber = merchantInvoiceNumber;

    createdOrder = await tempOrder.save();

    const callbackURL = `${getBackendBaseUrl(req)}/api/bkash/callback`;
    const bkashResponse = await createBkashPayment({
      amount: totalAmount,
      payerReference: address.phone || userId,
      callbackURL,
      merchantInvoiceNumber,
    });

    if (
      bkashResponse?.statusCode !== "0000" ||
      !bkashResponse?.bkashURL ||
      !bkashResponse?.paymentID
    ) {
      await orderModel.findByIdAndDelete(createdOrder._id);
      return res.status(400).json({
        success: false,
        message: bkashResponse?.statusMessage || "Failed to create bKash payment session",
      });
    }

    createdOrder.bkashPaymentID = bkashResponse.paymentID;
    await createdOrder.save();

    return res.json({
      success: true,
      bkashURL: bkashResponse.bkashURL,
      paymentID: bkashResponse.paymentID,
      orderId: createdOrder._id,
      merchantInvoiceNumber,
    });
  } catch (error) {
    console.error("bKash Create Payment Error:", error);
    if (createdOrder?._id && !createdOrder.bkashPaymentID) {
      await orderModel.findByIdAndDelete(createdOrder._id).catch(() => {});
    }
    return res.status(500).json({
      success: false,
      message: error.message || "Unable to initiate bKash payment",
    });
  }
};

// GET /api/bkash/callback (redirect from bKash checkout)
const bkashCallback = async (req, res) => {
  const { paymentID, status } = req.query;
  const frontendBase = getFrontendBaseUrl();

  const redirectToFrontend = (params) => {
    const query = new URLSearchParams(params).toString();
    return res.redirect(`${frontendBase}/payment/bkash?${query}`);
  };

  try {
    if (!paymentID) {
      return redirectToFrontend({
        status: "failure",
        message: "Missing bKash payment ID",
      });
    }

    const order = await orderModel.findOne({ bkashPaymentID: String(paymentID) });
    if (!order) {
      return redirectToFrontend({
        status: "failure",
        paymentID: String(paymentID),
        message: "Matching order not found",
      });
    }

    // Idempotent handling if callback URL is hit more than once after completion
    if (order.payment && order.paymentStatus === "Completed") {
      return redirectToFrontend({
        status: "success",
        orderId: String(order._id),
        trxID: order.trxID || "",
        paymentID: String(paymentID),
        amount: String(order.amount),
      });
    }

    if (status === "cancel") {
      order.payment = false;
      order.paymentStatus = "Cancelled";
      order.status = "Payment Cancelled";
      await order.save();

      return redirectToFrontend({
        status: "cancel",
        orderId: String(order._id),
        paymentID: String(paymentID),
        message: "Payment was cancelled",
      });
    }

    if (status !== "success") {
      order.payment = false;
      order.paymentStatus = "Failed";
      order.status = "Payment Failed";
      await order.save();

      return redirectToFrontend({
        status: "failure",
        orderId: String(order._id),
        paymentID: String(paymentID),
        message: "Payment failed at bKash",
      });
    }

    // Execute payment on bKash
    let executeData = await executeBkashPayment(String(paymentID));

    // Handle duplicate execution race ("2062" = already completed) by querying status
    if (executeData?.statusCode === "2062") {
      executeData = await queryBkashPayment(String(paymentID));
    }

    const completed = isCompletedBkashResponse(executeData);
    const paidAmount = Number(executeData?.amount);
    const amountMatches =
      Number.isFinite(paidAmount) && Math.abs(paidAmount - Number(order.amount)) < 0.01;

    if (completed && amountMatches) {
      order.payment = true;
      order.paymentStatus = "Completed";
      order.status = "Order Placed";
      order.trxID = executeData.trxID;
      order.customerMsisdn = executeData.customerMsisdn || "";
      order.paymentExecuteTime = executeData.paymentExecuteTime || "";
      await order.save();

      await userModel.findByIdAndUpdate(order.userId, { cartData: {} });

      return redirectToFrontend({
        status: "success",
        orderId: String(order._id),
        trxID: executeData.trxID,
        paymentID: String(paymentID),
        amount: String(order.amount),
      });
    }

    order.payment = false;
    order.paymentStatus = "Failed";
    order.status = "Payment Failed";
    await order.save();

    const reason =
      completed && !amountMatches
        ? "Paid amount did not match order total"
        : executeData?.statusMessage || "Payment execution failed";

    return redirectToFrontend({
      status: "failure",
      orderId: String(order._id),
      paymentID: String(paymentID),
      message: reason,
    });
  } catch (error) {
    console.error("bKash Callback Error:", error);
    return redirectToFrontend({
      status: "failure",
      paymentID: paymentID ? String(paymentID) : "",
      message: error.message || "An error occurred while verifying bKash payment",
    });
  }
};

// POST /api/bkash/status (authUser) - verify/reconcile payment status for an order
const getBkashPaymentStatus = async (req, res) => {
  try {
    const userId = req.userId || req.body.userId;
    const { paymentID, orderId } = req.body;

    if (!paymentID && !orderId) {
      return res.status(400).json({
        success: false,
        message: "paymentID or orderId is required",
      });
    }

    const filter = { userId };
    if (paymentID) {
      filter.bkashPaymentID = String(paymentID);
    } else if (orderId && mongoose.Types.ObjectId.isValid(String(orderId))) {
      filter._id = orderId;
    } else {
      return res.status(400).json({ success: false, message: "Invalid order reference" });
    }

    const order = await orderModel.findOne(filter);
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    // Reconcile pending bKash payment via Query Payment API if still pending
    if (
      order.paymentMethod === "bKash" &&
      !order.payment &&
      order.paymentStatus === "Pending" &&
      order.bkashPaymentID
    ) {
      try {
        const queryData = await queryBkashPayment(order.bkashPaymentID);
        const paidAmount = Number(queryData?.amount);
        const amountMatches =
          Number.isFinite(paidAmount) && Math.abs(paidAmount - Number(order.amount)) < 0.01;

        if (isCompletedBkashResponse(queryData) && amountMatches) {
          order.payment = true;
          order.paymentStatus = "Completed";
          order.status = "Order Placed";
          order.trxID = queryData.trxID;
          order.customerMsisdn = queryData.customerMsisdn || "";
          order.paymentExecuteTime = queryData.paymentExecuteTime || "";
          await order.save();
          await userModel.findByIdAndUpdate(order.userId, { cartData: {} });
        }
      } catch (queryError) {
        console.warn("bKash status reconciliation warning:", queryError.message);
      }
    }

    return res.json({
      success: true,
      order: {
        _id: order._id,
        status: order.status,
        payment: order.payment,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod,
        amount: order.amount,
        trxID: order.trxID || "",
        bkashPaymentID: order.bkashPaymentID || "",
        merchantInvoiceNumber: order.merchantInvoiceNumber || "",
        customerMsisdn: order.customerMsisdn || "",
        paymentExecuteTime: order.paymentExecuteTime || "",
        date: order.date,
      },
    });
  } catch (error) {
    console.error("bKash Status Error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/bkash/admin/verify (adminAuth) - query live bKash status and reconcile if completed
const adminVerifyBkashPayment = async (req, res) => {
  try {
    const { orderId, paymentID } = req.body;
    if (!orderId && !paymentID) {
      return res.status(400).json({
        success: false,
        message: "orderId or paymentID is required",
      });
    }

    let order = null;
    if (orderId && mongoose.Types.ObjectId.isValid(String(orderId))) {
      order = await orderModel.findById(orderId);
    } else if (paymentID) {
      order = await orderModel.findOne({ bkashPaymentID: String(paymentID) });
    }

    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    const targetPaymentID = order.bkashPaymentID || paymentID;
    if (!targetPaymentID) {
      return res.status(400).json({
        success: false,
        message: "This order has no bKash Payment ID",
      });
    }

    const queryData = await queryBkashPayment(String(targetPaymentID));
    let reconciled = false;

    const paidAmount = Number(queryData?.amount);
    const amountMatches =
      Number.isFinite(paidAmount) && Math.abs(paidAmount - Number(order.amount)) < 0.01;

    if (isCompletedBkashResponse(queryData) && amountMatches && !order.payment) {
      order.payment = true;
      order.paymentStatus = "Completed";
      order.status = order.status === "Pending Payment" || order.status === "Payment Failed"
        ? "Order Placed"
        : order.status;
      order.trxID = queryData.trxID;
      order.customerMsisdn = queryData.customerMsisdn || queryData.payerAccount || order.customerMsisdn || "";
      order.paymentExecuteTime = queryData.paymentExecuteTime || order.paymentExecuteTime || "";
      await order.save();
      await userModel.findByIdAndUpdate(order.userId, { cartData: {} }).catch(() => {});
      reconciled = true;
    }

    return res.json({
      success: true,
      reconciled,
      bkash: {
        statusCode: queryData?.statusCode || "",
        statusMessage: queryData?.statusMessage || "",
        transactionStatus: queryData?.transactionStatus || "",
        verificationStatus: queryData?.verificationStatus || "",
        trxID: queryData?.trxID || "",
        amount: queryData?.amount || "",
        payerAccount: queryData?.payerAccount || queryData?.customerMsisdn || "",
        paymentCreateTime: queryData?.paymentCreateTime || "",
        paymentExecuteTime: queryData?.paymentExecuteTime || "",
      },
      order,
    });
  } catch (error) {
    console.error("Admin bKash Verify Error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export {
  initiateBkashPayment,
  bkashCallback,
  getBkashPaymentStatus,
  adminVerifyBkashPayment,
};
