import jwt from "jsonwebtoken";

function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization;
    const [scheme, token] = authHeader?.split(" ") ?? [];

    if (scheme !== "Bearer" || !token) {
        return res.status(401).json({
            error: "Access denied. A valid Bearer token is required."
        });
    }

    try {
        if (!process.env.JWT_SECRET) {
            console.error("JWT_SECRET is missing from environment variables.");

            return res.status(500).json({
                error: "Server authentication configuration error."
            });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        if (!decoded || !Number.isInteger(decoded.id) || decoded.id <= 0) {
            return res.status(401).json({
                error: "Invalid authentication token."
            });
        }
        req.user = decoded;
        next();
    } catch (error) {
        return res.status(401).json({
            error: "Invalid or expired token."
        });
    }
}

export default authenticateToken;