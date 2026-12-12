import mongoose from "mongoose";
import { env } from "../config/env";

export const connectMongo = async (): Promise<void> => {
  mongoose.set("strictQuery", true);
  await mongoose.connect(env.MONGODB_URI);
  console.log("MongoDB connected");
};
