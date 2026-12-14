import { User } from "../models/user.model.js";
import { Project } from "../models/project.model.js"
import { ProjectMember } from "../models/projectMember.model.js"
import { Task } from "../models/task.model.js"
import { Subtask } from "../models/subtask.model.js"
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import mongoose from "mongoose"
import { AvailableUserRoles, UserRolesEnum } from "../utils/constant.js";

const getProjects = asyncHandler(async (req, res) => {
    const projects = await ProjectMember.aggregate([
        {
            // ProjectMember has a field named "project", not "projects"
            $match: {
                user: new mongoose.Types.ObjectId(req.user._id)
            }
        },
        {
            // this will add a column which will have array [{},{}]
            $lookup: {
                from: "projects",
                localField: "project",
                foreignField: "_id",
                as: "project",
                pipeline: [
                    {
                        $lookup: {
                            // count the members of every project
                            from: "projectmembers",
                            localField: "_id",
                            foreignField: "project",
                            as: "projectMembers"
                        }
                    },
                    {
                        $addFields: {
                            members: {
                                $size: "$projectMembers"
                            }
                        }
                    },
                    {
                        $project: {
                            _id: 1,
                            name: 1,
                            description: 1,
                            members: 1,
                            createdAt: 1,
                            createdBy: 1,
                        }
                    }
                ]
            }
        },
        {
            // drop memberships pointing to a project that no longer exists
            $unwind: "$project"
        },
        {
            $project: {
                project: 1,
                role: 1,
                _id: 0
            }
        }
    ])

    return res
        .status(200)
        .json(
            new ApiResponse(
                200,
                projects,
                "Project fetched Successfully"
            )
        )
})

const createProject = asyncHandler(async (req, res) => {
    const { name, description } = req.body;

    const newProject = await Project.create({
        name,
        description,
        // ok why mongoose beacause we want to store the actual mongodbId rather than string
        createdBy: new mongoose.Types.ObjectId(req.user._id)
    })

    await ProjectMember.create({
        // this is an object key, "user =" was an assignment to an undefined variable
        user: new mongoose.Types.ObjectId(req.user._id),
        project: new mongoose.Types.ObjectId(newProject._id),
        role: UserRolesEnum.ADMIN
    })

    return res
        .status(201)
        .json(
            new ApiResponse(
                201,
                newProject,
                "Project created successfully"
            )
        )
})

const updateProject = asyncHandler(async (req, res) => {
    const { name, description } = req.body
    const { projectId } = req.params

    const updatedProject = await Project.findByIdAndUpdate(
        projectId,
        {
            name, description
        },
        {
            new: true

        })

    if (!updatedProject) {
        throw new ApiError(404, "Project not found")
    }

    return res.status(200)
        .json(new ApiResponse(200, updatedProject, "Project updated successfully"))
})
const deleteProject = asyncHandler(async (req, res) => {
    const { projectId } = req.params;

    const deletedProject = await Project.findByIdAndDelete(projectId)

    // clean up everything that belongs to this project
    await ProjectMember.deleteMany({ project: new mongoose.Types.ObjectId(projectId) })
    const taskIds = (await Task.find({ project: new mongoose.Types.ObjectId(projectId) }).select("_id")).map((task) => task._id)
    await Subtask.deleteMany({ task: { $in: taskIds } })
    await Task.deleteMany({ project: new mongoose.Types.ObjectId(projectId) })

    if (!deletedProject) {
        throw new ApiError(404, "Project not found");
    }
    return res
        .status(200)
        .json(new ApiResponse(200, deletedProject, "Project deleted successfully"));
})

const getProjectById = asyncHandler(async (req, res) => {
    const { projectId } = req.params

    const project = await Project.findById(projectId)

    if (!project) {
        throw new ApiError(404, "Project not found")
    }

    return res
        .status(200)
        .json(
            new ApiResponse(
                200,
                project,
                "project fetched successfully"
            )
        )
})


const getProjectMembers = asyncHandler(async (req, res) => {
    const { projectId } = req.params

    const project = await Project.findById(projectId)

    if (!project) {
        throw new ApiError(404, "project not found")
    }
    // Its stores data like in this format there are multiple documents are there which has project Id user
    // the documents live in the projectmembers collection, not in projects
    const projectMembers = await ProjectMember.aggregate([
        {
            $match: {
                project: new mongoose.Types.ObjectId(projectId)
            }
        },
        {
            $lookup: {
                from: "users",
                localField: "user",
                foreignField: "_id",
                as: "user",
                pipeline: [{
                    $project: {
                        _id: 1,
                        username: 1,
                        fullName: 1,
                        avatar: 1,
                    }
                }]
            }
        },
        {
            $addFields: {
                user: {
                    $arrayElemAt: ["$user", 0],
                }
            }
        },
        {
            $project: {
                project: 1,
                user: 1,
                role: 1,
                createdAt: 1,
                updatedAt: 1,
                _id: 0,
            },
        }
    ])

    return res
        .status(200)
        .json(new ApiResponse(200, projectMembers, "Project members fetched"));
})
const addMembersToProject = asyncHandler(async (req, res) => {
    // the logic is very simple the if the doc exists add role else create a document

    const { email, role } = req.body
    const { projectId } = req.params

    const user = await User.findOne({ email })
    if (!user) {
        throw new ApiError(404, "User not found")
    }

    const project = await Project.findById(projectId)
    if (!project) {
        throw new ApiError(404, "Project not found")
    }

    // ProjectMember holds the project+user+role document, so it has to be used here
    const projectMember = await ProjectMember.findOneAndUpdate(
        {
            project: new mongoose.Types.ObjectId(projectId),
            // we have added user becase we are looking for project and user combo
            user: new mongoose.Types.ObjectId(user._id)
        },
        {
            project: new mongoose.Types.ObjectId(projectId),
            user: new mongoose.Types.ObjectId(user._id),
            role: role
        },
        {
            new: true,
            upsert: true,
            setDefaultsOnInsert: true
        }
    )

    return res
        .status(201)
        .json(
            new ApiResponse(
                201,
                projectMember,
                "Project member added successfully"
            )
        )
})
const updateMembersRole = asyncHandler(async (req, res) => {
    const { projectId, userId } = req.params;
    const { newRole } = req.body;

    if (!AvailableUserRoles.includes(newRole)) {
        throw new ApiError(400, "Invalid Role")
    }

    let projectMember = await ProjectMember.findOne({
        project: new mongoose.Types.ObjectId(projectId),
        user: new mongoose.Types.ObjectId(userId),
    });

    if (!projectMember) {
        throw new ApiError(400, "Project member not found");
    }

    projectMember = await ProjectMember.findByIdAndUpdate(
        projectMember._id,
        {
            role: newRole,
        },
        { new: true },
    );

    if (!projectMember) {
        throw new ApiError(400, "Project member not found");
    }

    return res
        .status(200)
        .json(
            new ApiResponse(
                200,
                projectMember,
                "Project member role updated successfully",
            ),
        );


})
const removeMember = asyncHandler(async (req, res) => {
    const { projectId, userId } = req.params

    // "let" because the variable is reassigned below
    let projectMember = await ProjectMember.findOne(
        {
            project: new mongoose.Types.ObjectId(projectId),
            user: new mongoose.Types.ObjectId(userId)
        }
    )
    if (!projectMember) {
        throw new ApiError(400, "Project member not found")
    }
    projectMember = await ProjectMember.findByIdAndDelete(projectMember._id);

    if (!projectMember) {
        throw new ApiError(400, "Project member not found");
    }

    return res
        .status(200)
        .json(
            new ApiResponse(
                200,
                projectMember,
                "Project member deleted successfully",
            ),
        );

})


export {
    getProjects,
    createProject,
    getProjectById,
    getProjectMembers,
    addMembersToProject,
    updateMembersRole,
    removeMember,
    updateProject,
    deleteProject
}
