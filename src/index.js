//you have import everything on the top
// "dotenv/config" has to be the FIRST import, otherwise app.js is evaluated
// before .env is loaded and process.env.CORS_ORIGIN etc. are undefined
import "dotenv/config";
import connectDB from "./db/index.js";
import app from "./app.js";

const port = process.env.PORT || 3000;

connectDB()
    .then(() => {
        app.listen(port, () => {
            console.log(`Example app listening on port ${port}`);
        });
    })
    .catch((error) => {
        console.error("Error", error);
        process.exit(1);
    });
