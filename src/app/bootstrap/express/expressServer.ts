import express, { Router } from 'express'
import cors from 'cors'
import { Express, NextFunction, Response, Request } from "express";
import { handleExpressError } from '../exceptions/handleExpressError';

export function expressServer(app: Express, PORT: number) {
const router = Router()

    app.use(cors({
        origin: '*',
        credentials: true,
    }));

    app.use(express.json()) //to parse incoming JSON requests
    app.use(express.urlencoded({ extended: true })) //to parse incoming URL-encoded requests

    app.use(handleExpressError)

// Define a simple route to check if the server is running
app.get('/', async (req: Request, res: Response) => {
    res.json({ message: "server is up" })
})

// Start the server and listen on the specified port
app.listen(PORT, () => {
    console.log(`Express server is running at http://localhost:${PORT}`)
})



}