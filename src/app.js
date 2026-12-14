import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
//we have named it diffrently here


const app = express();


//lets us initialize our express server to handle
//cross origin share resource error

//use is nothing but config the middle ware
//it preprocess the req,authorize and stops mth fishy reaching the server

app.use(express.json({ limit: "16kb" }));

/**
 * all the codes run in the server
 * the client does not access to them
*
* all the files in the folder can be accessible by client using get,post method
*/
app.use(express.static("public"));

//this is to handle the encoded data which comes from forms etc
//extended means that we can handle nested objects or complex objects
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
app.use(cookieParser())

//cors configuration
app.use(
    cors({
        origin: process.env.CORS_ORIGIN || "http://localhost:3000",
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
    }),
);

import healthCheckFromRouterFolder from "./routes/healthcheck.route.js"

//routing allowed
app.use("/api/v1/healthcheck", healthCheckFromRouterFolder)
//look here we are using app.use 
/**because we want to attach everything after this base url(api/v1/...)
 * if we do it here then we have to write api/v1... multiple times which we dont want
 * and it makes thing messeier
 * 
 * if you to healthCheckFromRouterfolder we will use only get menthod there
 * its just abstarction 
 * u can also do some calculations if you want inside get no one is stopping u
 */



import authRoute from "../src/routes/auth.route.js"
app.use("/api/v1/auth", authRoute);

import projectRouter from "./routes/project.route.js"
app.use("/api/v1/project", projectRouter)

import taskRouter from "./routes/task.route.js"
app.use("/api/v1/tasks", taskRouter);

import notesRouter from "./routes/notes.route.js"
app.use("/api/v1/notes", notesRouter);

app.get("/", (req, res) => {
    res.send("Hello World!");
});

// unknown route -> JSON 404 instead of express default HTML
app.use((req, res) => {
    res.status(404).json({
        statusCode: 404,
        success: false,
        message: `Route not found: ${req.method} ${req.originalUrl}`,
        data: null,
        errors: [],
    });
});

// global error handler. without this every thrown ApiError becomes an HTML 500
app.use((err, req, res, next) => {
    let statusCode = err.statusCode || 500;
    let message = err.message || "Internal server error";
    let errors = err.errors || [];

    // mongoose duplicate key (e.g. same project name or email)
    if (err.code === 11000) {
        statusCode = 409;
        message = `Duplicate value for: ${Object.keys(err.keyValue || {}).join(", ")}`;
    }
    // mongoose schema validation
    if (err.name === "ValidationError") {
        statusCode = 400;
        errors = Object.values(err.errors || {}).map((e) => ({ [e.path]: e.message }));
    }
    // invalid object id in a url param
    if (err.name === "CastError") {
        statusCode = 400;
        message = `Invalid value for: ${err.path}`;
    }
    // new mongoose.Types.ObjectId("bad") throws a BSONError before mongoose can wrap it
    if (err.name === "BSONError" || err.name === "BSONTypeError") {
        statusCode = 400;
        message = "Invalid id in request";
    }

    return res.status(statusCode).json({
        statusCode,
        success: false,
        message,
        data: null,
        errors,
        stack: process.env.NODE_ENV === "production" ? undefined : err.stack,
    });
});




//credentials is to access cookies and other things
export default app;
