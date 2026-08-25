require("dotenv").config();
const bcrypt = require("bcryptjs");
const OtpChallenge = require("../models/OtpChallenge");
const { generateOTP, generateChallengeId } = require("../utils/otp");

const createOtpChallenge = async (userId, channel, recipientAddress = null) => {
    const otp = generateOTP();

    const otpHash = await bcrypt.hash(otp, 10);
    const challengeId = generateChallengeId();
    const expiresAt = new Date(Date.now() + 3 * 60 * 1000);

    // Make any previous active unverified OTP challenge for this user & channel invalid/unusable
    await OtpChallenge.updateMany(
        { userId, channel, verified: false },
        { $set: { expiresAt: new Date(0) } }
    );

    const challenge = await OtpChallenge.create({
        challengeId,
        userId,
        channel,
        otpHash,
        expiresAt,
        attempts: 0,
        maxAttempts: 3,
        verified: false
    });

    const isDebug = process.env.OTP_DEBUG === "true" || process.env.NODE_ENV !== "production";
    if (isDebug) {
        const isSms = String(channel).toLowerCase() === "sms";
        const header = isSms
            ? "[SECUREID SMS OTP - DEVELOPMENT ONLY]"
            : "[SECUREID EMAIL OTP - DEVELOPMENT ONLY]";
        const destination = recipientAddress || userId;

        console.log("\n==================================================");
        console.log(header);
        console.log(`To: ${destination}`);
        console.log(`OTP: ${otp}`);
        console.log(`Challenge ID: ${challengeId}`);
        console.log(`Expires: ${expiresAt.toISOString()}`);
        console.log("==================================================\n");
    }

    return {
        challengeId,
        expiresAt
    };
};

module.exports = {
    createOtpChallenge
};