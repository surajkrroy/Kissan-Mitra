
const buyerProfile = require("./buyerProfile");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const verification = require("../users/verification");
const User = require("../users/user.model");

function createToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured");
  }

  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );
}

function canEdit(req) {
  return req.app.locals.profileEdits === true || process.env.KM_PROFILE_EDITS === "1";
}

function publicUser(req, user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    address: user.address,
    verification: verification.summary(req, user),
    ...(user.role === "admin" && { farmerVerification: verification.enabled(req) }),
  };
}

exports.register = async (req, res, next) => {
  try {
    const { name, email, password, role, phone, address } = req.body;

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(422).json({
        success: false,
        message: "Name, email and password are required",
      });
    }

    if (name.trim().length < 2 || name.trim().length > 80) {
      return res.status(422).json({
        success: false,
        message: "Name must contain 2 to 80 characters",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(422).json({
        success: false,
        message: "Enter a valid email address",
      });
    }

    if (password.length < 8 || password.length > 72) {
      return res.status(422).json({
        success: false,
        message: "Password must contain 8 to 72 characters",
      });
    }

    // Public registration must not create admin accounts.
    if (role !== undefined && !["farmer", "buyer", "partner"].includes(role)) {
      return res.status(422).json({
        success: false,
        message: "Choose buyer, farmer or delivery partner",
      });
    }

    if (role==="partner" && (typeof phone!=="string" || !/^[6-9]\d{9}$/.test(phone.trim()) ||
        typeof address!=="string" || !address.trim() || address.trim().length>300))
      return res.status(422).json({message:"Enter a valid Indian mobile and service locality."});
    const business = buyerProfile.parse(req.body.business === undefined ? null : req.body.business);
    if (business === undefined || (business && role && role !== "buyer")) {
      return res.status(422).json({ message: buyerProfile.invalid });
    }
    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      ...(business && { business }),
      role: role || "buyer",
      phone: typeof phone === "string" ? phone.trim() : "",
      address: typeof address === "string" ? address.trim() : "",
    });

    const token = createToken(user);

    return res.status(201).json({
      success: true,
      message: "Account created successfully",
      token,
      user: publicUser(req, user),
      canEditProfile: canEdit(req),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    next(error);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(422).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "This account is inactive",
      });
    }

    const token = createToken(user);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: publicUser(req, user),
      canEditProfile: canEdit(req),
    });
  } catch (error) {
    next(error);
  }
};

exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);

    if (!user || !user.isActive) {
      return res.status(404).json({
        success: false,
        message: "User account not found",
      });
    }

    return res.status(200).json({
      success: true,
      user: publicUser(req, user),
      canEditProfile: canEdit(req),
    });
  } catch (error) {
    next(error);
  }
};

function changesForPartner(body) {
  return (body?.phone===undefined || (typeof body.phone==="string" && !!body.phone.trim())) &&
    (body?.address===undefined || (typeof body.address==="string" && !!body.address.trim()))
}

exports.updateMe = async (req, res, next) => {
  if (!canEdit(req)) {
    return res.status(403).json({ message: "Profile editing is disabled on this server." });
  }
  if (req.user.role==="partner" && (!changesForPartner(req.body))) {
    return res.status(422).json({message:'Partners need a mobile number and locality.'});
  }
  const fields = Object.keys(req.body || {});
  if (!fields.length || fields.some(key => !["name", "phone", "address"].includes(key) ||
      typeof req.body[key] !== "string")) {
    return res.status(422).json({ message: "Only name, phone and location can be updated." });
  }
  const changes = Object.fromEntries(fields.map(key => [key, req.body[key].trim()]));
  if (changes.name !== undefined && (changes.name.length < 2 || changes.name.length > 80)) {
    return res.status(422).json({ message: "Enter a name with 2 to 80 characters." });
  }
  if (changes.phone && !/^[6-9]\d{9}$/.test(changes.phone)) {
    return res.status(422).json({ message: "Enter a 10-digit Indian mobile number or leave it blank." });
  }
  if (changes.address?.length > 300) {
    return res.status(422).json({ message: "Location cannot exceed 300 characters." });
  }
  try {
    const user = await User.findOneAndUpdate(
      { _id: req.user.id, isActive: true, ...(req.user.role==="partner" && {"partner.status":{$nin:["pending","approved"]}}) },
      { $set: changes, ...(req.user.role === "farmer" && { $unset: { verification: 1 } }) },
      { runValidators: true, returnDocument: "after" }
    );
    if (!user && req.user.role==="partner") return res.status(409).json({message:"Identity details are locked during review and after approval."});
    if (!user) return res.status(404).json({ message: "Active account not found." });
    return res.set("Cache-Control", "private, no-store").json({ success: true, user: publicUser(req, user) });
  } catch (error) {
    if (error.code === 13) return res.status(503).json({ message: "This server cannot save profile changes." });
    next(error);
  }
};
