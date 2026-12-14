import mongoose from "mongoose";
import { Project } from "../models/project.model.js";
import { ProjectNote } from "../models/notes.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/api-error.js";
import { ApiResponse } from "../utils/api-response.js";

const createNote = asyncHandler(async (req, res) => {
    const { projectId } = req.params;
    const { content } = req.body;

    if (!projectId) throw new ApiError(400, "Project is required");
    if (!content || content.trim() === "") throw new ApiError(400, "Content is required");
    if (!mongoose.isValidObjectId(projectId)) throw new ApiError(400, "Invalid project id");

    const project = await Project.findById(projectId);

    if (!project) throw new ApiError(404, "Project not found");

    const note = await ProjectNote.create({
        project: new mongoose.Types.ObjectId(projectId),
        createdBy: new mongoose.Types.ObjectId(req.user._id),
        content: content.trim()
    })

    return res.status(201).json(new ApiResponse(201, note, "Note created successfully"));
})

const getNotes = asyncHandler(async (req, res) => {
    const { projectId } = req.params;

    if (!projectId) throw new ApiError(400, "Project is required");
    if (!mongoose.isValidObjectId(projectId)) throw new ApiError(400, "Invalid project id");

    // find() resolves to an array (maybe empty), never null, so an empty list is a 200, not a 404
    const notes = await ProjectNote.find({ project: new mongoose.Types.ObjectId(projectId) })
        .populate("createdBy", "username fullName email")
        .sort({ createdAt: -1 });

    return res.status(200).json(new ApiResponse(200, notes, "Notes retrieved successfully"));
})

const getNoteById = asyncHandler(async (req, res) => {
    const { projectId, noteId } = req.params;

    if (!noteId) throw new ApiError(400, "Note ID is required");
    if (!mongoose.isValidObjectId(noteId)) throw new ApiError(400, "Invalid note id");
    if (!mongoose.isValidObjectId(projectId)) throw new ApiError(400, "Invalid project id");

    // scoped to the project so a member cannot read a note from another project
    const note = await ProjectNote.findOne({
        _id: new mongoose.Types.ObjectId(noteId),
        project: new mongoose.Types.ObjectId(projectId),
    }).populate("createdBy", "username fullName email");

    if (!note) throw new ApiError(404, "Note not found");

    return res.status(200).json(new ApiResponse(200, note, "Note retrieved successfully"));
})

const updateNote = asyncHandler(async (req, res) => {
    const { projectId, noteId } = req.params;
    const { content } = req.body;

    if (!noteId) throw new ApiError(400, "Note ID is required");
    if (!content || content.trim() === "") throw new ApiError(400, "Content is required");
    if (!mongoose.isValidObjectId(noteId)) throw new ApiError(400, "Invalid note id");
    if (!mongoose.isValidObjectId(projectId)) throw new ApiError(400, "Invalid project id");

    const note = await ProjectNote.findOneAndUpdate(
        {
            _id: new mongoose.Types.ObjectId(noteId),
            project: new mongoose.Types.ObjectId(projectId),
        },
        { content: content.trim() },
        { new: true, runValidators: true }
    ).populate("createdBy", "username fullName email");

    if (!note) throw new ApiError(404, "Note not found");

    return res.status(200).json(new ApiResponse(200, note, "Note updated successfully"));
})

const deleteNote = asyncHandler(async (req, res) => {
    const { projectId, noteId } = req.params;

    if (!noteId) throw new ApiError(400, "Note ID is required");
    if (!mongoose.isValidObjectId(noteId)) throw new ApiError(400, "Invalid note id");
    if (!mongoose.isValidObjectId(projectId)) throw new ApiError(400, "Invalid project id");

    const note = await ProjectNote.findOneAndDelete({
        _id: new mongoose.Types.ObjectId(noteId),
        project: new mongoose.Types.ObjectId(projectId),
    });

    if (!note) throw new ApiError(404, "Note not found");

    return res.status(200).json(new ApiResponse(200, null, "Note deleted successfully"));
})

export {
    createNote,
    getNotes,
    getNoteById,
    updateNote,
    deleteNote,
}
