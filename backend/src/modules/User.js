import mongoose from "mongoose";

const UserSchema = new mongoose.Schema({
    username: {
        type: String,
        required: true,
        unique: true
    },
    email: {
        type: String,
        required: true,
        unique: true
    },
    password: {
        type: String,
        required: true
    },
    role: {
        type: String,
        enum: ["user", "admin", "landlord", "staff"],
        default: "user"
    },
    workRoles: {type:[String],enum:["landlord","staff"],default:[]},
    phone: String,
    publisherProfile:{displayName:String,phone:String,zalo:String,facebook:String,bio:String,qrImage:String,isPublic:{type:Boolean,default:false}},
    roleRequest: {role:String,status:{type:String,enum:['none','pending','approved','rejected'],default:'none'},contact:String,submittedAt:Date,policyVersion:String,policyAcceptedAt:Date},
    favorites: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "Room"
    }],
    resetPasswordOTP: {
        type: String
    },
    resetPasswordExpires: {
        type: Date
    },
    otpRequestsCount: {
        type: Number,
        default: 0
    },
    otpLockUntil: {
        type: Date
    }
}, {timestamps: true})

const User = mongoose.model("User", UserSchema)

export default User