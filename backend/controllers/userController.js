import validator from "validator";
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import userModel from "../models/userModel.js";
import adminProfileModel from "../models/adminProfileModel.js";
import { uploadImageFile } from "../services/imageUploadService.js";

const createToken = (id) => {
    return jwt.sign({id}, process.env.JWT_SECRET)
}
const loginUser = async (req, res) => {
 try {
    const {email, password} = req.body;
    const user = await userModel.findOne({email})

    if(!user) {
          return res.json({success:false, message: "user already exists"})
    }
    const isMatch = await bcrypt.compare(password, user.password);

    if(isMatch) {
        const token = createToken(user._id)
        res.json({success: true, token})
    } else {
        res.json({success: false, message: 'Invalid credentials'})
    }
 } catch (error) {
    console.log(error);
        res.json({success:false, message:error.message})
 }
}

const registerUser = async (req, res) => {
    try {
        const {name, email, password} = req.body

        const exists = await userModel.findOne({email})
        if(exists) {
            return res.json({success:false, message: "user already exists"})
        }
        //password valid check
        if(!validator.isEmail(email)){
                return res.json({success: false, message: "please enter a valid email"})
        }
         if(password.length < 8 ){
                return res.json({success: false, message: "please enter a strong password"})
        }

        //hashing password
        const salt = await bcrypt.genSalt(10)
        const hashedPassword = await bcrypt.hash(password, salt)

        const newUser = new userModel({
            name,
            email,
            password: hashedPassword
        })

        const user = await newUser.save()
         const token = createToken(user._id)

         res.json({success: true, token})
    } catch (error) {
        console.log(error);
        res.json({success:false, message:error.message})
    }
}

const adminLogin = async (req, res) => {
    try {
        const {email, password} = req.body;
        if(email === process.env.ADMIN_EMAIL && password === process.env.ADMIN_PASSWORD) {
            const token = jwt.sign(email+password, process.env.JWT_SECRET)
            return res.json({success: true, token})
        } else {
            return  res.json({success: false, message: 'Invalid admin credentials'})
        }
    } catch (error) {
         console.log(error);
        res.json({success:false, message:error.message})
    }
}



const serializeUser = (user) => ({
    _id: user._id,
    name: user.name || "",
    email: user.email || "",
    phone: user.phone || "",
    address: user.address || "",
    avatar: user.avatar || "",
});

const getUserProfile = async (req, res) => {
    try {
        const userId = req.userId || req.body?.userId;
        const user = await userModel.findById(userId).select("-password");
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }
        res.json({ success: true, user: serializeUser(user) });
    } catch (error) {
        console.error("Get User Profile Error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

const updateUserProfile = async (req, res) => {
    try {
        const userId = req.userId || req.body?.userId;
        const user = await userModel.findById(userId);
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const { name, phone, address, removeAvatar, currentPassword, newPassword } = req.body || {};

        if (name !== undefined) {
            const trimmedName = String(name).trim();
            if (!trimmedName) {
                return res.status(400).json({ success: false, message: "Name cannot be empty" });
            }
            user.name = trimmedName;
        }

        if (phone !== undefined) {
            user.phone = String(phone).trim();
        }

        if (address !== undefined) {
            user.address = String(address).trim();
        }

        if (req.file) {
            user.avatar = await uploadImageFile(req.file, req, "texhunt/avatars");
        } else if (removeAvatar === "true") {
            user.avatar = "";
        }

        if (newPassword) {
            if (!currentPassword) {
                return res.status(400).json({
                    success: false,
                    message: "Current password is required to set a new password",
                });
            }
            const isMatch = await bcrypt.compare(String(currentPassword), user.password);
            if (!isMatch) {
                return res.status(400).json({
                    success: false,
                    message: "Current password is incorrect",
                });
            }
            if (String(newPassword).length < 8) {
                return res.status(400).json({
                    success: false,
                    message: "New password must be at least 8 characters",
                });
            }
            const salt = await bcrypt.genSalt(10);
            user.password = await bcrypt.hash(String(newPassword), salt);
        }

        await user.save();

        res.json({
            success: true,
            message: "Profile updated successfully",
            user: serializeUser(user),
        });
    } catch (error) {
        console.error("Update User Profile Error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

const getOrCreateAdminProfile = async () => {
    let profile = await adminProfileModel.findOne({ adminKey: "primary" });
    if (!profile) {
        profile = await adminProfileModel.create({
            adminKey: "primary",
            name: "Master Admin",
            email: process.env.ADMIN_EMAIL || "admin@gmail.com",
            role: "Store Administrator",
            phone: "",
            bio: "",
            avatar: "",
            updatedAt: Date.now(),
        });
    }
    return profile;
};

const getAdminProfile = async (req, res) => {
    try {
        const profile = await getOrCreateAdminProfile();
        res.json({ success: true, profile });
    } catch (error) {
        console.error("Get Admin Profile Error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

const updateAdminProfile = async (req, res) => {
    try {
        const profile = await getOrCreateAdminProfile();
        const { name, email, role, phone, bio, removeAvatar } = req.body || {};

        if (name !== undefined) {
            const trimmedName = String(name).trim();
            if (!trimmedName) {
                return res.status(400).json({ success: false, message: "Name cannot be empty" });
            }
            profile.name = trimmedName;
        }

        if (email !== undefined) {
            const trimmedEmail = String(email).trim();
            if (trimmedEmail && !validator.isEmail(trimmedEmail)) {
                return res.status(400).json({ success: false, message: "Please enter a valid email" });
            }
            profile.email = trimmedEmail || profile.email;
        }

        if (role !== undefined) {
            profile.role = String(role).trim() || "Store Administrator";
        }

        if (phone !== undefined) {
            profile.phone = String(phone).trim();
        }

        if (bio !== undefined) {
            profile.bio = String(bio).trim();
        }

        if (req.file) {
            profile.avatar = await uploadImageFile(req.file, req, "texhunt/admin");
        } else if (removeAvatar === "true") {
            profile.avatar = "";
        }

        profile.updatedAt = Date.now();
        await profile.save();

        res.json({
            success: true,
            message: "Admin profile updated successfully",
            profile,
        });
    } catch (error) {
        console.error("Update Admin Profile Error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

export {
    loginUser,
    registerUser,
    adminLogin,
    getUserProfile,
    updateUserProfile,
    getAdminProfile,
    updateAdminProfile,
};