//the plan is to extract the info from accessToken and inject it in the request so that when request reaches the server we can verify the user

import jwt from 'jsonwebtoken';
import { User } from "../models/user.model.js"
import { ProjectMember } from "../models/projectMember.model.js"
import { Subtask } from "../models/subtask.model.js"
import { ApiError } from "../utils/api-error.js"
import { asyncHandler } from "../utils/asyncHandler.js"
import mongoose from 'mongoose';
import { Task } from '../models/task.model.js';
import { ProjectNote } from '../models/notes.model.js';
import { Project } from '../models/project.model.js';
import { AvailableUserRoles, UserRolesEnum } from '../utils/constant.js';

export const verifyJWT = asyncHandler(async (req, res, next) => {
    // cookies work in browsers, the Authorization header is the fallback for mobile/other clients
    const accessToken = req.cookies?.accessToken || req.header("Authorization")?.replace("Bearer ", "")

    if (!accessToken) {
        throw new ApiError(401, "No access token")
    }

    let decodedToken;
    try {
        decodedToken = jwt.verify(accessToken, process.env.ACCESS_TOKEN_SECRET);
    } catch (error) {
        throw new ApiError(401, "Invalid or expired access token");
    }

    const user = await User.findById(decodedToken?._id).select("-password -forgotPasswordToken -forgotPasswordExpiry -emailVerificationToken -emailVerificationExpiry")

    if (!user) {
        throw new ApiError(401, "Invalid Access token");
    }

    req.user = user
    //just adding another field in request
    next();
})

export const verifyProjectPermission = (roles = []) => {
    return asyncHandler(async (req, res, next) => {
        const { projectId } = req.params;

        if (!projectId) {
            throw new ApiError(400, "project id is missing");
        }

        const project = await ProjectMember.findOne({
            project: new mongoose.Types.ObjectId(projectId),
            user: new mongoose.Types.ObjectId(req.user._id),
        });

        if (!project) {
            throw new ApiError(403, "project not found or you are not a member");
        }

        const givenRole = project?.role;

        req.user.role = givenRole;

        if (!roles.includes(givenRole)) {
            throw new ApiError(
                403,
                "You do not have permission to perform this action",
            );
        }

        next();
    });
}

export const verifyTaskPermission = (roles = []) => {
    return asyncHandler(
        async (req, res, next) => {
            const { projectId, taskId } = req.params;

            if (!projectId || !taskId) {
                throw new ApiError(400, "Project Id or taskId is missing")
            }

            const task = await Task.findById(
                new mongoose.Types.ObjectId(taskId),
            )

            if (!task) {
                throw new ApiError(404, "Task not found")
            }

            // an assignee is allowed to touch their own task
            if (task.assignedTo?.equals(req.user._id)) {
                return next()
            }

            const project = await ProjectMember.findOne({
                project: new mongoose.Types.ObjectId(projectId),
                user: new mongoose.Types.ObjectId(req.user._id),
            })

            if (!project) {
                throw new ApiError(403, "Project not found or you are not a member")
            }

            const assignRole = project?.role;
            req.user.role = assignRole

            if (!roles.includes(assignRole)) {
                throw new ApiError(403, "Sorry you dont have permissions");
            }

            next()
        })
}

export const verifyNotesPermission = (roles = []) => {
    return asyncHandler(
        async (req, res, next) => {
            const { projectId, noteId } = req.params;

            if (!projectId || !noteId) {
                throw new ApiError(400, "Project Id or noteId is missing")
            }

            const note = await ProjectNote.findById(
                new mongoose.Types.ObjectId(noteId),
            )

            if (!note) {
                throw new ApiError(404, "Note not found")
            }

            // the note must belong to the project in the url, otherwise a member of
            // one project could reach a note that lives in another project
            if (!note.project.equals(projectId)) {
                throw new ApiError(404, "Note not found")
            }

            // the creator is allowed to touch their own note
            if (note.createdBy?.equals(req.user._id)) {
                return next()
            }

            const project = await ProjectMember.findOne({
                project: new mongoose.Types.ObjectId(projectId),
                user: new mongoose.Types.ObjectId(req.user._id),
            })

            if (!project) {
                throw new ApiError(403, "Project not found or you are not a member")
            }

            const assignRole = project?.role;
            req.user.role = assignRole

            if (!roles.includes(assignRole)) {
                throw new ApiError(403, "Sorry you dont have permissions");
            }

            next()
        })
}

// notes that live on the whole project (the note list + create note) have no noteId
// in the url, so verifyNotesPermission (which needs a noteId) cannot be used here.
//
// the check is done in this order:
//   1. the project creator is the admin of the project -> always allowed
//   2. otherwise look the user up in ProjectMember and read their role
//      - admin / project_admin -> always allowed
//      - member -> allowed only when the route accepts member
//   3. no ProjectMember row and not the creator -> 403
export const verifyNotesProjectPermission = (roles = AvailableUserRoles) => {
    return asyncHandler(
        async (req, res, next) => {
            const { projectId } = req.params;

            if (!projectId) {
                throw new ApiError(400, "project id is missing")
            }

            if (!mongoose.isValidObjectId(projectId)) {
                throw new ApiError(400, "Invalid project id")
            }

            const project = await Project.findById(projectId)

            if (!project) {
                throw new ApiError(404, "Project not found")
            }

            // 1. the creator of the project is always its admin, even if the
            // ProjectMember document is missing/inconsistent
            const isProjectOwner = project.createdBy.equals(req.user._id)

            // 2. not the owner, so the role has to come from the membership document
            const projectMember = isProjectOwner
                ? null
                : await ProjectMember.findOne({
                    project: new mongoose.Types.ObjectId(projectId),
                    user: new mongoose.Types.ObjectId(req.user._id),
                })

            const givenRole = isProjectOwner ? UserRolesEnum.ADMIN : projectMember?.role

            // 3. not the owner and not a member of this project
            if (!givenRole) {
                throw new ApiError(403, "Project not found or you are not a member")
            }

            req.user.role = givenRole

            // admins are allowed everywhere; a plain member only when the route lists member
            const isAdmin = givenRole === UserRolesEnum.ADMIN || givenRole === UserRolesEnum.PROJECT_ADMIN

            if (!isAdmin && roles.length > 0 && !roles.includes(givenRole)) {
                throw new ApiError(403, "Sorry you dont have permissions");
            }

            next()
        })
}

export const verifySubtaskPermission = (roles = []) => {
    return asyncHandler(
        async (req, res, next) => {
            const { projectId } = req.params;
            // route uses /:projectId/st/:subTaskId  (may also be called with subtaskId)
            const subtaskId = req.params.subTaskId || req.params.subtaskId;

            if (!projectId || !subtaskId) {
                throw new ApiError(400, "Project Id or Subtask Id is missing")
            }

            const subtask = await Subtask.findById(
                new mongoose.Types.ObjectId(subtaskId),
            )

            if (!subtask) {
                throw new ApiError(404, "Subtask not found")
            }

            // creator can always modify their own subtask
            if (subtask.createdBy?.equals(req.user._id)) {
                return next()
            }

            const project = await ProjectMember.findOne({
                project: new mongoose.Types.ObjectId(projectId),
                user: new mongoose.Types.ObjectId(req.user._id),
            })

            if (!project) {
                throw new ApiError(403, "Project not found or you are not a member")
            }

            const assignRole = project?.role;
            req.user.role = assignRole

            if (!roles.includes(assignRole)) {
                throw new ApiError(403, "Sorry you dont have permissions");
            }

            next()
        })
}
