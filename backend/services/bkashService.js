// bKash Tokenized Checkout API (v1.2.0-beta) service

let tokenCache = {
  idToken: null,
  refreshToken: null,
  expiresAt: 0,
};

const getConfig = () => {
  const rawBaseUrl = process.env.BKASH_BASE_URL?.trim();
  const username = process.env.BKASH_USERNAME?.trim();
  const password = process.env.BKASH_PASSWORD?.trim();
  const appKey = process.env.BKASH_APP_KEY?.trim();
  const appSecret = process.env.BKASH_APP_SECRET?.trim();

  const missing = [];
  if (!rawBaseUrl) missing.push("BKASH_BASE_URL");
  if (!username) missing.push("BKASH_USERNAME");
  if (!password) missing.push("BKASH_PASSWORD");
  if (!appKey) missing.push("BKASH_APP_KEY");
  if (!appSecret) missing.push("BKASH_APP_SECRET");

  if (missing.length > 0) {
    throw new Error(`Missing bKash configuration: ${missing.join(", ")}`);
  }

  // Normalize so both ".../v1.2.0-beta" and ".../v1.2.0-beta/tokenized/checkout" work
  const normalizedBase = rawBaseUrl.replace(/\/+$/, "");
  const checkoutBase = normalizedBase.endsWith("/tokenized/checkout")
    ? normalizedBase
    : `${normalizedBase}/tokenized/checkout`;

  return {
    checkoutBase,
    username,
    password,
    appKey,
    appSecret,
  };
};

const parseJsonResponse = async (response) => {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Invalid bKash response (HTTP ${response.status}): ${text.slice(0, 200)}`);
  }
};

const clearTokenCache = () => {
  tokenCache = {
    idToken: null,
    refreshToken: null,
    expiresAt: 0,
  };
};

const grantToken = async () => {
  const { checkoutBase, username, password, appKey, appSecret } = getConfig();

  const response = await fetch(`${checkoutBase}/token/grant`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      username,
      password,
    },
    body: JSON.stringify({
      app_key: appKey,
      app_secret: appSecret,
    }),
    signal: AbortSignal.timeout(20000),
  });

  const data = await parseJsonResponse(response);

  if (!response.ok || !data.id_token) {
    throw new Error(data.statusMessage || data.msg || data.message || "Failed to obtain bKash auth token");
  }

  // Cache slightly shorter than expires_in (default 3600s -> buffer 5 min)
  const expiresInMs = Math.max((Number(data.expires_in) || 3600) - 300, 60) * 1000;
  tokenCache = {
    idToken: data.id_token,
    refreshToken: data.refresh_token || null,
    expiresAt: Date.now() + expiresInMs,
  };

  return tokenCache.idToken;
};

const refreshExistingToken = async () => {
  if (!tokenCache.refreshToken) {
    return grantToken();
  }

  const { checkoutBase, username, password, appKey, appSecret } = getConfig();

  try {
    const response = await fetch(`${checkoutBase}/token/refresh`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        username,
        password,
      },
      body: JSON.stringify({
        app_key: appKey,
        app_secret: appSecret,
        refresh_token: tokenCache.refreshToken,
      }),
      signal: AbortSignal.timeout(20000),
    });

    const data = await parseJsonResponse(response);
    if (!response.ok || !data.id_token) {
      clearTokenCache();
      return grantToken();
    }

    const expiresInMs = Math.max((Number(data.expires_in) || 3600) - 300, 60) * 1000;
    tokenCache = {
      idToken: data.id_token,
      refreshToken: data.refresh_token || tokenCache.refreshToken,
      expiresAt: Date.now() + expiresInMs,
    };

    return tokenCache.idToken;
  } catch {
    clearTokenCache();
    return grantToken();
  }
};

export const getBkashToken = async ({ forceRefresh = false } = {}) => {
  if (!forceRefresh && tokenCache.idToken && Date.now() < tokenCache.expiresAt) {
    return tokenCache.idToken;
  }

  if (!forceRefresh && tokenCache.refreshToken) {
    return refreshExistingToken();
  }

  return grantToken();
};

const isAuthExpiredResponse = (response, data) => {
  if (response.status === 401 || response.status === 403) return true;
  const msg = String(data?.message || data?.statusMessage || "").toLowerCase();
  return msg.includes("token has expired") || msg.includes("unauthorized");
};

const bkashAuthorizedPost = async (endpointPath, payload, timeoutMs = 25000) => {
  const { checkoutBase, appKey } = getConfig();

  const attempt = async (forceRefresh) => {
    const idToken = await getBkashToken({ forceRefresh });
    const response = await fetch(`${checkoutBase}${endpointPath}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: idToken,
        "X-App-Key": appKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await parseJsonResponse(response);
    return { response, data };
  };

  let { response, data } = await attempt(false);

  if (isAuthExpiredResponse(response, data)) {
    clearTokenCache();
    ({ response, data } = await attempt(true));
  }

  return { response, data };
};

export const createBkashPayment = async ({
  amount,
  payerReference,
  callbackURL,
  merchantInvoiceNumber,
}) => {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error("Invalid payment amount");
  }

  const formattedAmount = Number.isInteger(numericAmount)
    ? String(numericAmount)
    : numericAmount.toFixed(2);

  const sanitizedReference =
    String(payerReference || "")
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 255) || "01700000000";

  const payload = {
    mode: "0011",
    payerReference: sanitizedReference,
    callbackURL,
    amount: formattedAmount,
    currency: "BDT",
    intent: "sale",
    merchantInvoiceNumber: String(merchantInvoiceNumber).slice(0, 255),
  };

  const { data } = await bkashAuthorizedPost("/create", payload, 25000);
  return data;
};

export const queryBkashPayment = async (paymentID) => {
  const { data } = await bkashAuthorizedPost("/payment/status", { paymentID }, 20000);
  return data;
};

export const executeBkashPayment = async (paymentID) => {
  try {
    // bKash recommends waiting up to 30s on execute before falling back to query
    const { data } = await bkashAuthorizedPost("/execute", { paymentID }, 30000);

    // If bKash returned no statusCode (ambiguous/gateway hiccup), reconcile with query API
    if (!data || (!data.statusCode && !data.trxID)) {
      return await queryBkashPayment(paymentID);
    }

    return data;
  } catch (error) {
    console.warn("bKash execute error, querying payment status to reconcile:", error.message);
    return await queryBkashPayment(paymentID);
  }
};
