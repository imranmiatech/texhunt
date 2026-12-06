import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { backendUrl, currency } from "../App";

const Payments = ({ token }) => {
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState({
    totalTransactions: 0,
    totalCollected: 0,
    bkashCollected: 0,
    bkashPaidCount: 0,
    pendingAmount: 0,
    completedCount: 0,
    pendingCount: 0,
    failedCount: 0,
  });
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [methodFilter, setMethodFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [verifyingId, setVerifyingId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [liveBkashInfo, setLiveBkashInfo] = useState(null);

  const itemsPerPage = 10;

  const fetchPayments = useCallback(async () => {
    if (!token) return;
    try {
      setLoading(true);
      const response = await axios.post(
        `${backendUrl}/api/order/payments`,
        {},
        { headers: { token } }
      );
      if (response.data.success) {
        const list = response.data.payments || [];
        setPayments(list);
        if (response.data.summary) {
          setSummary(response.data.summary);
        }
        setSelectedPayment((prev) =>
          prev ? list.find((p) => p._id === prev._id) || prev : null
        );
      } else {
        toast.error(response.data.message || "Failed to fetch payment history");
      }
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setSelectedPayment(null);
        setLiveBkashInfo(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleToggleOfflinePayment = async (paymentRecord) => {
    try {
      setUpdatingId(paymentRecord._id);
      const nextPaid = !paymentRecord.payment;
      const response = await axios.post(
        `${backendUrl}/api/order/payment-status`,
        { orderId: paymentRecord._id, payment: nextPaid },
        { headers: { token } }
      );
      if (response.data.success) {
        toast.success(response.data.message || "Payment status updated");
        await fetchPayments();
      } else {
        toast.error(response.data.message || "Could not update payment status");
      }
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleVerifyBkash = async (paymentRecord) => {
    try {
      setVerifyingId(paymentRecord._id);
      const response = await axios.post(
        `${backendUrl}/api/bkash/admin/verify`,
        {
          orderId: paymentRecord._id,
          paymentID: paymentRecord.bkashPaymentID,
        },
        { headers: { token } }
      );
      if (response.data.success) {
        const bkash = response.data.bkash;
        setLiveBkashInfo({ orderId: paymentRecord._id, ...bkash });
        if (response.data.reconciled) {
          toast.success(`Payment reconciled! TrxID: ${bkash.trxID}`);
          await fetchPayments();
        } else {
          toast.info(
            `bKash Status: ${bkash.transactionStatus || bkash.statusMessage || "Checked"}`
          );
        }
      } else {
        toast.error(response.data.message || "Verification failed");
      }
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setVerifyingId(null);
    }
  };

  const copyText = (text, label) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    toast.success(`${label} copied`);
  };

  const normalizeMethod = (method) => {
    const val = String(method || "").toLowerCase();
    if (val === "bkash") return "bKash";
    if (val === "nogod" || val === "nagad") return "Nagad";
    return "Cash on Delivery";
  };

  const filteredPayments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return payments.filter((item) => {
      const normalizedMethod = normalizeMethod(item.paymentMethod);
      const matchesMethod =
        methodFilter === "All" || normalizedMethod === methodFilter;
      const matchesStatus =
        statusFilter === "All" || item.paymentStatus === statusFilter;

      if (!matchesMethod || !matchesStatus) return false;
      if (!q) return true;

      const customerName = `${item.address?.firstName || ""} ${
        item.address?.lastName || ""
      }`.toLowerCase();
      const phone = String(item.address?.phone || "").toLowerCase();
      const email = String(item.address?.email || "").toLowerCase();
      const trxID = String(item.trxID || "").toLowerCase();
      const paymentID = String(item.bkashPaymentID || "").toLowerCase();
      const invoice = String(item.merchantInvoiceNumber || "").toLowerCase();
      const wallet = String(item.customerMsisdn || "").toLowerCase();
      const orderId = String(item._id || "").toLowerCase();

      return (
        customerName.includes(q) ||
        phone.includes(q) ||
        email.includes(q) ||
        trxID.includes(q) ||
        paymentID.includes(q) ||
        invoice.includes(q) ||
        wallet.includes(q) ||
        orderId.includes(q)
      );
    });
  }, [payments, searchTerm, methodFilter, statusFilter]);

  const totalPages = Math.ceil(filteredPayments.length / itemsPerPage) || 1;
  const indexOfLast = currentPage * itemsPerPage;
  const indexOfFirst = indexOfLast - itemsPerPage;
  const currentPayments = filteredPayments.slice(indexOfFirst, indexOfLast);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [totalPages, currentPage]);

  const exportCsv = () => {
    if (filteredPayments.length === 0) {
      toast.info("No payment records to export");
      return;
    }

    const escapeCsv = (val) => {
      const str = String(val ?? "");
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      "Date",
      "Order ID",
      "Invoice",
      "Customer",
      "Phone",
      "Email",
      "Method",
      "Payment Status",
      "Order Status",
      "Amount (BDT)",
      "TrxID",
      "bKash Wallet",
      "bKash Payment ID",
    ];

    const rows = filteredPayments.map((p) => [
      new Date(p.date).toISOString(),
      p._id,
      p.merchantInvoiceNumber || "",
      `${p.address?.firstName || ""} ${p.address?.lastName || ""}`.trim(),
      p.address?.phone || "",
      p.address?.email || "",
      normalizeMethod(p.paymentMethod),
      p.paymentStatus,
      p.status,
      p.amount,
      p.trxID || "",
      p.customerMsisdn || "",
      p.bkashPaymentID || "",
    ]);

    const csvContent = [
      headers.map(escapeCsv).join(","),
      ...rows.map((r) => r.map(escapeCsv).join(",")),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `texhunt-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredPayments.length} payment records`);
  };

  const getPaymentStatusBadge = (status) => {
    switch (status) {
      case "Completed":
        return "bg-emerald-50 text-emerald-700 border-emerald-200/70";
      case "Failed":
        return "bg-rose-50 text-rose-700 border-rose-200/70";
      case "Cancelled":
        return "bg-slate-100 text-slate-600 border-slate-200";
      default:
        return "bg-amber-50 text-amber-700 border-amber-200/70";
    }
  };

  const getMethodBadge = (method) => {
    const m = normalizeMethod(method);
    if (m === "bKash") {
      return "bg-pink-50 text-[#E2136E] border-pink-200/70";
    }
    if (m === "Nagad") {
      return "bg-orange-50 text-orange-700 border-orange-200/70";
    }
    return "bg-slate-100 text-slate-700 border-slate-200";
  };

  const formatDate = (ts) => {
    if (!ts) return "N/A";
    return new Date(ts).toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
            Payment History
          </h1>
          <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
            Track bKash transactions, COD collections, verify live statuses, and export reports
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow-xs transition active:scale-95 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
            </svg>
            <span>Export CSV</span>
          </button>

          <button
            onClick={fetchPayments}
            className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow-xs transition active:scale-95 cursor-pointer"
          >
            <svg className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
            </svg>
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-200/80 shadow-xs">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-600">
            Total Collected
          </p>
          <p className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5 sm:mt-1">
            {currency}
            {summary.totalCollected.toLocaleString()}
          </p>
          <p className="text-[9px] sm:text-[10px] text-slate-400">
            {summary.completedCount} paid transactions
          </p>
        </div>

        <div className="bg-white p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-200/80 shadow-xs">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#E2136E]">
            bKash Revenue
          </p>
          <p className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5 sm:mt-1">
            {currency}
            {summary.bkashCollected.toLocaleString()}
          </p>
          <p className="text-[9px] sm:text-[10px] text-slate-400">
            {summary.bkashPaidCount} verified bKash payments
          </p>
        </div>

        <div className="bg-white p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-200/80 shadow-xs">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-500">
            Pending Collection
          </p>
          <p className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5 sm:mt-1">
            {currency}
            {summary.pendingAmount.toLocaleString()}
          </p>
          <p className="text-[9px] sm:text-[10px] text-slate-400">
            {summary.pendingCount} unpaid (COD / pending)
          </p>
        </div>

        <div className="bg-white p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-200/80 shadow-xs">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-rose-500">
            Failed / Cancelled
          </p>
          <p className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5 sm:mt-1">
            {summary.failedCount}
          </p>
          <p className="text-[9px] sm:text-[10px] text-slate-400">
            Out of {summary.totalTransactions} total logs
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-2.5 sm:p-3 rounded-xl sm:rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-center gap-2">
        <div className="relative flex-1 w-full">
          <svg
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
          </svg>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search customer, phone, TrxID, wallet, invoice, or Payment ID..."
            className="w-full pl-9 pr-3 py-1.5 sm:py-2 bg-slate-50 border border-slate-200 rounded-lg sm:rounded-xl text-xs sm:text-sm text-slate-800 outline-none focus:border-slate-900 transition"
          />
        </div>

        <select
          value={methodFilter}
          onChange={(e) => {
            setMethodFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="border border-slate-200 rounded-lg sm:rounded-xl px-3 py-1.5 sm:py-2 text-xs font-semibold outline-none bg-slate-50 cursor-pointer text-slate-700 w-full sm:w-auto"
        >
          <option value="All">All Methods</option>
          <option value="bKash">bKash</option>
          <option value="Cash on Delivery">Cash on Delivery</option>
          <option value="Nagad">Nagad</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="border border-slate-200 rounded-lg sm:rounded-xl px-3 py-1.5 sm:py-2 text-xs font-semibold outline-none bg-slate-50 cursor-pointer text-slate-700 w-full sm:w-auto"
        >
          <option value="All">All Statuses ({payments.length})</option>
          <option value="Completed">Completed (Paid)</option>
          <option value="Pending">Pending</option>
          <option value="Failed">Failed</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      {/* Table / Cards */}
      {loading ? (
        <div className="py-20 text-center text-sm text-slate-400 bg-white rounded-xl sm:rounded-2xl border border-slate-200/80 flex flex-col items-center gap-2">
          <div className="w-6 h-6 border-2 border-slate-900 border-t-transparent rounded-full animate-spin"></div>
          <span>Loading payment history...</span>
        </div>
      ) : currentPayments.length > 0 ? (
        <>
          {/* Desktop Table */}
          <div className="hidden lg:block bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    <th className="py-3.5 px-4">Date & Invoice</th>
                    <th className="py-3.5 px-4">Customer</th>
                    <th className="py-3.5 px-4">Method</th>
                    <th className="py-3.5 px-4">TrxID / Payment ID</th>
                    <th className="py-3.5 px-4">Amount</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {currentPayments.map((item) => {
                    const isBkash = normalizeMethod(item.paymentMethod) === "bKash";
                    return (
                      <tr
                        key={item._id}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="py-3.5 px-4 align-top">
                          <p className="font-bold text-slate-900 font-mono text-[11px]">
                            {item.merchantInvoiceNumber || `#${String(item._id).slice(-8)}`}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {formatDate(item.date)}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <p className="font-semibold text-slate-900">
                            {item.address?.firstName || "Guest"} {item.address?.lastName || ""}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {item.address?.phone || "No phone"}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getMethodBadge(
                              item.paymentMethod
                            )}`}
                          >
                            {normalizeMethod(item.paymentMethod)}
                          </span>
                          {item.customerMsisdn && (
                            <p className="text-[11px] text-slate-500 font-mono mt-1">
                              {item.customerMsisdn}
                            </p>
                          )}
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          {item.trxID ? (
                            <button
                              onClick={() => copyText(item.trxID, "TrxID")}
                              className="font-mono font-bold text-slate-900 hover:text-[#E2136E] transition cursor-pointer block"
                              title="Click to copy TrxID"
                            >
                              {item.trxID}
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                          {item.bkashPaymentID && (
                            <button
                              onClick={() => copyText(item.bkashPaymentID, "Payment ID")}
                              className="font-mono text-[10px] text-slate-400 hover:text-slate-700 mt-0.5 block truncate max-w-[170px] cursor-pointer"
                              title={item.bkashPaymentID}
                            >
                              {item.bkashPaymentID}
                            </button>
                          )}
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <p className="font-black text-slate-900 text-sm">
                            {currency}
                            {item.amount.toLocaleString()}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            {item.items?.length || 0} item(s)
                          </p>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getPaymentStatusBadge(
                              item.paymentStatus
                            )}`}
                          >
                            ● {item.paymentStatus}
                          </span>
                          <p className="text-[10px] text-slate-400 mt-1">{item.status}</p>
                        </td>

                        <td className="py-3.5 px-4 align-top text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {isBkash && item.bkashPaymentID && (
                              <button
                                disabled={verifyingId === item._id}
                                onClick={() => handleVerifyBkash(item)}
                                className="px-2.5 py-1.5 rounded-lg border border-pink-200 bg-pink-50/70 text-[#E2136E] hover:bg-pink-100/70 font-bold text-[11px] transition disabled:opacity-50 cursor-pointer"
                                title="Query live status from bKash API"
                              >
                                {verifyingId === item._id ? "Checking..." : "Verify"}
                              </button>
                            )}

                            {!isBkash && (
                              <button
                                disabled={updatingId === item._id}
                                onClick={() => handleToggleOfflinePayment(item)}
                                className={`px-2.5 py-1.5 rounded-lg border font-bold text-[11px] transition disabled:opacity-50 cursor-pointer ${
                                  item.payment
                                    ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                                    : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                }`}
                              >
                                {updatingId === item._id
                                  ? "Saving..."
                                  : item.payment
                                    ? "Mark Unpaid"
                                    : "Mark Paid"}
                              </button>
                            )}

                            <button
                              onClick={() => {
                                setSelectedPayment(item);
                                setLiveBkashInfo(null);
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-[11px] transition cursor-pointer"
                            >
                              Details
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile & Tablet Cards */}
          <div className="lg:hidden flex flex-col gap-3">
            {currentPayments.map((item) => {
              const isBkash = normalizeMethod(item.paymentMethod) === "bKash";
              return (
                <div
                  key={item._id}
                  className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getMethodBadge(
                            item.paymentMethod
                          )}`}
                        >
                          {normalizeMethod(item.paymentMethod)}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getPaymentStatusBadge(
                            item.paymentStatus
                          )}`}
                        >
                          ● {item.paymentStatus}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900 mt-1.5">
                        {item.address?.firstName || "Guest"} {item.address?.lastName || ""}
                      </p>
                      <p className="text-[11px] text-slate-400">{formatDate(item.date)}</p>
                    </div>

                    <p className="text-lg font-black text-slate-900">
                      {currency}
                      {item.amount.toLocaleString()}
                    </p>
                  </div>

                  <div className="bg-slate-50 rounded-lg p-2.5 text-[11px] text-slate-600 space-y-1 border border-slate-100">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Invoice</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {item.merchantInvoiceNumber || `#${String(item._id).slice(-8)}`}
                      </span>
                    </div>
                    {item.trxID && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">TrxID</span>
                        <button
                          onClick={() => copyText(item.trxID, "TrxID")}
                          className="font-mono font-bold text-slate-900"
                        >
                          {item.trxID}
                        </button>
                      </div>
                    )}
                    {item.customerMsisdn && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">bKash Wallet</span>
                        <span className="font-mono text-slate-800">{item.customerMsisdn}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {isBkash && item.bkashPaymentID && (
                      <button
                        disabled={verifyingId === item._id}
                        onClick={() => handleVerifyBkash(item)}
                        className="flex-1 py-2 rounded-lg border border-pink-200 bg-pink-50 text-[#E2136E] font-bold text-xs disabled:opacity-50"
                      >
                        {verifyingId === item._id ? "Verifying..." : "Verify bKash"}
                      </button>
                    )}

                    {!isBkash && (
                      <button
                        disabled={updatingId === item._id}
                        onClick={() => handleToggleOfflinePayment(item)}
                        className={`flex-1 py-2 rounded-lg border font-bold text-xs disabled:opacity-50 ${
                          item.payment
                            ? "border-amber-200 bg-amber-50 text-amber-700"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {updatingId === item._id
                          ? "Saving..."
                          : item.payment
                            ? "Mark Unpaid"
                            : "Mark Paid"}
                      </button>
                    )}

                    <button
                      onClick={() => {
                        setSelectedPayment(item);
                        setLiveBkashInfo(null);
                      }}
                      className="flex-1 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 font-bold text-xs"
                    >
                      View Details
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="py-16 text-center text-sm text-slate-400 bg-white rounded-xl sm:rounded-2xl border border-slate-200/80">
          No payment transactions match your filters.
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 py-2 text-xs text-slate-500">
          <p className="text-center sm:text-left">
            Showing <strong className="text-slate-900 font-bold">{indexOfFirst + 1}</strong> to{" "}
            <strong className="text-slate-900 font-bold">
              {Math.min(indexOfLast, filteredPayments.length)}
            </strong>{" "}
            of <strong className="text-slate-900 font-bold">{filteredPayments.length}</strong>{" "}
            transactions
          </p>

          <div className="flex items-center gap-1">
            <button
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
              className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-slate-700 shadow-xs transition text-xs"
            >
              Prev
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((number) => (
              <button
                key={number}
                onClick={() => setCurrentPage(number)}
                className={`w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl text-xs font-bold transition ${
                  currentPage === number
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                {number}
              </button>
            ))}

            <button
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
              className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-slate-700 shadow-xs transition text-xs"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Payment Detail Modal */}
      {selectedPayment && (
        <div
          onClick={() => {
            setSelectedPayment(null);
            setLiveBkashInfo(null);
          }}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 sm:p-6"
          >
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${getMethodBadge(
                      selectedPayment.paymentMethod
                    )}`}
                  >
                    {normalizeMethod(selectedPayment.paymentMethod)}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${getPaymentStatusBadge(
                      selectedPayment.paymentStatus
                    )}`}
                  >
                    ● {selectedPayment.paymentStatus}
                  </span>
                </div>
                <h2 className="text-lg font-black text-slate-900 mt-2">
                  {currency}
                  {selectedPayment.amount.toLocaleString()}
                </h2>
                <p className="text-xs text-slate-400">{formatDate(selectedPayment.date)}</p>
              </div>

              <button
                onClick={() => {
                  setSelectedPayment(null);
                  setLiveBkashInfo(null);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            {/* Transaction Identifiers */}
            <div className="mt-4 bg-slate-50 rounded-xl p-4 border border-slate-100 space-y-2 text-xs">
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Order ID</span>
                <button
                  onClick={() => copyText(selectedPayment._id, "Order ID")}
                  className="font-mono font-semibold text-slate-900 hover:underline cursor-pointer"
                >
                  {selectedPayment._id}
                </button>
              </div>
              {selectedPayment.merchantInvoiceNumber && (
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Invoice Number</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {selectedPayment.merchantInvoiceNumber}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Order Fulfillment</span>
                <span className="font-semibold text-slate-900">{selectedPayment.status}</span>
              </div>
              {selectedPayment.trxID && (
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">bKash TrxID</span>
                  <button
                    onClick={() => copyText(selectedPayment.trxID, "TrxID")}
                    className="font-mono font-bold text-[#E2136E] hover:underline cursor-pointer"
                  >
                    {selectedPayment.trxID}
                  </button>
                </div>
              )}
              {selectedPayment.bkashPaymentID && (
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">bKash Payment ID</span>
                  <button
                    onClick={() => copyText(selectedPayment.bkashPaymentID, "Payment ID")}
                    className="font-mono text-[11px] text-slate-800 hover:underline cursor-pointer text-right break-all"
                  >
                    {selectedPayment.bkashPaymentID}
                  </button>
                </div>
              )}
              {selectedPayment.customerMsisdn && (
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Payer bKash Wallet</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {selectedPayment.customerMsisdn}
                  </span>
                </div>
              )}
              {selectedPayment.paymentExecuteTime && (
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Execute Time</span>
                  <span className="font-mono text-[11px] text-slate-700">
                    {selectedPayment.paymentExecuteTime}
                  </span>
                </div>
              )}
            </div>

            {/* Live bKash API verification box */}
            {liveBkashInfo && liveBkashInfo.orderId === selectedPayment._id && (
              <div className="mt-4 bg-pink-50/70 border border-pink-200 rounded-xl p-3.5 text-xs space-y-1.5">
                <p className="font-bold text-[#E2136E] uppercase tracking-wider text-[10px]">
                  Live bKash Gateway Status
                </p>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <p>
                    <span className="text-slate-500">Txn Status:</span>{" "}
                    <strong className="text-slate-900">
                      {liveBkashInfo.transactionStatus || "N/A"}
                    </strong>
                  </p>
                  <p>
                    <span className="text-slate-500">Verification:</span>{" "}
                    <strong className="text-slate-900">
                      {liveBkashInfo.verificationStatus || "N/A"}
                    </strong>
                  </p>
                  <p>
                    <span className="text-slate-500">Wallet:</span>{" "}
                    <strong className="font-mono text-slate-900">
                      {liveBkashInfo.payerAccount || "N/A"}
                    </strong>
                  </p>
                  <p>
                    <span className="text-slate-500">API Code:</span>{" "}
                    <strong className="font-mono text-slate-900">
                      {liveBkashInfo.statusCode || "N/A"} ({liveBkashInfo.statusMessage || "—"})
                    </strong>
                  </p>
                </div>
              </div>
            )}

            {/* Customer Details */}
            <div className="mt-4">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
                Customer Information
              </p>
              <div className="text-xs text-slate-600 space-y-1">
                <p className="font-bold text-slate-900">
                  {selectedPayment.address?.firstName} {selectedPayment.address?.lastName}
                </p>
                <p>
                  Phone: <span className="text-slate-800">{selectedPayment.address?.phone || "N/A"}</span>{" "}
                  • Email: <span className="text-slate-800">{selectedPayment.address?.email || "N/A"}</span>
                </p>
                <p>
                  Address: {selectedPayment.address?.message}, {selectedPayment.address?.thana},{" "}
                  {selectedPayment.address?.district} ({selectedPayment.address?.union})
                </p>
              </div>
            </div>

            {/* Items */}
            {selectedPayment.items?.length > 0 && (
              <div className="mt-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
                  Items ({selectedPayment.items.length})
                </p>
                <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
                  {selectedPayment.items.map((prod, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-3 py-2 text-xs bg-white"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{prod.name}</p>
                        <p className="text-[11px] text-slate-400">
                          Size: {prod.size} × {prod.quantity}
                        </p>
                      </div>
                      <p className="font-bold text-slate-800">
                        {currency}
                        {(Number(prod.price) * Number(prod.quantity)).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Modal Footer Actions */}
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
              {normalizeMethod(selectedPayment.paymentMethod) === "bKash" &&
                selectedPayment.bkashPaymentID && (
                  <button
                    disabled={verifyingId === selectedPayment._id}
                    onClick={() => handleVerifyBkash(selectedPayment)}
                    className="px-4 py-2 rounded-xl bg-[#E2136E] hover:bg-[#c81061] text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                  >
                    {verifyingId === selectedPayment._id
                      ? "Checking bKash..."
                      : "Live Verify with bKash"}
                  </button>
                )}

              {normalizeMethod(selectedPayment.paymentMethod) !== "bKash" && (
                <button
                  disabled={updatingId === selectedPayment._id}
                  onClick={() => handleToggleOfflinePayment(selectedPayment)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                >
                  {updatingId === selectedPayment._id
                    ? "Updating..."
                    : selectedPayment.payment
                      ? "Mark as Pending"
                      : "Mark as Paid"}
                </button>
              )}

              <button
                onClick={() => {
                  setSelectedPayment(null);
                  setLiveBkashInfo(null);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Payments;
