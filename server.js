import express from 'express'
import cors from 'cors'
import authRouter from './routes/auth.js'
import orderRouter from './routes/orders.js'

const app = express()

app.use(cors({ origin: 'http://localhost:5173' }))
app.use(express.json())

app.use(authRouter)
app.use(orderRouter)


app.listen(3001, () => {
    console.log('Server Express jalan di http://localhost:3001')
})