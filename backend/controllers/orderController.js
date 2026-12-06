import orderModel from "../models/orderModel.js";
import userModel from "../models/userModel.js";

// Place Order (COD / Nagad)
const placeOrder = async (req, res) => {
  try {
    const userId = req.body.userId;
    const { items, amount, address, paymentMethod } = req.body;

    if (String(paymentMethod || "").toLowerCase() === "bkash") {
      return res.status(400).json({
        success: false,
        message: "Please use /api/bkash/create to process bKash payments",
      });
    }

    const orderData = {
      userId,
      items,
      amount,
      address,
      paymentMethod: paymentMethod || "Cash on Delivery",
      payment: false,
      paymentStatus: "Pending",
      date: Date.now()
    };

    const newOrder = new orderModel(orderData);
    await newOrder.save();

    await userModel.findByIdAndUpdate(userId, { cartData: {} });

    res.json({ success: true, message: "Order placed successfully" });
  } catch (error) {
    console.error("Place Order Error:", error);
    res.json({ success: false, message: error.message });
  }
};

// All orders data for admin (exclude unpaid/incomplete bKash attempts)
const allOrders = async (req, res) => {
  try {
    const orders = await orderModel.find({
      $or: [{ paymentMethod: { $ne: "bKash" } }, { payment: true }]
    });
    res.json({ success: true, orders: orders.reverse() });
  } catch (error) {
    console.error("All Orders Error:", error);
    res.json({ success: false, message: error.message });
  }
};

// User order data for frontend (exclude unpaid/incomplete bKash attempts)
const userOrders = async (req, res) => {
  try {
    const { userId } = req.body;
    const orders = await orderModel.find({
      userId,
      $or: [{ paymentMethod: { $ne: "bKash" } }, { payment: true }]
    });
    res.json({ success: true, orders: orders.reverse() });
  } catch (error) {
    console.error("User Orders Error:", error);
    res.json({ success: false, message: error.message });
  }
};

// Update order status (for admin)
const updateStatus = async (req, res) => {
  try {
    const { orderId, status } = req.body;
    await orderModel.findByIdAndUpdate(orderId, { status });
    res.json({ success: true, message: 'Status updated successfully' });
  } catch (error) {
    console.error("Update Status Error:", error);
    res.json({ success: false, message: error.message });
  }
};

// All payment history & summary analytics for admin
const paymentHistory = async (req, res) => {
  try {
    const orders = await orderModel.find({}).sort({ date: -1 }).lean();

    let totalCollected = 0;
    let bkashCollected = 0;
    let bkashPaidCount = 0;
    let pendingAmount = 0;
    let completedCount = 0;
    let pendingCount = 0;
    let failedCount = 0;

    const payments = orders.map((order) => {
      const normalizedStatus = order.payment
        ? "Completed"
        : order.paymentStatus || "Pending";
      const amount = Number(order.amount) || 0;
      const isBkash = String(order.paymentMethod || "").toLowerCase() === "bkash";

      if (normalizedStatus === "Completed") {
        totalCollected += amount;
        completedCount += 1;
        if (isBkash) {
          bkashCollected += amount;
          bkashPaidCount += 1;
        }
      } else if (normalizedStatus === "Failed" || normalizedStatus === "Cancelled") {
        failedCount += 1;
      } else {
        pendingAmount += amount;
        pendingCount += 1;
      }

      return {
        _id: order._id,
        userId: order.userId,
        amount,
        status: order.status,
        paymentMethod: order.paymentMethod || "Cash on Delivery",
        payment: Boolean(order.payment),
        paymentStatus: normalizedStatus,
        trxID: order.trxID || "",
        bkashPaymentID: order.bkashPaymentID || "",
        merchantInvoiceNumber: order.merchantInvoiceNumber || "",
        customerMsisdn: order.customerMsisdn || "",
        paymentExecuteTime: order.paymentExecuteTime || "",
        address: order.address || {},
        items: Array.isArray(order.items) ? order.items : [],
        date: order.date,
      };
    });

    res.json({
      success: true,
      summary: {
        totalTransactions: payments.length,
        totalCollected,
        bkashCollected,
        bkashPaidCount,
        pendingAmount,
        completedCount,
        pendingCount,
        failedCount,
      },
      payments,
    });
  } catch (error) {
    console.error("Payment History Error:", error);
    res.json({ success: false, message: error.message });
  }
};

// Update payment status manually for COD / offline orders (admin)
const updatePaymentStatus = async (req, res) => {
  try {
    const { orderId, payment } = req.body;
    if (!orderId) {
      return res.status(400).json({ success: false, message: "orderId is required" });
    }

    const order = await orderModel.findById(orderId);
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    const isPaid = Boolean(payment);
    order.payment = isPaid;
    order.paymentStatus = isPaid ? "Completed" : "Pending";
    if (isPaid && order.status === "Pending Payment") {
      order.status = "Order Placed";
    }
    await order.save();

    res.json({
      success: true,
      message: isPaid ? "Payment marked as Paid" : "Payment marked as Pending",
      order,
    });
  } catch (error) {
    console.error("Update Payment Status Error:", error);
    res.json({ success: false, message: error.message });
  }
};

export { placeOrder, allOrders, userOrders, updateStatus, paymentHistory, updatePaymentStatus };