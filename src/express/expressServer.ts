import express, { Router } from 'express'
import cors from 'cors'
import { Express, NextFunction, Response, Request } from "express";
import { handleExpressError } from '../app/bootstrap/exceptions/handleExpressError';

export function expressServer(app: Express, PORT: number) {
const router = Router()

    app.use(cors({
        origin: '*',
        credentials: true,
    }));

    app.use(express.json())
    app.use(express.urlencoded({ extended: true }))

    app.use(handleExpressError)






}