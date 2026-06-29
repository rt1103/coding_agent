 import mongoose, { model, models } from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: false },
  email: { type: String, required: false, unique: true },
  image: { type: String, required: false },
  access_token: { type: String, required: false },
  refresh_token: { type: String, required: false },
  githubId: { type: String, required: true },
}, { timestamps: true });

export const User = models.User || model("User", userSchema); //this line checks if a model named "User" already exists in the models object. If it does, it uses that existing model. If not, it creates a new model using the userSchema and assigns it to the User variable. This is a common pattern in Mongoose to avoid recompiling models when the code is reloaded, especially in development environments where hot-reloading is used.

{/*Remember when we were discussing the GitHubStrategy callback function? I mentioned that once GitHub hands you the user's profile, your job is to check your MongoDB: "Does this user already exist? If yes, log them in. Are they new? Create a new entry in your database." 
This code is the blueprint (Schema) for that database entry. It tells MongoDB exactly what shape the data must take before it is allowed to be saved. */}