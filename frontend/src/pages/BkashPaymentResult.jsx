import React, { useContext, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import { ShopContext } from "../context/ShopContext";

const BkashPaymentResult = () => {
  const [searchParams] = useSearchParams();
  const { backendUrl, token, currency, setCartItems } = useContext(ShopContext);

  const initialStatus = searchParams.get("status") || "failure";
  const initialOrderId = searchParams.get("orderId") || "";
  const initialTrxID = searchParams.get("trxID") || "";
  const initialPaymentID = searchParams.get("paymentID") || "";
  const initialAmount = searchParams.get("amount") || "";
  const initialMessage = searchParams.get("message") || "";

  const [verifying, setVerifying] = useState(Boolean(initialPaymentID || initialOrderId));
  const [paymentState, setPaymentState] = useState({
    status: initialStatus,
    orderId: initialOrderId,
    trxID: initialTrxID,
    paymentID: initialPaymentID,
    merchantInvoiceNumber: "",
    amount: initialAmount,
    message: initialMessage,
  });

  useEffect(() => {
    if (initialStatus === "success") {
      setCartItems({});
    }
  }, [initialStatus, setCartItems]);

  useEffect(() => {
    const authToken = token || localStorage.getItem("token");
    if (!authToken || (!initialPaymentID && !initialOrderId)) {
      setVerifying(false);
      return;
    }

    let active = true;
    const verifyStatus = async () => {
      try {
        const response = await axios.post(
          `${backendUrl}/api/bkash/status`,
          {
            paymentID: initialPaymentID || undefined,
            orderId: initialOrderId || undefined,
          },
          { headers: { token: authToken } }
        );

        if (!active) return;

        if (response.data.success && response.data.order) {
          const order = response.data.order;
          const resolvedStatus =
            order.payment && order.paymentStatus === "Completed"
              ? "success"
              : order.paymentStatus === "Cancelled"
                ? "cancel"
                : initialStatus === "cancel"
                  ? "cancel"
                  : "failure";

          if (resolvedStatus === "success") {
            setCartItems({});
          }

          setPaymentState((prev) => ({
            ...prev,
            status: resolvedStatus,
            orderId: order._id || prev.orderId,
            trxID: order.trxID || prev.trxID,
            paymentID: order.bkashPaymentID || prev.paymentID,
            merchantInvoiceNumber: order.merchantInvoiceNumber || "",
            amount: order.amount !== undefined ? String(order.amount) : prev.amount,
          }));
        }
      } catch (error) {
        console.warn("Payment verification notice:", error.message);
      } finally {
        if (active) setVerifying(false);
      }
    };

    verifyStatus();
    return () => {
      active = false;
    };
  }, [backendUrl, token, initialPaymentID, initialOrderId, initialStatus, setCartItems]);

  const copyTrxId = () => {
    if (!paymentState.trxID) return;
    navigator.clipboard?.writeText(paymentState.trxID);
    toast.success("Transaction ID copied");
  };

  if (verifying) {
    return (
      <div className="border-t border-gray-100 py-24 flex flex-col items-center justify-center min-h-[60vh] text-center">
        <div className="w-10 h-10 border-2 border-[#E2136E] border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-base font-semibold text-gray-900">Verifying bKash Payment...</p>
        <p className="text-xs text-gray-500 mt-1">Please wait while we confirm your transaction.</p>
      </div>
    );
  }

  const isSuccess = paymentState.status === "success";
  const isCancel = paymentState.status === "cancel";

  return (
    <div className="border-t border-gray-100 py-14 min-h-[65vh] flex items-center justify-center">
      <div className="w-full max-w-lg bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col items-center text-center">
          {isSuccess ? (
            <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mb-4">
              <svg className="w-7 h-7 text-emerald-600" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
              </svg>
            </div>
          ) : isCancel ? (
            <div className="w-14 h-14 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mb-4">
              <svg className="w-7 h-7 text-amber-600" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
            </div>
          ) : (
            <div className="w-14 h-14 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center mb-4">
              <svg className="w-7 h-7 text-rose-600" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
          )}

          <span className="text-[11px] font-bold uppercase tracking-widest text-[#E2136E] mb-1">
            bKash Checkout
          </span>
          <h1 className="text-2xl font-bold text-gray-900">
            {isSuccess
              ? "Payment Successful"
              : isCancel
                ? "Payment Cancelled"
                : "Payment Failed"}
          </h1>
          <p className="text-sm text-gray-500 mt-2">
            {isSuccess
              ? "Thank you! Your bKash payment has been verified and your order is confirmed."
              : isCancel
                ? "You cancelled the bKash payment. No amount was charged and your cart is still saved."
                : paymentState.message || "We could not complete your bKash payment. Your cart items are still saved."}
          </p>
        </div>

        {/* Payment Details */}
        <div className="mt-6 bg-gray-50 rounded-xl border border-gray-100 p-4 space-y-2.5 text-sm">
          {paymentState.trxID && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-gray-500">Transaction ID (TrxID)</span>
              <button
                type="button"
                onClick={copyTrxId}
                className="font-mono font-semibold text-gray-900 hover:text-[#E2136E] transition cursor-pointer"
                title="Copy Transaction ID"
              >
                {paymentState.trxID}
              </button>
            </div>
          )}

          {paymentState.merchantInvoiceNumber && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-gray-500">Invoice</span>
              <span className="font-mono text-xs font-semibold text-gray-800">
                {paymentState.merchantInvoiceNumber}
              </span>
            </div>
          )}

          {paymentState.orderId && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-gray-500">Order ID</span>
              <span className="font-mono text-xs text-gray-800">{paymentState.orderId}</span>
            </div>
          )}

          {paymentState.amount && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-200">
              <span className="font-semibold text-gray-700">
                {isSuccess ? "Amount Paid" : "Order Total"}
              </span>
              <span className="font-bold text-gray-900">
                {currency}{Number(paymentState.amount).toFixed(2)}
              </span>
            </div>
          )}

          {!paymentState.trxID && !paymentState.orderId && !paymentState.amount && (
            <div className="text-xs text-gray-500 text-center">
              {paymentState.message || "No payment reference was provided."}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          {isSuccess ? (
            <>
              <Link
                to="/orders"
                className="flex-1 text-center bg-black text-white text-xs font-bold tracking-widest uppercase py-3.5 rounded-lg hover:bg-gray-800 transition"
              >
                View My Orders
              </Link>
              <Link
                to="/collection"
                className="flex-1 text-center border border-gray-300 text-gray-800 text-xs font-bold tracking-widest uppercase py-3.5 rounded-lg hover:bg-gray-50 transition"
              >
                Continue Shopping
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/place-order"
                className="flex-1 text-center bg-[#E2136E] text-white text-xs font-bold tracking-widest uppercase py-3.5 rounded-lg hover:bg-[#c81061] transition"
              >
                Try Again
              </Link>
              <Link
                to="/cart"
                className="flex-1 text-center border border-gray-300 text-gray-800 text-xs font-bold tracking-widest uppercase py-3.5 rounded-lg hover:bg-gray-50 transition"
              >
                Return to Cart
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default BkashPaymentResult;
