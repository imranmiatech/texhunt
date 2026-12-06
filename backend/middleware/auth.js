import jwt from "jsonwebtoken";

const authUser = async (req, res, next) => {
  const token = req.headers.token;
  if (!token) {
    return res.json({ success: false, authError: true, message: "Unauthorized access. Please sign in." });
  }
  try {
    const token_decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!req.body) {
      req.body = {};
    }
    req.body.userId = token_decoded.id;
    req.userId = token_decoded.id;
    next();
  } catch (error) {
    console.warn("Auth token verification failed:", error.message);
    res.json({
      success: false,
      authError: true,
      message: "Session expired or invalid. Please sign in again.",
    });
  }
};

export default authUser;
