import express from 'express'
import {
  allOrders,
  paymentHistory,
  placeOrder,
  updatePaymentStatus,
  updateStatus,
  userOrders,
} from '../controllers/orderController.js'
import adminAuth from '../middleware/adminAuth.js'
import authUser from '../middleware/auth.js'

const orderRouter = express.Router()
//admin feature
orderRouter.post('/list', adminAuth, allOrders)
orderRouter.post('/status', adminAuth, updateStatus)
orderRouter.post('/payments', adminAuth, paymentHistory)
orderRouter.post('/payment-status', adminAuth, updatePaymentStatus)


//Payment Feature

orderRouter.post('/place',authUser, placeOrder)
//orderRouter.post('/place',authUser, placeOrder)

//user feature

orderRouter.post('/userorders', authUser, userOrders)

export default orderRouter;