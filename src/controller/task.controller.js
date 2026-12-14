import { User } from "../models/user.model.js";
import { Project } from "../models/project.model.js";
import { Task } from "../models/task.model.js"
import { Subtask } from "../models/subtask.model.js"

import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import mongoose from "mongoose";
import { AvailableUserRoles, UserRolesEnum } from "../utils/constant.js";

// the url is /:projectId so the project id is available on req.params
const getTasks = asyncHandler(async (req, res) => {
    const { projectId } = req.params;
    const project = await Project.findById(projectId);

    if (!project) {
        throw new ApiError(404, "Project not found");
    }

    const tasks = await Task.find({ project: new mongoose.Types.ObjectId(projectId) }).populate("assignedTo", "avatar username fullName");

    return res.status(200).json(new ApiResponse(200, tasks, "Tasks fetched successfully"));
})

const createTask = asyncHandler(async (req, res) => {
    const { title, description, assignedTo, status } = req.body;
    const { projectId } = req.params;

    const project = await Project.findById(new mongoose.Types.ObjectId(projectId))

    if (!project) {
        throw new ApiError(404, "Project not found");
    }

    const files = req.files || [];

    const attachments = files.map((file) => {
        return {
            // multer stores the file with file.filename, not with file.originalname
            url: `${process.env.SERVER_URL}/images/${file.filename}`,
            mimeType: file.mimetype,
            size: file.size
        }
    })

    const newTask = await Task.create({
        title,
        description,
        project: new mongoose.Types.ObjectId(projectId),
        assignedTo: assignedTo
            ? new mongoose.Types.ObjectId(assignedTo)
            : undefined,
        status,
        assignedBy: new mongoose.Types.ObjectId(req.user._id),
        attachments,
    })

    return res.status(201)
        .json(
            new ApiResponse(201, newTask, "Task created successfully")
        )
})


const getTaskById = asyncHandler(async (req, res) => {
    const { taskId } = req.params;

    const task = await Task.aggregate([
        {
            $match: {
                _id: new mongoose.Types.ObjectId(taskId),
            },
        },
        {
            $lookup: {
                from: "users",
                localField: "assignedTo",
                foreignField: "_id",
                as: "assignedTo",
                pipeline: [
                    {
                        // $project is required here, a bare {_id:1,...} is not a valid stage
                        $project: {
                            _id: 1,
                            username: 1,
                            fullName: 1,
                            avatar: 1,
                        },
                    },
                ],
            },
        },
        {
            $lookup: {
                from: "subtasks",
                localField: "_id",
                foreignField: "task",
                as: "subtasks",
                pipeline: [
                    {
                        $lookup: {
                            from: "users",
                            localField: "createdBy",
                            foreignField: "_id",
                            as: "createdBy",
                            pipeline: [
                                {
                                    $project: {
                                        _id: 1,
                                        username: 1,
                                        fullName: 1,
                                        avatar: 1,
                                    },
                                },
                            ],
                        },
                    },
                    {
                        $addFields: {
                            createdBy: {
                                $arrayElemAt: ["$createdBy", 0],
                            },
                        },
                    },
                ],
            },
        },
        {
            $addFields: {
                assignedTo: {
                    // array,select the element at this index
                    $arrayElemAt: ["$assignedTo", 0],
                },
            },
        },
    ]);

    if (!task || task.length === 0) {
        throw new ApiError(404, "Task not found");
    }
    return res
        .status(200)
        .json(new ApiResponse(200, task[0], "Task fetched successfully"));
})

const updateTask = asyncHandler(async (req, res) => {
    //chai
    const { title, description, assignedTo, status } = req.body;
    const { taskId } = req.params;

    const files = req.files || [];

    const updatePayload = {
        title,
        description,
        status,
    }

    if (assignedTo) {
        updatePayload.assignedTo = new mongoose.Types.ObjectId(assignedTo)
    }

    // only replace attachments when new files were actually uploaded,
    // otherwise a normal update would wipe the existing attachments
    if (files.length > 0) {
        updatePayload.attachments = files.map((file) => {
            return {
                url: `${process.env.SERVER_URL}/images/${file.filename}`,
                mimeType: file.mimetype,
                size: file.size
            }
        })
    }

    const updatedTask = await Task.findByIdAndUpdate(new mongoose.Types.ObjectId(taskId), updatePayload, { new: true });

    if (!updatedTask) {
        throw new ApiError(404, "Task not found");
    }

    return res.status(200).json(new ApiResponse(200, updatedTask, "Task updated successfully"));
});
const deleteTask = asyncHandler(async (req, res) => {
    //chai
    const { taskId } = req.params;
    if (!taskId) {
        throw new ApiError(400, "Task ID is required");
    }

    const deletedTask = await Task.findByIdAndDelete(new mongoose.Types.ObjectId(taskId));
    // subtasks of a deleted task should not stay orphaned
    await Subtask.deleteMany({ task: new mongoose.Types.ObjectId(taskId) });

    if (!deletedTask) {
        throw new ApiError(404, "Task not found");
    }

    return res.status(200).json(new ApiResponse(200, deletedTask, "Task deleted successfully"));
});
const createSubTask = asyncHandler(async (req, res) => {
    const { taskId } = req.params;
    const { title } = req.body;
    const user = req.user._id;

    const task = await Task.findById(new mongoose.Types.ObjectId(taskId));

    if (!task) {
        throw new ApiError(404, "Task not found");
    }
    if (!title || title.trim() === "") {
        throw new ApiError(400, "Subtask title is required");
    }

    const newSubTask = await Subtask.create({
        title,
        task: new mongoose.Types.ObjectId(taskId),
        createdBy: new mongoose.Types.ObjectId(user)
    });
    if (!newSubTask) {
        throw new ApiError(500, "Failed to create subtask");
    }
    return res.status(201).json(new ApiResponse(201, newSubTask, "Subtask created successfully"));
});
const updateSubTask = asyncHandler(async (req, res) => {
    const { subTaskId } = req.params;
    const subTask = await Subtask.findById(new mongoose.Types.ObjectId(subTaskId));

    if (!subTask) {
        throw new ApiError(404, "Subtask not found");
    }

    const { title, isCompleted } = req.body;
    const updatedSubTask = await Subtask.findByIdAndUpdate(
        new mongoose.Types.ObjectId(subTaskId),
        { title, isCompleted },
        { new: true }
    );

    if (!updatedSubTask) {
        throw new ApiError(404, "Subtask not found");
    }

    return res.status(200).json(new ApiResponse(200, updatedSubTask, "Subtask updated successfully"));
});
const deleteSubTask = asyncHandler(async (req, res) => {
    const { subTaskId } = req.params;
    const subTask = await Subtask.findById(new mongoose.Types.ObjectId(subTaskId));

    if (!subTask) {
        throw new ApiError(404, "Subtask not found");
    }

    const deletedSubTask = await Subtask.findByIdAndDelete(new mongoose.Types.ObjectId(subTaskId));

    if (!deletedSubTask) {
        throw new ApiError(500, "Failed to delete subtask");
    }

    return res.status(200).json(new ApiResponse(200, deletedSubTask, "Subtask deleted successfully"));
});

export {
    createSubTask,
    createTask,
    deleteTask,
    deleteSubTask,
    getTaskById,
    getTasks,
    updateSubTask,
    updateTask,
};
