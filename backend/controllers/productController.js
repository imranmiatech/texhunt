import { v2 as cloudinary } from "cloudinary";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import productModel from "../models/productModel.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, "../uploads");


// const addProduct = async (req, res) => {
//    try {
//         const base64Image = `data:${req.file.mimetype};base64,${req.file.buffer.toString("base64")}`;
//         const {name, description, price, category, subCategory, sizes, bestseller} = req.body
//         const image1 = req.files.image1 && req.files.image1[0]
//         const image2 = req.files.image2 && req.files.image2[0]
//         const image3 = req.files.image3 && req.files.image3[0]
//         const image4 = req.files.image4 && req.files.image4[0]

//         const images= [image1, image2, image3, image4].filter((item) => item !== undefined)

//         let imageUrl = await Promise.all(
//             images.map(async(item) => {
//                 let result = await cloudinary.uploader.upload(item.path,{resource_type: 'image'})
//                 return result.secure_url
//             })
//         )

//         const productData = {
//             name,
//             description,
//             category,
//             price: Number(price),
//             subCategory,
//             bestseller: bestseller === "true" ? true : false,
//             sizes: JSON.parse(sizes),
//             image: imageUrl,
//             date: Date.now()
//         }
//         console.log(productData)
//         const product = new productModel(productData)
//         await product.save()
//         res.json({ success: true, message: " product Added"})
//     } catch (error) {
//         console.log(error);
//         res.json({success:false, message:error.message}) 
//     }
// }
// const addProduct = async (req, res) => {
//   try {
//     const { name, description, price, category, subCategory, sizes, bestseller } = req.body;

//     if (!req.files) {
//       return res.status(400).json({ success: false, message: "No images uploaded" });
//     }

//     const images = [
//       req.files.image1?.[0],
//       req.files.image2?.[0],
//       req.files.image3?.[0],
//       req.files.image4?.[0],
//     ].filter(Boolean);

//     const uploadToCloudinary = (file) =>
//       new Promise((resolve, reject) => {
//         cloudinary.uploader.upload_stream(
//           { resource_type: "image" },
//           (error, result) => {
//             if (error) reject(error);
//             else resolve(result.secure_url);
//           }
//         ).end(file.buffer);
//       });

//     const imageUrl = await Promise.all(images.map(uploadToCloudinary));

//     const productData = {
//       name,
//       description,
//       category,
//       price: Number(price),
//       subCategory,
//       bestseller: bestseller === "true",
//       sizes: JSON.parse(sizes),
//       image: imageUrl,
//       date: Date.now(),
//     };

//     const product = new productModel(productData);
//     await product.save();

//     res.json({ success: true, message: "Product added successfully" });

//   } catch (error) {
//     console.error("ADD PRODUCT ERROR:", error);
//     res.status(500).json({ success: false, message: error.message });
//   }
// };
const addProduct = async (req, res) => {
  try {
    if (!req.files || Object.keys(req.files).length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one image is required",
      });
    }

    const hasCloudinaryConfig = Boolean(
      process.env.CLOUDINARY_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_SECRET_KEY
    );

    if (!hasCloudinaryConfig && process.env.VERCEL) {
      return res.status(500).json({
        success: false,
        message:
          "Cloudinary credentials (CLOUDINARY_NAME, CLOUDINARY_API_KEY, CLOUDINARY_SECRET_KEY) are missing in environment variables",
      });
    }

    const backendBase = (
      process.env.BACKEND_URL || `${req.protocol}://${req.get("host")}`
    )
      .trim()
      .replace(/\/+$/, "");

    // Upload images to Cloudinary (or save locally in /uploads when Cloudinary keys are not set)
    const imageUrls = [];

    for (const key in req.files) {
      const file = req.files[key][0];

      if (hasCloudinaryConfig) {
        const base64 = `data:${file.mimetype};base64,${file.buffer.toString(
          "base64"
        )}`;
        const uploadResult = await cloudinary.uploader.upload(base64);
        imageUrls.push(uploadResult.secure_url);
      } else {
        await fs.mkdir(uploadsDir, { recursive: true });
        const safeOriginal = (file.originalname || "image.png").replace(
          /[^a-zA-Z0-9._-]/g,
          "_"
        );
        const filename = `${Date.now()}-${safeOriginal}`;
        await fs.writeFile(path.join(uploadsDir, filename), file.buffer);
        imageUrls.push(`${backendBase}/uploads/${filename}`);
      }
    }

    const product = await productModel.create({
      name: req.body.name,
      description: req.body.description,
      price: Number(req.body.price),
      image: imageUrls,
      category: req.body.category,
      subCategory: req.body.subCategory,
      sizes: JSON.parse(req.body.sizes),
      bestseller: req.body.bestseller === "true",
      date: Date.now(),
    });

    res.status(201).json({
      success: true,
      message: "Product added successfully",
      product,
    });
  } catch (error) {
    console.error("ADD PRODUCT ERROR:", error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const listProducts = async (req, res) => {
  try {
    const {
      minPrice,
      maxPrice,
      category,
      subCategory,
      search,
      sort,
    } = req.query || {};

    const filter = {};

    // Price range filter
    const parsedMin =
      minPrice !== undefined && minPrice !== "" ? Number(minPrice) : null;
    const parsedMax =
      maxPrice !== undefined && maxPrice !== "" ? Number(maxPrice) : null;

    const validMin =
      parsedMin !== null && Number.isFinite(parsedMin) && parsedMin >= 0
        ? parsedMin
        : null;
    const validMax =
      parsedMax !== null && Number.isFinite(parsedMax) && parsedMax >= 0
        ? parsedMax
        : null;

    if (validMin !== null || validMax !== null) {
      let lower = validMin;
      let upper = validMax;
      if (lower !== null && upper !== null && lower > upper) {
        [lower, upper] = [upper, lower];
      }
      filter.price = {};
      if (lower !== null) filter.price.$gte = lower;
      if (upper !== null) filter.price.$lte = upper;
    }

    // Category filter (comma-separated or repeated query param)
    if (category) {
      const categories = (Array.isArray(category) ? category : String(category).split(","))
        .map((c) => c.trim())
        .filter(Boolean);
      if (categories.length > 0) {
        filter.category = { $in: categories };
      }
    }

    // SubCategory / Type filter
    if (subCategory) {
      const subCategories = (
        Array.isArray(subCategory) ? subCategory : String(subCategory).split(",")
      )
        .map((s) => s.trim())
        .filter(Boolean);
      if (subCategories.length > 0) {
        filter.subCategory = { $in: subCategories };
      }
    }

    // Search filter
    if (search && String(search).trim()) {
      filter.name = { $regex: escapeRegex(String(search).trim()), $options: "i" };
    }

    // Sort option
    let sortOption = { date: -1 };
    if (sort === "low-high") {
      sortOption = { price: 1 };
    } else if (sort === "high-low") {
      sortOption = { price: -1 };
    }

    const [products, boundsAgg] = await Promise.all([
      productModel.find(filter).sort(sortOption),
      productModel.aggregate([
        {
          $group: {
            _id: null,
            min: { $min: "$price" },
            max: { $max: "$price" },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const bounds = boundsAgg[0]
      ? {
          min: Number(boundsAgg[0].min) || 0,
          max: Number(boundsAgg[0].max) || 0,
          totalCatalogCount: boundsAgg[0].count || 0,
        }
      : { min: 0, max: 0, totalCatalogCount: 0 };

    res.json({
      success: true,
      products,
      total: products.length,
      priceRange: { min: bounds.min, max: bounds.max },
      totalCatalogCount: bounds.totalCatalogCount,
    });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};
const removeProduct = async (req, res) => {
    try {
        await productModel.findByIdAndDelete(req.body.id)
         res.json({ success: true, message: " product removed"})
    } catch (error) {
          console.log(error);
        res.json({success:false, message:error.message})   
    }
}
const singleProduct = async (req, res) => {
    try {
       const {productId} = req.body
       const product = await productModel.findById(productId)
        res.json({ success: true,product})
    } catch (error) {
    console.log(error);
    res.json({success:false, message:error.message})    
    }
}

export {addProduct, listProducts, removeProduct, singleProduct}
