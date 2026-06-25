import express from 'express'
import 'dotenv/config'
import { bootStrapApp } from './app/bootstrap/index'

const app = express()



const PORT = parseInt(process.env.PORT as string) // Get the port number from environment variables and convert it to a number

bootStrapApp(app, PORT)

//This file's only job is to create the Express app and pass it down — keeping creation and initialization separated for clean, scalable code.