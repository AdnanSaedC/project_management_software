import multer from "multer";

const storage = multer.diskStorage({
    // What is happening here is very simple. When Express gets the file, it will call the multer object, which will call this, which will call the destination function, and this function will call this callback function. The destination function will call the callback function. The job of the callback function is: if there is no error, then save the particular file in this particular directory and return the saved path. 
    destination: function (req, file, callBack) {
        callBack(null, `./public/images`)
    },
    filename: function (req, file, callBack) {
        // Date.now() - file.originalname was NaN, so every upload got the same broken name
        callBack(null, `${Date.now()}-${file.originalname.replace(/\s+/g, "_")}`)
    }
})

export const upload = multer({
    storage,
    limits: {
        fileSize: 1 * 1000 * 1000,
    }
})