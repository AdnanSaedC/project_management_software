import { Router } from "express";
import {
    createNote,
    getNotes,
    getNoteById,
    updateNote,
    deleteNote,
} from "../controller/notes.controller.js";
import { validator } from "../middlewares/validator.middleware.js";
import { noteValidator } from "../validators/index.js";
import { verifyJWT, verifyNotesPermission, verifyNotesProjectPermission } from "../middlewares/auth.middlewares.js";
import { UserRolesEnum } from "../utils/constant.js";

const router = Router();

// every note route requires a logged in user
router.use(verifyJWT);

// notes are project scoped, so only members of the project can read or write them
// (any role: admin, project_admin or member)
router.route("/:projectId")
    .get(verifyNotesProjectPermission(), getNotes)
    .post(verifyNotesProjectPermission(), noteValidator(), validator, createNote);

router.route("/:projectId/:noteId")
    .get(verifyNotesPermission([UserRolesEnum.PROJECT_ADMIN, UserRolesEnum.ADMIN]), validator, getNoteById)
    .put(verifyNotesPermission([UserRolesEnum.PROJECT_ADMIN, UserRolesEnum.ADMIN]), noteValidator(), validator, updateNote)
    .delete(verifyNotesPermission([UserRolesEnum.PROJECT_ADMIN, UserRolesEnum.ADMIN]), validator, deleteNote);

export default router;
