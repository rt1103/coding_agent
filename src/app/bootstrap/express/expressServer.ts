import express, { Router } from 'express'
import cors from 'cors'
import { Express, NextFunction, Response, Request } from "express";
import { handleExpressError } from '../exceptions/handleExpressError';
import passport from "passport"
import session from "express-session";
import { Strategy as GitHubStrategy } from "passport-github2"
import MongoStore from "connect-mongo"
import { UserService } from "../../services/UserService";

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


    // Configure session management
    const sess = {
        store: MongoStore.create({
            mongoUrl: process.env.DB_URL,
            collectionName: "sessions",
        }),
        secret: process.env.COOKIE_KEY as string,
        resave: false,
        saveUninitialized: true,
        cookie: { secure: false }
    }


    if (process.env.NODE_ENV === 'production') {
        app.set('trust proxy', 1)
        sess.cookie.secure = true
    }


    app.use(session(sess))
    app.use(passport.initialize())
    app.use(passport.session()) // This line is crucial for persistent login sessions. It allows Passport to serialize and deserialize user information across requests, enabling users to remain logged in as they navigate through different routes of the application.

    // --- GITHUB STRATEGY ---
    passport.use(
        new GitHubStrategy(
            {
                clientID: process.env.GITHUB_CLIENT_ID as string,
                clientSecret: process.env.GITHUB_CLIENT_SECRET as string,
                callbackURL: process.env.CALL_BACK_URL as string,
            },
            async (accessToken: string, refreshToken: string, profile: any, done: any) => {
                try {
                    const id = profile?.id;
                    const name = profile?.displayName;
                    const image = profile?.photos?.[0]?.value;

                    const userService = UserService.getInstance();
                    await userService.createUser({
                        id,
                        name,
                        image,
                        access_token: accessToken,
                        refresh_token: refreshToken
                    });
                    return done(null, { id, name, image }); //going to save the user data in the session, so that we can access it later in req.user
                } catch (error) {
                    return done(error);
                }
            }
        )
    )

    passport.serializeUser((user: any, done) => {
        done(null, user);
    });

    passport.deserializeUser(async (obj: any, done) => {
        try {
            done(null, obj);
        } catch (err) {
            done(err);
        }
    });


    //Instead of you writing a custom function to handle the request, you hand the request directly to Passport and tell it to use the "github" strategy you configured earlier.
    app.get(
        "/auth/github",
        passport.authenticate("github", {
            scope: ["user:email"],
        })
    )

    // This route is the callback URL that GitHub will redirect to after the user has authenticated. Passport will handle the authentication result and redirect accordingly.
    app.get(
        "/auth/github/callback",
        passport.authenticate("github", {
            failureRedirect: "/auth/login",
            successRedirect: process.env.FRONT_APP_URL,
        })
    )

    // This route allows users to log out. It uses Passport's logout method to terminate the session and then destroys the session data on the server. Finally, it clears the session cookie on the client side and sends a JSON response indicating that the user has been logged out successfully.
    app.get('/auth/logout', (req: Request, res: Response, next: NextFunction) => {
        req.logout((err) => {
            if (err) return next(err);
            req.session.destroy(() => {
                res.clearCookie('connect.sid'); //What it does: This tells the User's browser to delete the cookie named connect.sid. Why connect.sid? This is the default name express-session uses to store the Session ID on the browser.
                res.json({ message: 'Logged out successfully' });
            });
        });
    });

    // This route checks if the user is logged in by verifying if req.user exists. If the user is not logged in, it responds with a 401 status code and an error message. If the user is logged in, it responds with the user's information.
    app.get('/auth/me', (req: any, res: any) => {
        if (!req.user) return res.status(401).json({ error: 'Not logged in' });
        res.json(req.user);
    });



    // Start the server and listen on the specified port
    app.listen(PORT, () => {
        console.log(`Express server is running at http://localhost:${PORT}`)
    })




}