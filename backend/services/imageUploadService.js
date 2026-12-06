import { v2 as cloudinary } from "cloudinary";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, "../uploads");

export const hasCloudinaryConfig = () =>
  Boolean(
    process.env.CLOUDINARY_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_SECRET_KEY
  );

export const uploadImageFile = async (file, req, folder = "texhunt") => {
  if (!file || !file.buffer) {
    throw new Error("Invalid image file");
  }

  if (file.mimetype && !file.mimetype.startsWith("image/")) {
    throw new Error("Only image files are allowed");
  }

  if (hasCloudinaryConfig()) {
    const base64 = `data:${file.mimetype};base64,${file.buffer.toString("base64")}`;
    const result = await cloudinary.uploader.upload(base64, {
      folder,
      resource_type: "image",
    });
    return result.secure_url;
  }

  if (process.env.VERCEL) {
    throw new Error(
      "Cloudinary credentials (CLOUDINARY_NAME, CLOUDINARY_API_KEY, CLOUDINARY_SECRET_KEY) are not configured"
    );
  }

  await fs.mkdir(uploadsDir, { recursive: true });
  const safeOriginal = (file.originalname || "avatar.png").replace(
    /[^a-zA-Z0-9._-]/g,
    "_"
  );
  const filename = `${Date.now()}-${safeOriginal}`;
  await fs.writeFile(path.join(uploadsDir, filename), file.buffer);

  const backendBase = (
    process.env.BACKEND_URL || `${req.protocol}://${req.get("host")}`
  )
    .trim()
    .replace(/\/+$/, "");

  return `${backendBase}/uploads/${filename}`;
};
