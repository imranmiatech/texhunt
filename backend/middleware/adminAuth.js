import jwt from 'jsonwebtoken';

const adminAuth = async (req, res, next) => {
    try {
        const token = req.headers.token;
        if (!token) {
            return res.json({
                success: false,
                authError: true,
                message: "Unauthorized access. Please sign in.",
            });
        }
        const token_decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (token_decoded !== process.env.ADMIN_EMAIL + process.env.ADMIN_PASSWORD) {
            return res.json({
                success: false,
                authError: true,
                message: "Admin session invalid. Please sign in again.",
            });
        }
        next();
    } catch (error) {
        console.warn("Admin auth verification failed:", error.message);
        res.json({
            success: false,
            authError: true,
            message: "Admin session expired or invalid. Please sign in again.",
        });
    }
};

export default adminAuth;
