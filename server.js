import express from 'express'
import cors from 'cors'
import authRouter from './routes/auth.js'
import orderRouter from './routes/orders.js'
import menuRouter from './routes/menu.js'
import paymentRouter from './routes/payments.js'
import { pool } from './config/db.js' 

const app = express()

app.use(cors({ origin: 'http://localhost:5173' }))
app.use(express.json())

app.use(authRouter)
app.use(orderRouter)
app.use(menuRouter)
app.use(paymentRouter)
async function testDbConnection() {
  try {
    await pool.query('SELECT NOW()')
    console.log('sudah terkoneksi')
  } catch (err) {
    console.error('gagal terkoneksi:', err.message)
  }
}

testDbConnection()

app.listen(3001, () => {
  console.log('Server Express jalan di http://localhost:3001')
})