import mongoose, { Schema } from "mongoose";
import { AvailableTaskStatus, TaskStatusEnum } from "../utils/constant.js";

const taskSchema = new Schema({
    title: {
        type: String,
        required: true,
        trim: true
    }, description: String,
    project: {
        type: Schema.Types.ObjectId,
        ref: "Project",
        required: true,
    },
    assignedTo: {
        type: Schema.Types.ObjectId,
        ref: "User",
    },
    assignedBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
    },
    status: {
        type: String,
        enum: AvailableTaskStatus,
        default: TaskStatusEnum.TODO,
    },
    attachments: {
        // this means we are going to store array of values here
        type: [{
            url: String,
            mimeType: String,
            size: Number
        }],
        // its going to be an empty array
        default: []
    }
}, { timestamps: true })

export const Task = mongoose.model("Task", taskSchema);
