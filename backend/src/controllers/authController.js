const bcrypt = require("bcryptjs");

const User = require("../models/User");
const OtpChallenge = require("../models/OtpChallenge");

const { createOtpChallenge } = require("../services/otpService");

const register = async (req, res) => {
    try {
        const {
            fullName,
            email,
            mobile,
            password
        } = req.body;

        // Basic validation
        if (!fullName || !email || !mobile || !password) {
            return res.status(400).json({
                success: false,
                message: "All fields are required"
            });
        }

        // Password length
        const hasLength = password.length >= 8;
        const hasUpper = /[A-Z]/.test(password);
        const hasNumber = /[0-9]/.test(password);
        const hasSpecial = /[^A-Za-z0-9]/.test(password);

        if (!hasLength || !hasUpper || !hasNumber || !hasSpecial) {
            return res.status(400).json({
                success: false,
                message: "password must be Strong at least 8 characters, one uppercase letter, one number, and one special character"
            });
        }
        // Email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(email)) {
            return res.status(400).json({
                success: false,
                message: "Invalid email address"
            });
        }

        // Check existing user
        const existingUser = await User.findOne({
            email: email.toLowerCase()
        });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists"
            });
        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, 12);

        // Create user
        const user = await User.create({
            fullName,
            email: email.toLowerCase(),
            mobile,
            passwordHash,
            emailVerified: false,
            mobileVerified: false,
            mfaEnabled: false
        });

        console.log("[REGISTER FLOW] controller reached");
        console.log("[REGISTER FLOW] about to create email OTP");
        const challenge = await createOtpChallenge(
            user._id,
            "email",
            user.email
        );
        console.log("[REGISTER FLOW] email OTP challenge created:", challenge.challengeId);

        return res.status(201).json({
            success: true,
            message: "Registration started",
            userId: user._id,
            challengeId: challenge.challengeId,
            expiresAt: challenge.expiresAt
        });

    } catch (error) {
        console.error("Registration error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};
const verifyEmailOtp = async (req, res) => {
    try {
        const { challengeId, otp } = req.body;

        if (!challengeId || !otp) {
            return res.status(400).json({
                success: false,
                message: "Challenge ID and OTP are required"
            });
        }

        const challenge = await OtpChallenge.findOne({
            challengeId,
            channel: "email"
        });

        if (!challenge) {
            return res.status(404).json({
                success: false,
                message: "OTP challenge not found"
            });
        }

        // OTP already successfully used
        if (challenge.verified) {
            return res.status(400).json({
                success: false,
                message: "OTP has already been used"
            });
        }

        // Check expiry
        if (new Date() > challenge.expiresAt) {
            return res.status(400).json({
                success: false,
                message: "OTP has expired"
            });
        }

        // Check maximum attempts
        if (challenge.attempts >= challenge.maxAttempts) {
            return res.status(429).json({
                success: false,
                message: "Maximum OTP attempts exceeded"
            });
        }

        // Compare entered OTP with stored hash
        const isValid = await bcrypt.compare(
            otp,
            challenge.otpHash
        );

        // Wrong OTP
        if (!isValid) {
            challenge.attempts += 1;
            await challenge.save();

            const attemptsRemaining =
                challenge.maxAttempts - challenge.attempts;

            return res.status(400).json({
                success: false,
                message: "Invalid OTP",
                attemptsRemaining
            });
        }

        // Mark challenge as used
        challenge.verified = true;
        await challenge.save();

        // Mark user's email as verified
        const user = await User.findById(challenge.userId);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        user.emailVerified = true;
        await user.save();

        return res.status(200).json({
            success: true,
            message: "Email verified successfully",
            userId: user._id
        });

    } catch (error) {
        console.error("Email OTP verification error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};
const sendSmsOtp = async (req, res) => {
    try {
        const { userId } = req.body;

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: "User ID is required"
            });
        }

        // Find user
        const user = await User.findById(userId);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        // Email must be verified first
        if (!user.emailVerified) {
            return res.status(400).json({
                success: false,
                message: "Email must be verified first"
            });
        }

        // Mobile already verified
        if (user.mobileVerified) {
            return res.status(400).json({
                success: false,
                message: "Mobile number is already verified"
            });
        }

        // Create SMS OTP challenge
        const challenge = await createOtpChallenge(
            user._id,
            "sms",
            user.mobile
        );

        return res.status(200).json({
            success: true,
            message: "SMS OTP sent successfully",
            challengeId: challenge.challengeId,
            expiresAt: challenge.expiresAt
        });

    } catch (error) {
        console.error("Send SMS OTP error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};
const verifySmsOtp = async (req, res) => {
    try {
        const { challengeId, otp } = req.body;

        if (!challengeId || !otp) {
            return res.status(400).json({
                success: false,
                message: "Challenge ID and OTP are required"
            });
        }

        const challenge = await OtpChallenge.findOne({
            challengeId,
            channel: "sms"
        });

        if (!challenge) {
            return res.status(404).json({
                success: false,
                message: "SMS OTP challenge not found"
            });
        }

        // OTP already used
        if (challenge.verified) {
            return res.status(400).json({
                success: false,
                message: "OTP has already been used"
            });
        }

        // OTP expired
        if (new Date() > challenge.expiresAt) {
            return res.status(400).json({
                success: false,
                message: "OTP has expired"
            });
        }

        // Maximum attempts
        if (challenge.attempts >= challenge.maxAttempts) {
            return res.status(429).json({
                success: false,
                message: "Maximum OTP attempts exceeded"
            });
        }

        // Compare OTP with hash
        const isValid = await bcrypt.compare(
            otp,
            challenge.otpHash
        );

        if (!isValid) {
            challenge.attempts += 1;
            await challenge.save();

            return res.status(400).json({
                success: false,
                message: "Invalid OTP",
                attemptsRemaining:
                    challenge.maxAttempts - challenge.attempts
            });
        }

        // Mark OTP as used
        challenge.verified = true;
        await challenge.save();

        // Find user
        const user = await User.findById(challenge.userId);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        // Complete mobile verification
        user.mobileVerified = true;

        await user.save();

        return res.status(200).json({
            success: true,
            message: "Mobile verified successfully",
            mfaEnabled: user.mfaEnabled,
            userId: user._id
        });

    } catch (error) {
        console.error("SMS OTP verification error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

const { generateMfaSecret, verifyTotpCode } = require('../services/mfaService');
const { generateToken } = require('../services/jwtService');

const sendEmailOtp = async (req, res) => {
    try {
        const { userId } = req.body;
        if (!userId) return res.status(400).json({ success: false, message: 'User ID is required' });

        const user = await User.findById(userId);
        if (!user) return res.status(404).json({ success: false, message: 'User not found' });

        console.log("[RESEND EMAIL FLOW] controller reached for userId:", userId);
        const challenge = await createOtpChallenge(user._id, 'email', user.email);
        console.log("[RESEND EMAIL FLOW] email OTP challenge created:", challenge.challengeId);
        return res.status(200).json({ success: true, message: 'Email OTP sent successfully', challengeId: challenge.challengeId, expiresAt: challenge.expiresAt });
    } catch (err) {
        console.error("Send Email OTP error:", err);
        return res.status(500).json({ success: false, message: 'Server error' });
    }
};

const setupMfa = async (req, res) => {
    try {
        const { userId } = req.body;
        if (!userId) return res.status(400).json({ success: false, message: 'User ID is required' });

        const user = await User.findById(userId);
        if (!user) return res.status(404).json({ success: false, message: 'User not found' });

        if (!user.emailVerified || !user.mobileVerified) {
            return res.status(400).json({ success: false, message: 'Email and mobile must be verified first' });
        }

        let secret = user.mfaSecret;
        let otpauthUrl, qrDataUrl;

        if (!secret) {
            const mfaData = await generateMfaSecret(user.email);
            secret = mfaData.secret;
            otpauthUrl = mfaData.otpauthUrl;
            qrDataUrl = mfaData.qrDataUrl;

            user.mfaSecret = secret;
            await user.save();
        } else {
            const mfaData = await generateMfaSecret(user.email, secret);
            otpauthUrl = mfaData.otpauthUrl;
            qrDataUrl = mfaData.qrDataUrl;
        }

        return res.status(200).json({
            success: true,
            secret,
            otpauthUrl,
            qrCode: qrDataUrl,
            qrDataUrl
        });
    } catch (err) {
        console.error("Setup MFA error:", err);
        return res.status(500).json({ success: false, message: 'Server error' });
    }
};

const verifyMfa = async (req, res) => {
    try {
        const { userId, code } = req.body;
        if (!userId || !code) {
            return res.status(400).json({ success: false, message: 'User ID and code are required' });
        }

        const user = await User.findById(userId);

        if (!user) {
            if (process.env.NODE_ENV !== 'production') {
                console.log(`\n[MFA DEBUG]`);
                console.log(`userId: ${userId}`);
                console.log(`secretExists: false`);
                console.log(`secretLength: 0`);
                console.log(`secretType: undefined`);
                console.log(`algorithm: SHA1`);
                console.log(`digits: 6`);
                console.log(`period: 30`);
                console.log(`serverTime: ${new Date().toISOString()}`);
                console.log(`verificationResult: false\n`);
            }
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        const cleanCode = String(code).replace(/\s|-/g, '').trim();

        if (!user.mfaSecret) {
            if (process.env.NODE_ENV !== 'production') {
                console.log(`\n[MFA DEBUG]`);
                console.log(`userId: ${userId}`);
                console.log(`secretExists: false`);
                console.log(`secretLength: 0`);
                console.log(`secretType: undefined`);
                console.log(`algorithm: SHA1`);
                console.log(`digits: 6`);
                console.log(`period: 30`);
                console.log(`serverTime: ${new Date().toISOString()}`);
                console.log(`verificationResult: false\n`);
            }
            return res.status(400).json({ success: false, message: 'MFA setup not initiated' });
        }

        const isValid = verifyTotpCode(user.mfaSecret, cleanCode);

        if (process.env.NODE_ENV !== 'production') {
            console.log(`\n[MFA DEBUG]`);
            console.log(`userId: ${userId}`);
            console.log(`secretExists: true`);
            console.log(`secretLength: ${user.mfaSecret.length}`);
            console.log(`secretType: ${typeof user.mfaSecret}`);
            console.log(`algorithm: SHA1`);
            console.log(`digits: 6`);
            console.log(`period: 30`);
            console.log(`serverTime: ${new Date().toISOString()}`);
            console.log(`verificationResult: ${isValid}\n`);
        }

        if (!isValid) {
            return res.status(400).json({ success: false, message: 'Invalid code. Please try again.' });
        }

        user.mfaEnabled = true;
        user.mfaMethod = 'authenticator';
        await user.save();

        return res.status(200).json({ success: true, message: 'MFA setup complete' });
    } catch (err) {
        console.error("Verify MFA error:", err);
        return res.status(500).json({ success: false, message: 'Server error' });
    }
};

const login = async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) return res.status(400).json({ success: false, message: 'Email and password required' });

        const user = await User.findOne({ email: email.toLowerCase() });
        if (!user) return res.status(401).json({ success: false, message: 'Invalid email or password. Please try again.' });

        if (user.lockUntil && user.lockUntil > new Date()) {
            return res.status(423).json({ success: false, message: 'Account temporarily locked. Try again later.', lockUntil: user.lockUntil });
        }

        const isValid = await bcrypt.compare(password, user.passwordHash);
        if (!isValid) {
            user.failedLoginAttempts += 1;
            if (user.failedLoginAttempts >= 5) {
                user.lockUntil = new Date(Date.now() + 15 * 60 * 1000); // 15 mins
            }
            await user.save();
            return res.status(401).json({ success: false, message: 'Invalid email or password. Please try again.' });
        }

        user.failedLoginAttempts = 0;
        user.lockUntil = null;
        await user.save();

        if (user.mfaEnabled) {
            if (user.mfaMethod === 'authenticator') {
                return res.status(200).json({ success: true, mfaRequired: true, method: 'authenticator', userId: user._id });
            } else {
                const method = user.mfaMethod || 'email';
                const recipient = method === 'sms' ? user.mobile : user.email;
                const challenge = await createOtpChallenge(user._id, method, recipient);
                return res.status(200).json({ success: true, mfaRequired: true, method, userId: user._id, challengeId: challenge.challengeId, expiresAt: challenge.expiresAt });
            }
        }

        req.session.userId = user._id;
        return res.status(200).json({ success: true, mfaRequired: false, user: { id: user._id, fullName: user.fullName, email: user.email } });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Server error' });
    }
};

const verifyLoginOtp = async (req, res) => {
    try {
        const { userId, challengeId, otp, method } = req.body;
        const user = await User.findById(userId);
        if (!user) return res.status(404).json({ success: false, message: 'User not found' });

        if (method === 'authenticator') {
            if (process.env.NODE_ENV !== 'production') {
                console.log(`\n[MFA Login Attempt]`);
                console.log(`User ID: ${userId}`);
                console.log(`Configuration: algorithm=SHA1, digits=6, period=30`);
            }
            const isValid = verifyTotpCode(user.mfaSecret, otp);
            if (process.env.NODE_ENV !== 'production') {
                console.log(`Result: ${isValid ? 'success' : 'failure'}\n`);
            }
            if (!isValid) return res.status(400).json({ success: false, message: 'Invalid OTP' });
        } else {
            const challenge = await OtpChallenge.findOne({ challengeId, channel: method });
            if (!challenge) return res.status(404).json({ success: false, message: 'Challenge not found' });
            if (challenge.verified) return res.status(400).json({ success: false, message: 'OTP already used' });
            if (new Date() > challenge.expiresAt) return res.status(400).json({ success: false, message: 'OTP expired' });
            if (challenge.attempts >= challenge.maxAttempts) return res.status(429).json({ success: false, message: 'Max attempts exceeded' });

            const isValid = await bcrypt.compare(otp, challenge.otpHash);
            if (!isValid) {
                challenge.attempts += 1;
                await challenge.save();
                return res.status(400).json({ success: false, message: 'Invalid OTP', attemptsRemaining: challenge.maxAttempts - challenge.attempts });
            }
            challenge.verified = true;
            await challenge.save();
        }

        req.session.userId = user._id;
        return res.status(200).json({ success: true, user: { id: user._id, fullName: user.fullName, email: user.email } });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Server error' });
    }
};

const getMe = async (req, res) => {
    try {
        const user = await User.findById(req.session.userId);
        if (!user) return res.status(404).json({ success: false, message: 'User not found' });
        return res.status(200).json({ success: true, user: { id: user._id, fullName: user.fullName, email: user.email, emailVerified: user.emailVerified, mobileVerified: user.mobileVerified, mfaEnabled: user.mfaEnabled, mfaMethod: user.mfaMethod } });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Server error' });
    }
};

const logout = async (req, res) => {
    req.session.destroy();
    return res.status(200).json({ success: true, message: 'Logged out' });
};

const issueToken = async (req, res) => {
    const token = generateToken(req.session.userId);
    return res.status(200).json({ success: true, token, expiresIn: '15m' });
};

const protectedRoute = async (req, res) => {
    return res.status(200).json({ success: true, message: 'Access granted', userId: req.userId, timestamp: new Date() });
};

const getDevOtp = async (req, res) => {
    if (process.env.NODE_ENV !== 'development' && process.env.NODE_ENV !== 'test') {
        return res.status(404).json({ success: false, message: 'Not found' });
    }
    try {
        const challenge = await OtpChallenge.findOne({ challengeId: req.params.challengeId });
        if (!challenge) return res.status(404).json({ success: false, message: 'Challenge not found' });
        return res.status(200).json({ success: true, warning: 'DEVELOPMENT ONLY', challengeId: challenge.challengeId, channel: challenge.channel, expiresAt: challenge.expiresAt, attempts: challenge.attempts, maxAttempts: challenge.maxAttempts, verified: challenge.verified });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Server error' });
    }
};

module.exports = {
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
};