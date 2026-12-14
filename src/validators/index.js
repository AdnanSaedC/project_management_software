import { body } from "express-validator";
import { AvailableUserRoles, AvailableTaskStatus } from "../utils/constant.js"

const userRegisterValidator = () => {
    return [
        body("email")
            .trim()
            .notEmpty()
            .withMessage("Please provide an email")
            .isEmail()
            .withMessage("Please provide a correct email"),
        body("username")
            .trim()
            .notEmpty()
            .withMessage("Please provide a username")
            .isLowercase()
            .withMessage("please provide a valid username")
            .isLength({ min: 3 })
            .withMessage("min length should be 3"),
        body("password")
            .trim()
            .notEmpty()
            .withMessage("Password is incorrect"),
        body("username")
            .optional()
            .trim()
    ]
}

const userLoginValidator = () => {
    return [
        body("email")
            .trim().notEmpty()
            .withMessage("please give the email")
            .isEmail()
            .withMessage("Email format is wrong"),
        body("password")
            .trim().notEmpty()
            .withMessage("password is required")
    ]
}

const userChangeCurrentPasswordValidator = () => {
    return [
        body("oldPassword").notEmpty().withMessage("Old password is required"),
        body("newPassword").notEmpty().withMessage("New password is required"),
    ]
}

const userForgotPasswordValidator = () => {
    return [
        body("email").notEmpty().withMessage("Email is req")
            .isEmail().withMessage("Email Format is wrong")
    ]
}

const userResetForgotPasswordValidator = () => {
    return [
        body("newPassword").notEmpty().withMessage("Password is required")
    ]
}

const createProjectValidator = () => {
    return [
        body('name')
            .notEmpty()
            .withMessage("Name is required"),
        body("description")
            .notEmpty()
            .withMessage("description is required")
    ]
}

const subTaskValidator = () => {
    return [
        body('title')
            .notEmpty()
            .withMessage("Title is required")
    ]
}

const subTaskUpdateValidator = () => {
    return [
        body('title')
            .optional()
            .trim()
            .notEmpty()
            .withMessage("Title cannot be empty"),
        body('isCompleted')
            .optional()
            .isBoolean()
            .withMessage("isCompleted has to be boolean")
    ]
}
const taskValidator = () => {
    return [
        body('title')
            .notEmpty()
            .withMessage("Title is required")
            .trim(),
        body('description')
            .optional()
            .trim(),
        body('assignedTo')
            .optional()
            .isMongoId()
            .withMessage("AssignedTo must be a valid user id")
            .trim(),
        body('status')
            .optional()
            .isIn(AvailableTaskStatus)
            .withMessage("Status is invalid")
    ]
}

const noteValidator = () => {
    return [
        body('content')
            .notEmpty()
            .withMessage("Content is required")
            .trim()
    ]
}

const addMembertoProjectValidator = () => {
    return [
        body("email")
            .notEmpty()
            .withMessage("Email is required")
            .isEmail()
            .withMessage("Email is invalid"),
        body("role")
            .notEmpty()
            .withMessage("Role is required")
            .isIn(AvailableUserRoles)
            .withMessage("Role is invalid")
    ]
}

export {
    userRegisterValidator, userLoginValidator, userChangeCurrentPasswordValidator, userForgotPasswordValidator, userResetForgotPasswordValidator,
    addMembertoProjectValidator,
    createProjectValidator,
    taskValidator,
    subTaskValidator, subTaskUpdateValidator,
    noteValidator
}