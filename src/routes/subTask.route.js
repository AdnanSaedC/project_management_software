import { Router } from "express";
import { validator } from "../middlewares/validator.middleware.js";
import { createSubTask } from "../controller/task.controller.js";
import { subTaskValidator } from "../validators/index.js";
import { verifyTaskPermission } from "../middlewares/auth.middlewares.js";
import { UserRolesEnum } from "../utils/constant.js";

// mergeParams is required so that projectId and taskId from the parent router are visible here
export const subTaskRouter = Router({ mergeParams: true });

// a member who is assigned the task is allowed (verifyTaskPermission lets assignees through)
subTaskRouter.route("/")
    .post(
        verifyTaskPermission([UserRolesEnum.ADMIN, UserRolesEnum.PROJECT_ADMIN]),
        subTaskValidator(),
        validator,
        createSubTask
    );
