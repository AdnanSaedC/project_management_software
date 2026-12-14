import { validator } from "../middlewares/validator.middleware.js";
import { taskValidator, subTaskUpdateValidator } from "../validators/index.js"
import { verifyJWT, verifyProjectPermission, verifyTaskPermission, verifySubtaskPermission } from "../middlewares/auth.middlewares.js"
import { AvailableUserRoles, UserRolesEnum } from "../utils/constant.js"
import { Router } from "express";
import { subTaskRouter } from "./subTask.route.js";
import { upload } from "../middlewares/multer.middleware.js";

import {
    createSubTask,
    createTask,
    deleteTask,
    deleteSubTask,
    getTaskById,
    getTasks,
    updateSubTask,
    updateTask,
} from "../controller/task.controller.js";

const router = Router();

router.use(verifyJWT);

// all the task routes need the project id in the url so that the permission middlewares can use it
router.route("/:projectId")
    .get(verifyProjectPermission(AvailableUserRoles), getTasks)
    .post(
        verifyProjectPermission([UserRolesEnum.ADMIN, UserRolesEnum.PROJECT_ADMIN]),
        upload.array("attachments", 5),
        taskValidator(),
        validator,
        createTask
    );

router.route("/:projectId/t/:taskId")
    .get(verifyTaskPermission(AvailableUserRoles), getTaskById)
    .put(
        verifyTaskPermission([UserRolesEnum.ADMIN, UserRolesEnum.PROJECT_ADMIN]),
        upload.array("attachments", 5),
        taskValidator(),
        validator,
        updateTask
    )
    .delete(verifyTaskPermission([UserRolesEnum.ADMIN, UserRolesEnum.PROJECT_ADMIN]), deleteTask);

router.use("/:projectId/t/:taskId/subtasks", subTaskRouter);

router.route("/:projectId/st/:subTaskId")
    .patch(
        verifySubtaskPermission([UserRolesEnum.ADMIN, UserRolesEnum.PROJECT_ADMIN]),
        subTaskUpdateValidator(),
        validator,
        updateSubTask
    )
    .delete(
        verifySubtaskPermission([UserRolesEnum.ADMIN, UserRolesEnum.PROJECT_ADMIN]),
        deleteSubTask
    );

export default router;
