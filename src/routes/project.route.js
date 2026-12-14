import { Router } from "express";
import {
    getProjects,
    createProject,
    getProjectById,
    getProjectMembers,
    addMembersToProject,
    updateMembersRole,
    removeMember,
    updateProject,
    deleteProject
} from "../controller/project.controller.js";
import { validator } from "../middlewares/validator.middleware.js";
import { createProjectValidator, addMembertoProjectValidator } from "../validators/index.js"
import { verifyJWT, verifyProjectPermission } from "../middlewares/auth.middlewares.js"
import { AvailableUserRoles, UserRolesEnum } from "../utils/constant.js"

const router = Router()

// no matter which route gets executed it will verifyu JWT
router.use(verifyJWT)

router
    .route("/")
    .get(getProjects)
    // what is happening is first middleware will check for body and then collect error then go to the route
    .post(createProjectValidator(), validator, createProject)

router
    .route("/:projectId")
    .get(verifyProjectPermission(AvailableUserRoles), getProjectById
    )
    .put(verifyProjectPermission([UserRolesEnum.ADMIN]), createProjectValidator(), validator, updateProject)
    .delete(verifyProjectPermission([UserRolesEnum.ADMIN]), deleteProject)

router
    .route("/:projectId/members")
    .get(getProjectMembers)
    .post(
        verifyProjectPermission([UserRolesEnum.ADMIN]),
        addMembertoProjectValidator(),
        validator,
        addMembersToProject
    );

router
    .route("/:projectId/members/:userId")
    .put(verifyProjectPermission([UserRolesEnum.ADMIN]), updateMembersRole)
    .delete(verifyProjectPermission([UserRolesEnum.ADMIN]), removeMember)

export default router;