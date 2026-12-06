import express from 'express';
import {
  loginUser,
  registerUser,
  adminLogin,
  getUserProfile,
  updateUserProfile,
  getAdminProfile,
  updateAdminProfile,
} from '../controllers/userController.js';
import authUser from '../middleware/auth.js';
import adminAuth from '../middleware/adminAuth.js';
import upload from '../middleware/multer.js';

const userRouter = express.Router();

userRouter.post('/register', registerUser);
userRouter.post('/login', loginUser);
userRouter.post('/admin', adminLogin);

// User Profile
userRouter.get('/profile', authUser, getUserProfile);
userRouter.put('/profile', authUser, upload.single('avatar'), updateUserProfile);

// Admin Profile
userRouter.get('/admin/profile', adminAuth, getAdminProfile);
userRouter.put('/admin/profile', adminAuth, upload.single('avatar'), updateAdminProfile);

export default userRouter;