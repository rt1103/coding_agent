import { User } from "../models/UserSchema";

interface CreateUserInput {
  id: string;
  name: string;
  image: string;
  access_token?: string;
  refresh_token?: string;
}

export class UserService {
  private static instance: UserService;


  // singleton design pattern
public static getInstance(): UserService {
    if (!UserService.instance) {
        UserService.instance = new UserService();
    }
    return UserService.instance;
}


// Method to create a new user in the database. It first checks if a user with the given GitHub ID already exists. If the user exists, it returns the existing user. If not, it creates a new user with the provided details and saves it to the database.
async createUser(props: CreateUserInput) {
    const { id, name, image, access_token, refresh_token } = props;

    const existingUser = await User.findOne({ githubId: id });

    if (!existingUser) {
    const user = new User({
        name,
        image,
        access_token,
        refresh_token,
        githubId: id,
    });

    const newUser = await user.save();
    return {
            authData: newUser.toObject(), // Convert the Mongoose document to a plain JavaScript object before returning
        };
}
else {
        const updatedUser = await User.findByIdAndUpdate(
            existingUser._id,
            {
                access_token,
                refresh_token,
                name,
                image,
            },
            { new: true, runValidators: true }
        );
        return { 
            authData: updatedUser?.toObject(), 
         };
    }


}




}