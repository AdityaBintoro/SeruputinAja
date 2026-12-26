import express from 'express'
import cors from 'cors'
import authRouter from './routes/auth.js'
import orderRouter from './routes/orders.js'
import menuRouter from './routes/menu.js'
import paymentRouter from './routes/payments.js'
import categoriesRouter from './routes/categories.js'
import usersRouter from './routes/users.js'
import { pool } from './config/db.js'
import { fileURLToPath } from 'node:url'

const app = express()

app.use(cors({ origin: 'http://localhost:5173' }))
app.use(express.json({ limit: '8mb' }))
app.use(
  '/uploads',
  express.static(fileURLToPath(new URL('./public/uploads/', import.meta.url)))
)

app.use(authRouter)
app.use(orderRouter)
app.use(menuRouter)
app.use(paymentRouter)
app.use(categoriesRouter)
app.use(usersRouter)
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