const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
    {
        fullName: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 100
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        mobile: {
            type: String,
            required: true,
            trim: true
        },

        passwordHash: {
            type: String,
            required: true
        },

        emailVerified: {
            type: Boolean,
            default: false
        },

        mobileVerified: {
            type: Boolean,
            default: false
        },

        mfaEnabled: {
            type: Boolean,
            default: false
        },

        mfaMethod: {
            type: String,
            enum: ["authenticator", "sms", "email", null],
            default: null
        },

        mfaSecret: {
            type: String,
            default: null
        },

        failedLoginAttempts: {
            type: Number,
            default: 0
        },

        lockUntil: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("User", userSchema);