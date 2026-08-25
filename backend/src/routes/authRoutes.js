const express = require("express");

const {
    register,
    verifyEmailOtp,
    sendSmsOtp,
    verifySmsOtp,
    sendEmailOtp,
    setupMfa,
    verifyMfa,
    login,
    verifyLoginOtp,
    getMe,
    logout,
    issueToken,
    protectedRoute,
    getDevOtp
} = require("../controllers/authController");
const { requireSession, requireJwt } = require("../middleware/auth");

const router = express.Router();

router.post("/register", register);
router.post("/verify-email-otp", verifyEmailOtp);
router.post("/send-sms-otp", sendSmsOtp);
router.post("/verify-sms-otp", verifySmsOtp);

router.post("/send-email-otp", sendEmailOtp);
router.post("/setup-mfa", setupMfa);
router.post("/verify-mfa", verifyMfa);
router.post("/login", login);
router.post("/verify-login-otp", verifyLoginOtp);
router.get("/me", requireSession, getMe);
router.post("/logout", logout);
router.post("/token", requireSession, issueToken);
router.get("/protected", requireJwt, protectedRoute);
router.get("/dev/otp/:challengeId", getDevOtp);

module.exports = router;